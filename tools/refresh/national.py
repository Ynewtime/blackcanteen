"""Parallel government bulletin collection with one queue per publisher."""

import argparse
import json
import os
import sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timedelta
from pathlib import Path
from threading import BoundedSemaphore
from urllib.parse import urlsplit

from actions_index import ReportError, actions_index, check_feeds
from assistance import CODES, accept, combine, offer
from auto_ingest import ingest_run
from decisions import apply_decisions
from http_source import Reader
from public_report import TRANSIENT, failure_class, gap_summary, publish, read_index
from reconcile import reconcile
from refresh import BEIJING, FEEDS, ROOT, load_catalog, scan
from reports import store, write_run
from supplements import check_supplements

NATIONAL = ROOT / "var" / "national"


# Revisit unreachable directories after the first pass. Hosts with persistent
# failures receive one probe only, even when several districts share a domain.
def retry_directories(report, worker, feeds):
    missing = {f["code"] for f in report["feeds"] if not f["pages_read"]}
    retryable = {
        e["feed"]
        for e in report["errors"]
        if e["stage"] == "目录" and (failure_class(e) in TRANSIENT or e["message"] == "TimeoutExpired")
    }
    ordered = [code for code in feeds if code in missing & retryable]
    if not ordered:
        return
    first = ordered[:1]
    for subset in (first, ordered[1:]):
        if not subset:
            break
        result = worker({c: feeds[c] for c in subset}, retry=True)
        updates = {f["code"]: f for f in result["feeds"]}
        for pos, row in enumerate(report["feeds"]):
            if row["code"] in updates:
                current = updates[row["code"]]
                current["retried"] = True
                report["feeds"][pos] = current
        report["errors"] = [e for e in report["errors"] if e["feed"] not in subset]
        for key in ("errors", "notices", "candidates"):
            report[key].extend(result[key])
        if not any(f["pages_read"] for f in updates.values()):
            break


def repair_partial(report, reader, visit):
    """Try a few transient holes once, with the successful responses still memoized."""
    errors = report["errors"]
    if (
        not 1 <= len(errors) <= 3
        or not all(f["pages_read"] for f in report["feeds"])
        or not all(failure_class(e) in TRANSIENT for e in errors)
    ):
        return report
    reader.retry = True
    replacement = visit()
    # Newly visible articles can change a limited selection. Don't discard
    # previously successful articles, or accept an equally incomplete pass.
    if replacement["errors"] or {n["url"] for n in report["notices"]} - {
        n["url"] for n in replacement["notices"]
    }:
        return report
    repaired = {e["feed"] for e in errors}
    for feed in replacement["feeds"]:
        if feed["code"] in repaired:
            feed["repaired"] = True
    return replacement


def retry_codes(report):
    """Only transient holes go to the second Linux job, never an HTTP denial."""
    errors = defaultdict(set)
    for error in report["errors"]:
        reason = failure_class(error) if error["message"] != "TimeoutExpired" else "curl 28"
        errors[error["feed"]].add(reason)
    return [code for code in CODES if errors[code] and errors[code] <= TRANSIENT]


def collect(
    catalog,
    feeds,
    first,
    last,
    *,
    workers=6,
    limit=24,
    pages=2,
    offline=False,
    images=False,
    retry_timeouts=True,
    secondary_dns=False,
    root=NATIONAL,
):
    root.mkdir(parents=True, exist_ok=True)
    ledger = root / "state.json"
    state = (
        json.loads(ledger.read_text(encoding="utf-8"))
        if ledger.exists()
        else dict(pages={}, files={}, rows={})
    )
    groups = defaultdict(dict)
    for code, feed in feeds.items():
        groups[urlsplit(feed["url"]).hostname][code] = feed

    image_quota = BoundedSemaphore(100)

    def worker(group, *, retry=False):
        # Do not share response bodies or mutable state between domain workers.
        reader = Reader(root / "cache", offline, feeds=FEEDS, retry=retry, secondary_dns=secondary_dns)
        can_retry = retry_timeouts and not retry and not offline

        def visit():
            local = dict(pages=state["pages"].copy(), files=state["files"].copy())
            return scan(
                reader,
                catalog,
                group,
                [],
                first,
                last,
                limit,
                local,
                pages,
                images,
                partial=True,
                image_quota=image_quota,
                defer_outages=can_retry,
            )

        report = visit()
        return repair_partial(report, reader, visit) if can_retry and not images else report

    summary = dict(
        reviewed_on=catalog.reviewed,
        scope=f"北京时间 {first} 至 {last}，每栏最多 {pages} 页、{limit} 篇。",
        offline=offline,
        feeds=[],
        notices=[],
        errors=[],
        candidates=[],
    )
    # Merge in registry order. A repeated hyperlink or identical attachment may
    # be cited by several authorities. Reconcile across domains exactly once.
    with ThreadPoolExecutor(max_workers=workers) as pool:
        jobs = [pool.submit(worker, group) for group in groups.values()]
        finished = 0
        for job in as_completed(jobs):
            finished += len(job.result()["feeds"])
            print(f"已检查 {finished}/{len(feeds)} 个栏目", file=sys.stderr, flush=True)
        if retry_timeouts and not offline:
            checks = [
                pool.submit(retry_directories, job.result(), worker, group)
                for job, group in zip(jobs, groups.values())
            ]
            for check in checks:
                check.result()
        for job in jobs:
            result = job.result()
            for key in ("feeds", "errors", "notices", "candidates"):
                summary[key].extend(result[key])
    summary["notices"] = list({n["url"]: n for n in summary["notices"]}.values())
    for notice in summary["notices"]:
        state["pages"][notice["url"]] = notice["content_sha256"]
        for ref in notice["attachments"]:
            if ref.get("sha256") and not ref.get("error"):
                state["files"][ref["url"]] = ref["sha256"]
    summary["candidates"] = reconcile(summary["candidates"], catalog, state["rows"])
    apply_decisions(summary["candidates"], summary["notices"], catalog)
    summary["supplements"] = check_supplements(root, offline, feeds)
    summary["scanned_at"] = datetime.now(BEIJING).isoformat(timespec="seconds")
    if not offline:
        store(ledger, state)
    return summary


