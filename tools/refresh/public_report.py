"""Publish only validated counters and one-way change indicators, never the local review."""

import json
import re
from collections import Counter, defaultdict
from datetime import date

from http_source import digest
from refresh import FEEDS
from reports import store, table
from supplements import public_supplements

# No article, attachment or spreadsheet strings may be projected into CI output.
# Titles, redirects, locators, names and even filenames may be controlled by a publisher.
COLUMNS = dict(
    code="栏目编号",
    province="地区",
    level="层级",
    name="栏目",
    status="结果",
    assisted="辅助环境读取",
    pages_read="目录页数",
    retried="补查目录",
    recovered="补查读到",
    repaired="补全分页原文或附件",
    latest="可见最新日期",
    found="识别公告",
    selected="选中",
    notices="已读",
    disposal="处置公告",
    earlier="已复核行",
    unmatched="未匹配行",
    matches="比对既有记录",
    reopened="重核行",
    holds="单列行",
    inline="有正文表的公告",
    manual="待查附件",
    text_only="无可识别附件或正文表",
    first_seen="新见原文",
    changes="变化原文或附件",
    errors="异常数",
    skipped="达到上限未取",
    flags="范围提示",
    url="政府栏目",
)
HEX = re.compile(r"[0-9a-f]{64}")
ISSUES = {
    "可见最新公告早于截止日 60 天，检查栏目是否已迁移": "可见最新日期超过60天",
    "达到单栏目条数上限": "条数受限",
    "可见最早日期晚于起点，可能需翻页": "日期未覆盖起点",
    "分页内容重复": "分页重复",
    "仅配置首个目录页": "只检查首页",
    "站外或参数异常的公告链接": "存在未解析链接",
}


TRANSIENT = frozenset(
    {
        "域名解析",
        "同站超时暂缓",
        "curl 6",
        "curl 7",
        "curl 28",
        "curl 35",
        "curl 52",
        "curl 56",
        "HTTP 500",
        "HTTP 502",
        "HTTP 503",
        "HTTP 504",
    }
)


TIMEOUT_PHASES = ("TCP 连接超时", "TLS 握手超时", "等待响应超时", "传输超时")


def read_index(path):
    """An artifact is input, never code or a source of URLs to crawl."""
    if path.stat().st_size > 8_000_000:
        raise ValueError("上次索引文件过大")
    data = json.loads(path.read_text(encoding="utf-8"))
    validated_fingerprints(data)
    return data


def read_previous(path):
    return read_index(path)["fingerprints"]


def validated_fingerprints(data):
    if (
        not isinstance(data, dict)
        or data.get("schema") != 1
        or not isinstance(data.get("fingerprints"), dict)
    ):
        raise ValueError("上次索引版本不符")
    prior = data["fingerprints"]
    if any(
        not HEX.fullmatch(k) or not isinstance(v, str) or not HEX.fullmatch(v) for k, v in prior.items()
    ):
        raise ValueError("上次索引摘要无效")
    return prior


def checked_day(value):
    try:
        return date.fromisoformat(value).isoformat() if value else ""
    except (ValueError, TypeError):
        return ""


def failure_class(error):
    value = error["message"]
    match = re.search(r"(?:HTTP |curl )\d{1,3}\b", value)
    if match:
        return match[0]
    if value == "域名解析失败":
        return "域名解析"
    if value == "同站连续连接超时，暂缓访问":
        return "同站超时暂缓"
    if value == "无本地快照":
        return "缺少快照"
    if error["stage"] == "目录":
        return "目录格式或下载"
    if error["stage"] == "附件":
        return "附件格式或下载"
    return "正文格式或下载"


