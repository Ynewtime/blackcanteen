"""Parallel government bulletin collection with one queue per publisher."""

import argparse
import json
import sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timedelta
from pathlib import Path
from threading import BoundedSemaphore
from urllib.parse import urlsplit

from decisions import apply_decisions
from http_source import Reader
from public_report import publish, read_previous
from reconcile import reconcile
from refresh import BEIJING, FEEDS, ROOT, load_catalog, scan
from reports import store, write_run

NATIONAL = ROOT / "var" / "national"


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

    def worker(group):
        # Do not share response bodies or mutable state between domain workers.
        reader = Reader(root / "cache", offline, feeds=FEEDS)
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
        )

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
        read_previous(args.replay)
        previous = json.loads(args.replay.read_text(encoding="utf-8"))
        first = date.fromisoformat(previous["window"]["first"])
        last = date.fromisoformat(previous["window"]["last"])
        limit, pages = previous["window"]["limit"], previous["window"]["pages"]
        codes = [r["code"] for r in previous["feeds"] if not gaps or not r["pages_read"] or r["errors"]]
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
        "--gaps", action="store_true", help="配合 --replay，只查上次未读到或有异常的栏目"
    )
    parser.add_argument("--offline", action="store_true", help="本地快照回放，不访问网络")
    parser.add_argument(
        "--strict", action="store_true", help="任一访问、解析异常或覆盖范围缺口均以非零状态退出"
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--baseline", type=Path, help="与上次 coverage.json 比较")
    mode.add_argument("--replay", type=Path, help="按指定 coverage.json 的栏目和日期范围复查")
    args = parser.parse_args(argv)
    output = NATIONAL / ("gap-report" if args.gaps else "public")
    baseline = args.baseline or args.replay
    if not baseline and (output / "coverage.json").is_file():
        baseline = output / "coverage.json"
    try:
        feeds, options = parameters(args, datetime.now(BEIJING).date())
        previous = read_previous(baseline) if baseline else None
    except (ValueError, TypeError, OSError, KeyError, AttributeError, RecursionError, OverflowError):
        parser.error("请核对日期、栏目、上限、并行数及索引格式。可用 --help 查看参数。")
    if not feeds and args.gaps:
        print("索引中没有访问或解析异常的栏目，不发起请求。")
        return 0
    report = collect(
        load_catalog(), feeds, **options, workers=args.workers, offline=args.offline, images=args.images
    )
    write_run(NATIONAL, report)
    public = publish(report, options, output, previous)
    print("公开汇总", output / "summary.md")
    c = public["counts"]
    print(f"目录可读 {c['read']}/{c['targets']}，省级行政区 {c['regions_read']}/{c['regions']}。")
    if c["read"] == 0 or (
        c["notices"] == 0 and any(f["selected"] for f in report["feeds"]) and report["errors"]
    ):
        return 2
    if args.strict and (report["errors"] or c["manual"] or any(f["issues"] for f in report["feeds"])):
        return 3
    return 0


if __name__ == "__main__":
    sys.exit(main())