def parameters(args, today):
    if not 1 <= args.workers <= 8:
        raise ValueError("并行站点数应为 1 至 8")
    gaps = getattr(args, "gaps", False)
    if gaps and not args.replay:
        raise ValueError("补查必须指定公开索引")
    if args.replay:
        if any(v is not None for v in (args.days, args.until, args.pages, args.limit, args.feed)):
            raise ValueError("复查范围与手动日期、栏目、上限不能同时指定")
        previous = read_index(args.replay)
        first = date.fromisoformat(previous["window"]["first"])
        last = date.fromisoformat(previous["window"]["last"])
        limit, pages = previous["window"]["limit"], previous["window"]["pages"]
        rows = previous["feeds"]
        check_feeds(rows, match_urls=False)
        codes = [r["code"] for r in rows if not gaps or not r["pages_read"] or r["errors"]]
        if (
            gaps
            and any(r["code"] == "zj" for r in rows)
            and any("updated" not in r for r in previous.get("supplements", []))
        ):
            codes.append("zj")
    else:
        last = args.until or today
        days = 15 if args.days is None else args.days
        if not 1 <= days <= 91:
            raise ValueError("窗口应在 1 至 91 天之间")
        first = last - timedelta(days=days - 1)
        limit = 24 if args.limit is None else args.limit
        pages = 2 if args.pages is None else args.pages
        codes = args.feed or list(FEEDS)
    if not 0 <= (last - first).days < 91 or last > today:
        raise ValueError("日期范围异常")
    if type(limit) is not int or type(pages) is not int or not (1 <= limit <= 60 and 1 <= pages <= 8):
        raise ValueError("每栏 1 至 60 篇，目录 1 至 8 页")
    if (not codes and not gaps) or not all(isinstance(c, str) and c in FEEDS for c in codes):
        raise ValueError("未登记的栏目。只允许从本地清单选择")
    return {c: FEEDS[c] for c in codes}, dict(
        first=first.isoformat(), last=last.isoformat(), pages=pages, limit=limit
    )