def aggregate(report):
    """The entire interface between collectors is counters, fixed labels and digests."""
    counts, errors, entries = defaultdict(Counter), defaultdict(set), defaultdict(list)
    owners = {n["url"]: n["feed"] for n in report["notices"]}
    for error in report["errors"]:
        code = error["feed"]
        counts[code]["errors"] += 1
        errors[code].add(failure_class(error))

        for stage in TIMEOUT_PHASES:
            if error["message"] == f"下载失败（curl 28，{stage}）":
                errors[code].add(stage)

    def track(code, url, checksum, page=False):
        if not HEX.fullmatch(checksum):
            raise ValueError("摘要异常")
        entries[code].append([digest(url.encode()), checksum, page])

    for notice in report["notices"]:
        group = counts[notice["feed"]]
        group["notices"] += 1
        group["disposal"] += int(notice["kind"] == "核查处置")
        group["text_only"] += int(not notice["attachments"])
        group["corrections"] += int(any("更正或撤回" in f for f in notice["flags"]))
        track(notice["feed"], notice["url"], notice["content_sha256"], True)
        for ref in notice["attachments"]:
            group["manual"] += int(bool(ref.get("manual")))
            group["holds"] += ref.get("counts", {}).get("hold", 0)
            group["passes"] += ref.get("counts", {}).get("pass", 0)
            if ref.get("ext") == "html":
                group["inline"] += 1
            if ref.get("sha256"):
                key = ref["url"] + {"html": "#inline", "wps": "#wps"}.get(ref.get("ext"), "")
                track(notice["feed"], key, ref["sha256"])
    for row in report["candidates"]:
        group = counts[owners[row["url"]]]
        if row.get("reviewed_as"):
            group["earlier"] += 1
        elif row["existing"]:
            group["matches"] += 1
        else:
            group["unmatched"] += 1
        group["reopened"] += int(row["queue"] == "重新复核")

    rows = {}
    for item in report["feeds"]:
        code = item["code"]
        metrics = counts[code]
        for key in ("found", "selected", "skipped", "pages_read"):
            metrics[key] = int(item[key])
        metrics["retried"] = int(bool(item.get("retried")))
        metrics["repaired"] = int(bool(item.get("repaired")))
        metrics["recovered"] = metrics["retried"] * int(bool(metrics["pages_read"]))
        flags = [label for issue, label in ISSUES.items() if issue in item["issues"]]
        flags.extend(sorted(errors[code]))
        rows[code] = dict(
            metrics=dict(metrics), flags=flags, latest=checked_day(item["latest"]), entries=entries[code]
        )
    return rows


def projection(report, options, previous=None, *, assisted=None):
    """Do the baseline comparison once, after joining disjoint sets of publishers."""
    rows = aggregate(report)
    assisted = assisted or {}
    overlap = rows.keys() & assisted.keys()
    if any(not assisted[code]["metrics"].get("errors") for code in overlap):
        raise ValueError("重复的辅助栏目")
    # A partial handoff never suppresses the ordinary request. Retain it only
    # when macOS got no directory at all. Keep its own errors and notice count.
    assisted = {
        code: row
        for code, row in assisted.items()
        if code not in rows or not rows[code]["metrics"]["pages_read"]
    }
    rows.update(assisted)
    output, totals, fingerprints = [], Counter(), {}
    for code in sorted(rows, key=lambda c: (FEEDS[c]["province"], c)):
        feed, item = FEEDS[code], rows[code]
        metrics, flags = Counter(item["metrics"]), item["flags"]
        metrics["assisted"] = int(code in assisted)
        for identifier, checksum, page in item["entries"]:
            fingerprints[identifier] = checksum
            if previous is not None:
                old = previous.get(identifier)
                if old is None:
                    metrics["first_seen"] += int(page)
                elif old != checksum:
                    metrics["changes"] += 1
        totals.update(metrics)
        if "同站超时暂缓" in flags:
            status = "同站连接未恢复"
        elif not metrics["pages_read"]:
            status = "目录未读到"
        elif metrics["errors"]:
            status = "部分异常"
        elif metrics["skipped"]:
            status = "达到上限"
        elif "可见最新日期超过60天" in flags:
            status = "栏目可能过旧"
        elif not metrics["notices"]:
            status = "本次未读到适用公告"
        else:
            status = "已读公告"
        row = {key: metrics[key] for key in COLUMNS}
        row.update(
            code=code,
            province=feed["province"],
            level=feed["level"],
            name=feed["name"],
            url=feed["url"],
            status=status,
            latest=checked_day(item["latest"]),
            flags="、".join(flags),
        )
        output.append(row)
    regions = {r["province"] for r in output} - {"全国"}
    reached = {r["province"] for r in output if r["pages_read"]} & regions
    active = {r["province"] for r in output if r["notices"]} & regions
    counters = {
        k: totals[k]
        for k in (
            "notices",
            "retried",
            "recovered",
            "repaired",
            "disposal",
            "first_seen",
            "changes",
            "corrections",
            "pages_read",
            "skipped",
            "errors",
            "passes",
            "holds",
            "earlier",
            "matches",
            "unmatched",
            "reopened",
            "inline",
            "manual",
            "text_only",
        )
    }
    supplements = public_supplements(report, fingerprints, previous)
    counters.update(
        supplement_errors=sum("updated" not in row for row in supplements),
        targets=len(output),
        assisted=len(assisted),
        assisted_partial=sum(bool(r["errors"]) for r in output if r["assisted"]),
        assisted_notices=sum(r["notices"] for r in output if r["assisted"]),
        read=sum(bool(r["pages_read"]) for r in output),
        regions=len(regions),
        regions_read=len(reached),
        regions_with_notices=len(active),
        regions_unreached=sorted(regions - reached),
        stale=sum("可见最新日期超过60天" in r["flags"] for r in output),
        national_read=sum(int(r["level"] == "国家" and r["pages_read"] > 0) for r in output),
    )
    return dict(
        schema=1,
        checked_on=checked_day(report["scanned_at"][:10]),
        offline=bool(report["offline"]),
        window=options,
        compared=previous is not None,
        counts=counters,
        feeds=output,
        supplements=supplements,
        fingerprints=fingerprints,
    )


