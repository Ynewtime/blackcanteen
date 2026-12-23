"""Read-only notice collection and replay. This program never writes application data."""

import argparse
import json
import subprocess
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from decisions import apply_decisions
from http_source import Reader, Unavailable, digest, official, qinghai_list
from inline_tables import inline_tables
from pages import CORRECT, article, channel_page, discover
from reconcile import Catalog, changed, hash_values, reconcile
from reports import store, write_run

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CACHE = ROOT / "var" / "refresh"
FEEDS = json.loads((HERE / "feeds.json").read_text(encoding="utf-8"))
BEIJING = timezone(timedelta(hours=8))
PARSER = hash_values(
    *(
        digest((HERE / f).read_bytes())
        for f in ("attachment.py", "pages.py", "tables.py", "word_tables.py", "uv.lock")
    )
)


def load_catalog():
    data = subprocess.check_output(["node", "scripts/data/audit.mjs", "--snapshot"], cwd=ROOT)
    return Catalog(json.loads(data))


def parse_cached(reader, doc, caption, *, source=None):
    folder = reader.root.parent / "tables"
    folder.mkdir(exist_ok=True, parents=True)
    output = folder / (hash_values(PARSER, doc.sha256, caption) + ".json")
    if output.exists():
        return json.loads(output.read_text(encoding="utf-8"))
    run = subprocess.run(
        [sys.executable, str(HERE / "attachment.py"), str(source or reader.root / doc.sha256), caption],
        capture_output=True,
        timeout=65,
        check=False,
    )
    if run.returncode != 0:
        raise Unavailable("解析进程异常或超时")
    data = json.loads(run.stdout)
    if "error" in data:
        raise Unavailable(data["error"])
    store(output, data)
    return data


def get_item(reader, state, notice, ref, images=False, downloads=None):
    if ref["ext"] == "unlabelled":
        ref["manual"] = ["空白附件链接，可能是旧稿，核对可见原件"]
        return []
    if ref["ext"] == "image" and not images:
        ref["manual"] = ["正文图片，按公告内原图顺序查看"]
        return []
    if ref["ext"] not in {"xls", "xlsx", "wps", "pdf", "image", ""}:
        ref["manual"] = ["格式需人工核对"]
        return []
    if ref["ext"] == "wps":
        if not downloads or ref["url"] not in downloads:
            raise Unavailable("需要直接核对公告下载入口")
        doc = reader.read(ref["url"], sheet=True, wps=downloads[ref["url"]])
    elif notice.get("url") and urlsplit(ref["url"]).hostname == "scjg.linyi.gov.cn":
        doc = reader.read(ref["url"], sheet=True, referer=notice["url"])
    else:
        doc = reader.read(ref["url"], sheet=True)
    ref.update(sha256=doc.sha256, mode=doc.mode)
    ref["revision"] = changed(state.get(ref["url"]), doc.sha256)
    if doc.body.startswith((b"\xff\xd8\xff", b"\x89PNG\r\n\x1a\n", b"GIF8")):
        state[ref["url"]] = doc.sha256
        ref["manual"] = ["图片附件，按原图核对"]
        return []
    if ref["ext"] == "image":
        raise Unavailable("原图内容与格式不符")
    parsed = parse_cached(reader, doc, ref["caption"])
    state[ref["url"]] = doc.sha256
    return attach_rows(notice, ref, parsed)


def attach_rows(notice, ref, parsed):
    rows = parsed.pop("candidates")
    ref.update(parsed)
    for row in rows:
        row.update(
            url=notice["url"],
            published=notice["published"],
            attachment=ref["url"],
            file_sha256=ref["sha256"],
        )
        row["flags"].extend(notice["flags"])
        if ref["revision"] == "内容变化":
            row["flags"].append("原附件有变化")
    return rows


