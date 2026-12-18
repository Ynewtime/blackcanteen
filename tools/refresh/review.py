"""A self-contained local reading aid. No approvals, storage, requests or publication."""

import json
from base64 import b64encode
from collections import Counter
from hashlib import sha256
from pathlib import Path

from http_source import official


def compact(value):
    if isinstance(value, (list, tuple)):
        return " / ".join(str(x) for x in value if x != "")
    return str(value or "")


def link(label, url, page=None):
    try:
        href = official(url)
    except (ValueError, TypeError):
        return None
    if type(page) is int and 1 <= page <= 250:
        href += f"#page={page}"
    return label, href


def entry(tag, title, subtitle, fields, links, kind=""):
    return dict(
        tag=tag,
        title=title,
        subtitle=subtitle,
        fields=[(label, compact(value)) for label, value in fields if compact(value)],
        links=[item for item in links if item],
        kind=kind,
    )


def sections(report, scans):
    priority, issues, candidates, notices, hints, manual = [], [], [], [], [], []
    reviewed = []
    files = {r["url"]: r for r in scans}
    feeds = {f["code"]: f["name"] for f in report["feeds"]}

    def area(n):
        return " · ".join(t for t in [feeds.get(n["feed"], n["feed"]), n["published"]] if t)

    for problem in report["errors"]:
        row = entry(
            "采集异常", problem["message"], problem["stage"], [], [link("查看入口", problem["url"])]
        )
        issues.append(row)
        priority.append(row)
    for feed in report["feeds"]:
        if feed["issues"]:
            row = entry(
                "目录待查",
                feed["name"],
                compact(feed["issues"]),
                [
                    ("最早可见", feed["oldest"]),
                    ("最新可见", feed["latest"]),
                    ("本次选中", str(feed["selected"])),
                ],
                [link("打开栏目", feed["url"])],
            )
            issues.append(row)
            priority.append(row)

    for n in report["notices"]:
        source = link("监管原文", n["url"])
        location = area(n)
        correction = any("更正或撤回" in s for s in n["flags"])
        changed = n["revision"] == "内容变化"
        old = n["existing"]
        row = entry(
            "更正待查" if correction else n["revision"] if changed else n["kind"],
            n["title"],
            location,
            [
                ("日期依据", n["date_basis"]),
                ("相对上次", n["revision"]),
                ("留意", n["flags"]),
                ("已引用本页", old),
                ("附件或正文表", str(len(n["attachments"]))),
                ("处置线索", str(len(n["hints"]))),
            ],
            [source],
            n["revision"],
        )
        notices.append(row)
        if changed or correction:
            priority.append(row)
        for h in n["hints"]:
            hints.append(
                entry(
                    "处置线索",
                    compact(h["cues"]),
                    f"{location} · 正文第 {h['paragraph']} 段",
                    [
                        ("出处", n["title"]),
                        ("可能编号", h["samples"]),
                        ("核实要点", "按原文确认供货方、受检单位、同一批次及最终处置结果。"),
                    ],
                    [source],
                )
            )

        for a in n["attachments"]:
            file = link("打开附件", a["url"])
            for held in a.get("held", []):
                priority.append(
                    entry(
                        "暂不提取",
                        held["reason"] + f" · 第 {held['row']} 行",
                        location,
                        [
                            ("原表位置", f"{held['sheet']} · 第 {held['row']} 行"),
                            ("附件", a["caption"]),
                            ("公告", n["title"]),
                        ],
                        [source, file],
                    )
                )
            if a.get("revision") == "内容变化":
                priority.append(
                    entry(
                        "附件替换",
                        a["caption"],
                        location,
                        [("公告", n["title"]), ("已引用原文", old)],
                        [source, file],
                    )
                )
            if not a.get("manual"):
                continue
            scan = files.get(a["url"], {})
            hits = scan.get("hits", [])
            other = scan.get("other", [])
            scanned = bool(scan.get("count"))
            important = bool(hits or other or scan.get("sparse"))
            tag = (
                "异议等字样"
                if other
                else "不合格字样"
                if hits
                else "文字较少"
                if important
                else "未命中字样"
                if scanned
                else "需查原件"
            )
            why = a["manual"]
            short = compact(why[:3]) + (f" 等 {len(why)} 处" if len(why) > 3 else "")
            links = [source, file]
            if scan.get("count", 0) > 1:
                links.extend(link(f"第 {p} 页", a["url"], p) for p in sorted(set(hits + other))[:20])
            manual.append(
                entry(
                    tag,
                    a["caption"],
                    location,
                    [
                        ("含异议等字样", other),
                        ("含不合格字样", hits),
                        ("识别文字少", scan.get("sparse")),
                        ("原件页数", scan.get("count")),
                        ("说明", scan.get("note") or short),
                        ("公告", n["title"]),
                        ("摘要", a.get("sha256")),
                    ],
                    links,
                    "定位提示" if important else "其他原件",
                )
            )

    by_url = {n["url"]: n for n in report["notices"]}
    for c in report["candidates"]:
        n = by_url[c["url"]]
        original = [compact(v) for v in c["assays"]]
        field_diffs = c.get("assay_differences", [])
        conflict = any("抽样编号匹配但" in flag or "多个旧样品" in flag for flag in c["flags"])
        changed = c["revision"] == "内容变化"
        kind = "未匹配" if not c["existing"] else "库内线索"
        title = c["food"] + " · " + c["merchant"]
        tag = (
            "身份冲突"
            if conflict
            else "项目待对照"
            if c.get("assay_check", "").startswith("项目名称")
            else "检验字段"
            if field_diffs
            else "原行变化"
            if changed
            else c["match"]
        )
        row = entry(
            c.get("reviewed_as") or tag,
            title,
            area(n) + " · " + c["role"],
            [
                ("复核日期", c.get("reviewed_on")),
                ("既有结论", c.get("reviewed_note")),
                ("正式库编号", c.get("reviewed_sample")),
                ("待核事项", c["flags"]),
                ("旧库比对", c.get("assay_check")),
                ("旧库项目", c.get("old_assays")),
                ("文字差异", field_diffs),
                ("可能的旧记录", c["existing"]),
                ("原表项目", c["finding"]),
                ("单列结果", c["reading"]),
                ("单列标准", c["standard"]),
                ("单列明示", c["claim"]),
                ("拆分参考", original if len(original) > 1 else []),
                ("抽样编号", c["sample"]),
                ("商标", c["mark"]),
                (c["date_header"] or "批次原文", c["date_text"]),
                ("表列供货线索", c["supplier"]),
                ("供货证据类型", c["evidence"]),
                ("生产方原文", c["maker_statement"]),
                ("进货来源原文", c["purchase_hint"]),
                ("相对上次", c["revision"]),
                ("公告", n["title"]),
                (
                    "表内位置",
                    f"{c['sheet']} · 第 {c['row']} 行"
                    + (" · 序号 " + c["number"] if c["number"] else ""),
                ),
                ("候选编号", c["id"]),
            ],
            [link("监管原文", c["url"]), link("对应附件", c["attachment"], c.get("page"))],
            kind,
        )
        if c.get("reviewed_as"):
            reviewed.append(dict(row, kind=c["reviewed_as"]))
            continue
        candidates.append(row)
        if changed or conflict or field_diffs or c.get("queue") == "重新复核":
            priority.append(row)

    rank = {
        "采集异常": 0,
        "更正待查": 1,
        "附件替换": 2,
        "内容变化": 3,
        "暂不提取": 4,
        "身份冲突": 5,
        "项目待对照": 6,
        "检验字段": 6,
    }
    priority = [dict(row, kind=row["tag"]) for row in priority]
    priority.sort(key=lambda r: rank.get(r["tag"], 9))
    manual.sort(key=lambda r: (r["kind"] != "定位提示", r["tag"] != "异议等字样"))
    notices.sort(key=lambda r: r["kind"] == "内容相同")
    candidates.sort(key=lambda r: (r["tag"] not in rank, r["kind"] == "库内线索"))
    groups = [
        ("优先核对", "汇总异议、变化和覆盖缺口。这里的条目与其他分类会有重叠。", priority),
        ("样品候选", "逐行对照原表。未匹配不等于新增，标称生产不证明实际供货。", candidates),
        ("监管公告", "更正与撤回需优先核实。首次见到按本地记录判断。", notices),
        ("处置线索", "段序和关键词仅供定位。核对原文中的具体批次与最终结论。", hints),
        ("附件查页", "只提示待看的页码。表头可能命中，未命中也要查原件。", manual),
        ("覆盖缺口", "本轮发现的抓取异常和目录问题。未抓到内容不能推断没有新通报。", issues),
    ]
    if reviewed:
        groups.append(
            ("已复核", "与已复核的正文、附件和表内位置相同。原件或匹配信息变化时重新核对。", reviewed)
        )
    return groups


def render(folder, report, scans=()):
    template = Path(__file__).with_name("review.html").read_text(encoding="utf-8")
    groups = sections(report, scans)
    payload = {
        "groups": [
            dict(
                label=k, description=d, rows=r, choices=dict(Counter(x["kind"] for x in r if x["kind"]))
            )
            for k, d, r in groups
        ],
        "summary": report["summary"],
        "at": report["scanned_at"],
        "offline": report["offline"],
        "scope": report["scope"],
        "csv": [p.name for p in sorted(folder.glob("*.csv")) if p.name[:2].isdigit()],
    }
    # Untrusted text never becomes markup, code, a script end tag or a URL scheme.
    data = json.dumps(payload, separators=(",", ":"), ensure_ascii=False).replace("<", r"\u003c")
    code = template.split("<script>")[1].split("</script>")[0].encode()
    token = b64encode(sha256(code).digest()).decode()
    output = template.replace("__SCRIPT_HASH__", token).replace("__CONTENT__", data)
    path = folder / "00-本地复核.html"
    path.write_text(output, encoding="utf-8")
    return path