def coverage_delta(before, after):
    """Only compare identical registered directories. Never print a value from an old artifact."""
    if not isinstance(before, list) or not before:
        return None
    prior = {}
    for item in before:
        if not isinstance(item, dict) or not isinstance(code := item.get("code"), str):
            return None
        if code not in FEEDS or item.get("url") != FEEDS[code]["url"]:
            continue
        if code in prior or type(item.get("pages_read")) is not int or not 0 <= item["pages_read"] <= 8:
            return None
        prior[code] = bool(item["pages_read"])
    current = {r["code"]: r["pages_read"] > 0 for r in after}
    same = current.keys() & prior.keys()
    extra = current.keys() - prior.keys()
    if not same:
        return None
    return dict(
        common=len(same),
        before=sum(prior[k] for k in same),
        after=sum(current[k] for k in same),
        regained=sorted(k for k in same if current[k] and not prior[k]),
        lost=sorted(k for k in same if prior[k] and not current[k]),
        added=len(extra),
        added_read=sum(current[k] for k in extra),
        added_notices=sum(r["notices"] for r in after if r["code"] in extra),
    )


def coverage_notes(public):
    notes = []
    if change := public.get("coverage_delta"):
        notes.append(
            f"- 和基准报告共有 {change['common']} 个相同入口。上轮读到 {change['before']} 个，本轮读到 {change['after']} 个。"
        )
        for key, label in (("regained", "恢复读取"), ("lost", "本轮未能再读到")):
            if codes := change[key]:
                notes.append(
                    f"- {label} {len(codes)} 个，包括"
                    + "、".join(FEEDS[k]["name"] for k in codes)
                    + "。"
                )
        if change["added"]:
            notes.append(
                f"- 另有 {change['added']} 个新增或变更入口，读到 {change['added_read']} 个，取得 {change['added_notices']} 篇公告。"
            )
    failures = Counter(
        r["flags"].split("、")[0] or "未分类" for r in public["feeds"] if not r["pages_read"]
    )
    if failures:
        notes.append(
            "- 未读到目录的原因按栏目统计，"
            + "，".join(f"{label} {count} 个" for label, count in failures.most_common())
            + "。"
        )
    return notes


def markdown(public):
    c = public["counts"]
    window = public["window"]
    gaps = "、".join(c["regions_unreached"])
    missing = f"未读到目录的省级行政区包括{gaps}。" if gaps else "各目标地区都有可读目录。"
    lines = [
        "## 黑食堂 · 全国抽检通报核对",
        "",
        f"北京时间 {window['first']} 至 {window['last']}，每栏最多 {window['pages']} 页、{window['limit']} 篇。"
        + ("本次为本地缓存回放。" if public["offline"] else ""),
        "",
        f"- 读到 **{c['read']} / {c['targets']}** 个栏目，含总局 {c['national_read']} 个。"
        f"省级行政区读到 {c['regions_read']} / {c['regions']} 个，{c['regions_with_notices']} 个读到适用公告。",
        *coverage_notes(public),
        f"- 对 {c['retried']} 个暂时无法访问的目录做了补查，其中 {c['recovered']} 个恢复。"
        f"另有 {c.get('repaired', 0)} 个栏目补齐了分页、原文或附件。",
        f"- {missing}{c['stale']} 个栏目最新日期超过 60 天。"
        f"共 {c['errors']} 项访问或解析异常，{c['skipped']} 篇因单栏上限未读取。",
        f"- 读到 **{c['notices']}** 篇公告，其中核查处置 {c['disposal']} 篇，更正或撤回线索 {c['corrections']} 篇。",
        f"- 尚未与正式库匹配 **{c['unmatched']}** 行，另有 {c['matches']} 行有库内线索。"
        f"已复核同版 {c['earlier']} 行。{c['reopened']} 行需重新复核。",
        f"- 单列异议等 {c['holds']} 行，有正文表的公告 {c['inline']} 篇。"
        f"需人工查页的附件或正文表 {c['manual']} 个，无可识别附件或正文表的公告 {c['text_only']} 篇。",
        f"- 与基准索引相比，新见原文 {c['first_seen']} 篇，变化的原文或附件 {c['changes']} 项。"
        if public["compared"]
        else "- 本轮建立索引，没有可比较的上次结果。",
        "",
        "地区按发布机关归类。目录可读不代表全省覆盖，缺少记录不能推断没有新通报。"
        "候选只供核对，不计入正式库。公开报告不含候选行及其单位名称。",
        "",
        "下载本次报告，在项目根目录执行 `npm run data:national -- --replay coverage.json` 可按相同范围重新采集。"
        "加 `--gaps` 只补查未读到或有异常的栏目。已登录 GitHub CLI 时，`npm run data:gaps` 会读取最近一次成功的主分支报告并在本机补查。",
        "",
    ]
    if c.get("assisted"):
        names = "、".join(r["name"] for r in public["feeds"] if r["assisted"])
        lines[5:5] = [
            f"- 其中 {c['assisted']} 个栏目由 Ubuntu 读取，共 {c['assisted_notices']} 篇公告，已包含在合计中。涉及{names}。",
        ]
        if c.get("assisted_partial"):
            lines[6:6] = [
                f"- Ubuntu 有 {c['assisted_partial']} 个栏目只读到部分内容，逐栏标为部分异常，未读到的公告不计入合计。"
            ]
    for item in public.get("supplements", []):
        label = f"[{item['name']}市市场监管局]({item['url']})"
        details = (
            f"目录显示更新于 {item['updated']}，累计 {item['total']:,} 行。" if "updated" in item else ""
        )
        lines.extend(
            [
                "### 补充数据集",
                "",
                f"{label}的食品监督抽查不合格信息。{details}{item['status']}。"
                "仅核对目录元数据，未计入上述公告、栏目或候选行。未提供受检单位名称，不能凭地址确认商户。",
                "",
            ]
        )
    lines += [
        "### 各栏目",
        "",
        "| 入口 | 结果 | 最新可见 | 已读公告 | 未匹配行 | 异常和范围提示 |",
        "| --- | --- | --- | ---: | ---: | --- |",
    ]
    for r in public["feeds"]:
        lines.append(
            f"| [{r['name']}]({r['url']}) | {r['status']} | {r['latest'] or '—'} | "
            f"{r['notices']} | {r['unmatched']} | {r['flags'] or '—'} |"
        )
    return "\n".join(lines) + "\n"