def main(argv=None):
    parser = argparse.ArgumentParser(description="逐站点并行采集，生成本地待核资料和独立的公开统计")
    parser.add_argument("--days", type=int, help="含截止日在内，默认 15 天")
    parser.add_argument("--until", type=date.fromisoformat, help="默认北京时间今天")
    parser.add_argument("--pages", type=int, help="每个栏目最多查几页，默认 2")
    parser.add_argument("--limit", type=int, help="每个栏目最多读几篇，默认 24")
    parser.add_argument("--workers", type=int, default=6, help="并行站点数，默认 6")
    parser.add_argument("--feed", action="append", choices=sorted(FEEDS))
    parser.add_argument(
        "--images", action="store_true", help="在本地附取正文中的表格图片，整轮最多 100 张"
    )
    parser.add_argument(
        "--gaps",
        action="store_true",
        help="配合 --replay 或 --from-actions，只查上次未读到或有异常的栏目",
    )
    parser.add_argument("--no-retry", action="store_true", help="不补查暂时无法访问的目录")
    parser.add_argument("--offline", action="store_true", help="本地快照回放，不访问网络")
    ci = parser.add_mutually_exclusive_group()
    ci.add_argument("--offer", action="store_true", help="仅在辅助任务中生成栏目汇总")
    ci.add_argument("--with-assist", action="store_true", help="接收本轮辅助任务的栏目汇总")
    parser.add_argument(
        "--strict", action="store_true", help="任一访问、解析异常或覆盖范围缺口均以非零状态退出"
    )
    parser.add_argument(
        "--auto-ingest",
        action="store_true",
        help="采集完成后将高置信度不合格行自动入库并标记为 auto，同步更新 meta.json",
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--baseline", type=Path, help="与上次 coverage.json 比较")
    mode.add_argument("--replay", type=Path, help="按指定 coverage.json 的栏目和日期范围复查")
    mode.add_argument(
        "--from-actions",
        nargs="?",
        const="latest",
        metavar="RUN_ID",
        help="通过 gh 校验并读取最近一次成功的全国报告，或指定运行编号",
    )
    args = parser.parse_args(argv)
    if (args.offer or args.with_assist) and (
        args.feed
        or args.replay
        or args.gaps
        or args.offline
        or args.from_actions is not None
        or args.images
        or args.strict
        or not os.environ.get("GITHUB_OUTPUT")
    ):
        parser.error("辅助采集仅适用于 Actions 全国在线核对")
    if args.offer:
        requested = os.environ.pop("RETRY_CODES", "")
        args.feed = [code for code in CODES if not requested or code in requested.split(",")]
        if not args.feed:
            parser.error("未指定可重试的辅助栏目")
    if args.from_actions is not None:
        try:
            args.replay = actions_index(args.from_actions, NATIONAL / "github", args.offline)
        except ReportError as exc:
            parser.error(str(exc))
        print(f"GitHub Actions 运行 {args.replay.stem}，索引 {args.replay}")
    section = "public"
    if args.gaps:
        section = "gap-report"
    elif args.feed or args.replay or args.offline:
        section = "replay-report" if args.replay else "partial-report" if args.feed else "offline-report"
    output = NATIONAL / section
    baseline = args.baseline or args.replay
    if not baseline and (output / "coverage.json").is_file():
        baseline = output / "coverage.json"
    try:
        feeds, options = parameters(args, datetime.now(BEIJING).date())
        original = read_index(baseline) if baseline else {}
        previous = original.get("fingerprints")
    except (ValueError, TypeError, OSError, KeyError, AttributeError, RecursionError, OverflowError):
        parser.error("请核对日期、栏目、上限、并行数及索引格式。可用 --help 查看参数。")
    if not feeds and args.gaps:
        print("索引中没有访问或解析异常的栏目，不访问监管网站。此前补查目录保持原样。")
        return 0
    assisted = {}
    if args.with_assist:
        assisted = combine(
            os.environ.pop("COVERAGE_ASSIST", ""), os.environ.pop("COVERAGE_BACKUP", ""), options
        )
        if not assisted:
            print("未取得同一窗口的可用辅助汇总，主任务照常采集全部栏目。")
        feeds = {
            k: f for k, f in feeds.items() if k not in assisted or assisted[k]["metrics"].get("errors")
        }
    report = collect(
        load_catalog(),
        feeds,
        **options,
        workers=args.workers,
        offline=args.offline,
        images=args.images,
        retry_timeouts=not args.no_retry,
        secondary_dns=args.offer or args.with_assist,
    )
    if args.offer:
        value = offer(report, options)
        with Path(os.environ["GITHUB_OUTPUT"]).open("a", encoding="utf-8") as file:
            print("coverage=" + value, file=file)
            print("retry=" + (",".join(retry_codes(report)) or "none"), file=file)
        handed = accept(value, options)
        partial = sum(bool(row["metrics"].get("errors")) for row in handed.values())
        print(f"辅助任务交接 {len(handed)}/{len(feeds)} 个栏目，其中 {partial} 个仍需补查。")
        for row in report["feeds"]:
            code = row["code"]
            failures = sorted({failure_class(e) for e in report["errors"] if e["feed"] == code})
            print(
                f"{code} 目录 {row['pages_read']} 页，选中 {row['selected']} 篇。{'、'.join(failures)}"
            )
        return 0
    run_folder = write_run(NATIONAL, report)
    public = publish(
        report,
        options,
        output,
        previous,
        assisted=assisted,
        prior_feeds=original.get("feeds") if section == "public" else None,
    )
    print("公开汇总", output / "summary.md")
    if args.auto_ingest and not args.offline:
        ingested = ingest_run(run_folder / "run.json")
        print(
            f"自动入库新增 {ingested['added']} 条，当前自动入库待核共 {ingested['autoTotal']} 条，"
            f"其余待人工核对 {ingested['pendingManual']} 条。"
        )
    if args.gaps:
        comparison = gap_summary(original, public)
        (output / "combined.md").write_text(comparison, encoding="utf-8")
        print(comparison.splitlines()[2], "详见", output / "combined.md")
    c = public["counts"]
    print(f"目录可读 {c['read']}/{c['targets']}，省级行政区 {c['regions_read']}/{c['regions']}。")
    if c["read"] == c["assisted"] or (
        not report["notices"] and any(f["selected"] for f in report["feeds"]) and report["errors"]
    ):
        return 2
    if args.strict and (
        report["errors"]
        or c["manual"]
        or c["supplement_errors"]
        or any(f["issues"] for f in report["feeds"])
    ):
        return 3
    return 0


if __name__ == "__main__":
    sys.exit(main())