def scan(
    reader,
    catalog,
    feed_items,
    urls,
    first,
    last,
    limit,
    state,
    pages=1,
    images=False,
    *,
    partial=False,
    image_quota=None,
    defer_outages=False,
):
    notices, feeds, errors, candidates = [], [], [], []

    def fail(stage, url, exc, code):
        message = str(exc) if isinstance(exc, Unavailable) else type(exc).__name__
        errors.append(dict(stage=stage, url=url, message=message, feed=code))
        return message

    image_budget = 100
    requests = {}
    timeouts = {}
    for code, feed in feed_items.items():
        entry = dict(code=code, **feed, issues=[], found=0, selected=0, skipped=0, pages_read=0)
        feeds.append(entry)
        if not partial:
            print(f"目录 {len(feeds)}/{len(feed_items)} {feed['name']}", file=sys.stderr, flush=True)
        links = {}
        for idx in range(pages):
            channel = feed.get("format") == "channel"
            qinghai = feed.get("format") == "qinghai"
            if idx and not (channel or qinghai or feed.get("page")):
                entry["issues"].append("仅配置首个目录页")
                break
            url = feed["url"]
            if idx and qinghai:
                url = qinghai_list(idx + 1)
            elif idx and not channel:
                n = idx + feed.get("second", 1) - 1
                url = urljoin(url, feed["page"].replace("{n}", str(n)))
            host = urlsplit(url).hostname
            # Each failure here already includes two connection attempts. Wait
            # for the end-of-run probe before trying the remaining districts.
            if defer_outages and not idx and timeouts.get(host, 0) >= 2:
                issue = Unavailable("同站连续连接超时，暂缓访问")
                entry["issues"].append(fail("目录", url, issue, code))
                break
            try:
                items, warnings = (
                    channel_page(reader, url, idx + 1) if channel else discover(reader.read(url))
                )
                timeouts[host] = 0
                entry["pages_read"] += 1
                entry["issues"].extend(warnings)
            except (OSError, ValueError, subprocess.SubprocessError) as exc:
                entry["issues"].append(fail("目录", url, exc, code))
                if not idx and str(exc) == "下载失败（curl 28，TCP 连接超时）":
                    timeouts[host] = timeouts.get(host, 0) + 1
                else:
                    timeouts[host] = 0
                break
            if not items:
                continue
            if not any(i["url"] not in links for i in items):
                entry["issues"].append("分页内容重复")
                break
            links.update({i["url"]: i for i in items})
            if all(i["listed"] and i["listed"] < first for i in items):
                break
        dates = sorted(i["listed"] for i in links.values() if i["listed"])
        entry.update(
            found=len(links), oldest=dates[0] if dates else "", latest=dates[-1] if dates else ""
        )
        if dates and (date.fromisoformat(last) - date.fromisoformat(dates[-1])).days > 60:
            entry["issues"].append("可见最新公告早于截止日 60 天，检查栏目是否已迁移")
        if dates and dates[0] > first and len(links) > 1:
            entry["issues"].append("可见最早日期晚于起点，可能需翻页")
        window = [
            i
            for i in links.values()
            if not i["listed"] or first <= i["listed"] <= last or CORRECT.search(i["title"])
        ]
        window.sort(
            key=lambda i: (bool(CORRECT.search(i["title"])), i["listed"] or "9999"), reverse=True
        )
        chosen = window[:limit]
        entry.update(selected=len(chosen), skipped=len(window) - len(chosen))
        if entry["skipped"]:
            entry["issues"].append("达到单栏目条数上限")
        requests.update({i["url"]: {**i, "feed": code} for i in chosen})
    for url in urls:
        requests[url] = dict(url=url, feed="指定原文")
    for pos, (url, listing) in enumerate(requests.items(), 1):
        if not partial:
            print(f"公告 {pos}/{len(requests)} {listing['feed']}", file=sys.stderr, flush=True)
        try:
            page = reader.read(url)
            download_urls = {}
            notice = article(page, listing, downloads=download_urls)
        except (OSError, ValueError, subprocess.SubprocessError) as exc:
            fail("公告", url, exc, listing["feed"])
            continue
        if (
            not listing.get("listed")
            and notice["published"]
            and not urls
            and not first <= notice["published"] <= last
        ):
            if not CORRECT.search(notice["title"]):
                continue
        previous = state["pages"].get(url)
        revision = changed(previous, notice["content_sha256"])
        notice.update(
            feed=listing["feed"],
            url=url,
            mode=page.mode,
            sha256=page.sha256,
            revision=revision,
            existing=sorted(catalog.pages.get(url, set())),
        )
        if revision == "内容变化":
            notice["flags"].append("原文或附件清单有变化，复核既有条目")
        if notice["published"] and notice["published"] > last:
            notice["flags"].append("晚于截止日期")
        if not notice["attachments"] and notice["kind"] == "抽检公告":
            try:
                data = inline_tables(page.body)
            except (ValueError, RecursionError) as exc:
                fail("正文表", url, exc, listing["feed"])
                data = None
            if data:
                table = dict(
                    url=url,
                    caption="公告正文表格",
                    ext="html",
                    mode=page.mode,
                    revision=changed(state["files"].get(url), data["sha256"]),
                )
                notice["attachments"].append(table)
                candidates.extend(attach_rows(notice, table, data))
                state["files"][url] = data["sha256"]
        if not notice["attachments"]:
            notice["flags"].append("正文须人工逐批核实")
        notices.append(notice)
        state["pages"][url] = notice["content_sha256"]
        downloads = 0
        for ref in notice["attachments"]:
            if ref["ext"] == "html":
                continue
            if images and ref["ext"] == "image":
                if not image_budget or (
                    image_quota is not None and not image_quota.acquire(blocking=False)
                ):
                    ref["manual"] = ["超过本轮图片上限，查看原文"]
                    continue
                image_budget -= 1
            if ref["ext"] in {"xls", "xlsx", "wps", "pdf", ""}:
                downloads += 1
            if downloads > 24 and ref["ext"] in {"xls", "xlsx", "wps", "pdf", ""}:
                ref["manual"] = ["超过本页自动取件上限"]
                continue
            try:
                candidates.extend(get_item(reader, state["files"], notice, ref, images, download_urls))
            except (OSError, ValueError, subprocess.SubprocessError) as exc:
                ref["error"] = fail("附件", ref["url"], exc, listing["feed"])
    if not partial:
        candidates = apply_decisions(reconcile(candidates, catalog, state["rows"]), notices, catalog)
    return dict(
        reviewed_on=catalog.reviewed,
        scanned_at=datetime.now(BEIJING).isoformat(timespec="seconds"),
        scope="按指定原文核对，不按日期排除。"
        if urls
        else f"目录日期 {first} 至 {last}，每栏至多 {pages} 页、{limit} 篇。",
        offline=reader.offline,
        feeds=feeds,
        notices=notices,
        errors=errors,
        candidates=candidates,
    )