def publish(report, options, folder, previous=None, *, assisted=None, prior_feeds=None):
    folder.mkdir(parents=True, exist_ok=True)
    public = projection(report, options, previous, assisted=assisted)
    if delta := coverage_delta(prior_feeds, public["feeds"]):
        public["coverage_delta"] = delta
    store(folder / "coverage.json", public)
    (folder / "summary.md").write_text(markdown(public), encoding="utf-8")
    # reports.table refuses overwrites by design. Here only this specific public
    # file is replaced, leaving the immutable timestamped local reviews intact.
    csv_path = folder / "feeds.csv"
    csv_path.unlink(missing_ok=True)
    table(csv_path, COLUMNS, public["feeds"])
    return public


def gap_summary(baseline, supplement):
    """Count directory reach once. A successful retry need not add an entire new directory."""
    before = {r["code"]: r for r in baseline["feeds"]}
    after = {r["code"]: r for r in supplement["feeds"]}
    prior = {code for code, row in before.items() if row["pages_read"]}
    read = {code for code, row in after.items() if row["pages_read"]}
    all_read = prior | read
    missing = before.keys() - all_read

    def regions(codes):
        return {FEEDS[code]["province"] for code in codes} - {"全国"}

    scope = regions(before)
    still_missing = sorted(scope - regions(all_read))
    extra = sorted(regions(all_read) - regions(prior))
    lines = [
        "## 目录补查对照",
        "",
        f"原报告读到 {len(prior)}/{len(before)} 个栏目，补查另读到 {len(read - prior)} 个。"
        f"合并后读到 {len(all_read)}/{len(before)} 个栏目，涉及 {len(regions(all_read))}/{len(scope)} 个省级行政区。",
        "",
        f"- 新读到的地区包括{'、'.join(extra)}。" if extra else "- 没有新读到的地区。",
        f"- 未读到目录的地区包括{'、'.join(still_missing)}。"
        if still_missing
        else "- 本次各地区均有目录可读。",
        "- 按栏目编号去重。目录可读不代表读完所有公告，两次的公告、附件和样品数量不能直接相加。",
        "",
        "| 补查栏目 | 原报告 | 本次 |",
        "| --- | --- | --- |",
    ]
    for code, row in after.items():
        feed = FEEDS[code]
        old = "目录未读到" if code not in prior else "部分异常" if before[code]["errors"] else "已读目录"
        lines.append(f"| [{feed['name']}]({feed['url']}) | {old} | {row['status']} |")
    if missing:
        lines += ["", "仍未读到的栏目包括" + "、".join(sorted(FEEDS[c]["name"] for c in missing)) + "。"]
    return "\n".join(lines) + "\n"