def main(argv=None):
    p = argparse.ArgumentParser(description="从政府公告提取待核线索。不会写入正式库或网站。")
    p.add_argument("--list", action="store_true", help="查看可用栏目")
    source = p.add_mutually_exclusive_group()
    source.add_argument(
        "--feed", choices=list(FEEDS), action="append", help="可重复，默认查所有配置栏目"
    )
    source.add_argument("--url", action="append", help="指定 HTTPS 政府公告正文网址，可重复")
    p.add_argument("--since", type=date.fromisoformat, help="起始日 YYYY-MM-DD，默认回看核查日前 14 天")
    p.add_argument("--until", type=date.fromisoformat, help="截止日，默认北京时间今天")
    p.add_argument("--limit", type=int, default=12, help="每栏最多查多少篇，默认 12")
    p.add_argument("--pages", type=int, default=1, help="最多核对几页目录，默认 1")
    cache = p.add_mutually_exclusive_group()
    cache.add_argument("--offline", action="store_true", help="仅读上次快照，不更新比对基准")
    cache.add_argument("--fresh", action="store_true", help="重新下载，不发条件请求")
    p.add_argument("--images", action="store_true", help="同时获取公告正文内的表格图片，整轮最多 100 张")
    p.add_argument("--strict", action="store_true", help="有目录缺口或需手工读取的附件时也返回非零")
    opts = p.parse_args(argv)
    if opts.list:
        for key, feed in FEEDS.items():
            print(key.ljust(9), feed["name"], feed["url"])
        return 0
    if not 1 <= opts.limit <= 60 or not 1 <= opts.pages <= 8:
        p.error("每栏 1 至 60 篇，目录 1 至 8 页")
    if opts.url and (opts.since or opts.until):
        p.error("指定原文和日期筛选不能同时使用")
    try:
        urls = [official(url) for url in opts.url or []]
    except ValueError:
        p.error("请使用不含会话参数的公开 HTTPS 政府公告原文地址")
    catalog = load_catalog()
    today = datetime.now(BEIJING).date()
    last = opts.until or today
    first = opts.since or min(date.fromisoformat(catalog.reviewed), last) - timedelta(days=14)
    if first > last or last > today:
        p.error("请检查起止日期，不能晚于北京时间今天")
    feeds = {} if urls else {key: FEEDS[key] for key in opts.feed or FEEDS}
    reader = Reader(CACHE / "cache", opts.offline, opts.fresh, FEEDS)
    ledger = CACHE / "state.json"
    state = (
        json.loads(ledger.read_text(encoding="utf-8"))
        if ledger.exists()
        else dict(pages={}, files={}, rows={})
    )
    result = scan(
        reader,
        catalog,
        feeds,
        urls,
        first.isoformat(),
        last.isoformat(),
        opts.limit,
        state,
        opts.pages,
        opts.images,
    )
    write_run(CACHE, result)
    if not opts.offline:
        store(ledger, state)
    if result["errors"]:
        return 2
    if opts.strict and (result["summary"]["manual_files"] or any(f["issues"] for f in result["feeds"])):
        return 3
    return 0


if __name__ == "__main__":
    sys.exit(main())
