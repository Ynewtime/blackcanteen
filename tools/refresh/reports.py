"""All output goes into a new local run directory, never into the web assets."""

import csv
import json
import re
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path
from tempfile import NamedTemporaryFile, mkdtemp

from review import render


def literal(value):
    if isinstance(value, list):
        value = " / ".join(map(str, value))
    value = re.sub(r"[\x00-\x1F\x7F]", " ", str(value if value is not None else ""))
    # A regulator's published name or spreadsheet cell must remain text in Excel.
    return "'" + value if re.match(r"^[\s\ufeff\u200b]*[=+\-@＝＋－＠]", value) else value


def table(path, columns, rows):
    with path.open("x", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, quoting=csv.QUOTE_ALL)
        w.writerow(columns.values())
        for row in rows:
            w.writerow(literal(row.get(k, "")) for k in columns)


def store(path, obj):
    with NamedTemporaryFile("w", encoding="utf-8", dir=path.parent, delete=False) as tmp:
        json.dump(obj, tmp, ensure_ascii=False, indent=2, sort_keys=True)
        tmp.write("\n")
    Path(tmp.name).replace(path)


def write_run(root, report):
    runs = root / "runs"
    runs.mkdir(exist_ok=True, parents=True)
    folder = Path(mkdtemp(prefix=datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ-"), dir=runs))
    notices = report["notices"]
    candidates = report["candidates"]
    files = [dict(**a, notice=n["url"]) for n in notices for a in n["attachments"]]
    counts = Counter()
    for ref in files:
        counts.update(ref.get("counts", {}))
    open_rows = [r for r in candidates if not r.get("reviewed_as")]
    summary = dict(
        feeds=len(report["feeds"]),
        notices=len(notices),
        files=len(files),
        previously_listed=sum(bool(n["existing"]) for n in notices),
        changed_notices=sum(n["revision"] == "内容变化" for n in notices),
        changed_files=sum(a.get("revision") == "内容变化" for a in files),
        unique_rows=len(candidates),
        reviewed_rows=len(candidates) - len(open_rows),
        reopened=sum(row["queue"] == "重新复核" for row in open_rows),
        assay_diffs=sum(bool(row["assay_differences"]) for row in open_rows),
        page_hints=sum(len(n["hints"]) for n in notices),
        needs_review=sum(not row["existing"] for row in open_rows),
        matches=sum(bool(row["existing"]) for row in open_rows),
        first_seen=sum(row["revision"] == "首次见到" for row in candidates),
        holds=counts["hold"],
        passes=counts["pass"],
        errors=len(report["errors"]),
        manual_files=sum(bool(a.get("manual")) for a in files),
        queues=dict(Counter(row["queue"] for row in candidates)),
    )
    report["summary"] = summary
    store(folder / "run.json", report)
    table(
        folder / "01-公告.csv",
        dict(
            feed="栏目",
            published="公告日期",
            date_basis="日期依据",
            title="公告",
            kind="类型",
            existing="已引用此页的样品编号",
            revision="相对上次运行",
            flags="待核事项",
            url="原文",
            content_sha256="正文和链接 SHA256",
        ),
        notices,
    )
    table(
        folder / "02-样品待核.csv",
        dict(
            queue="待办",
            reviewed_on="复核日期",
            reviewed_note="既有结论",
            reviewed_sample="已收录编号",
            revision="相对上次采集",
            match="与库内样品比对",
            existing="可能匹配的样品编号",
            assay_check="与可能匹配的旧记录比对",
            old_assays="旧库可能对应的项目和检验字段",
            assay_differences="检验字段文字差异（含缺值和格式差异）",
            flags="核对事项",
            role="上游字段",
            food="样品",
            merchant="被抽样单位",
            supplier="表列供货方线索",
            evidence="供货线索来自",
            purchase_hint="进货来源原文（主体待核）",
            maker="标称生产主体线索",
            maker_statement="生产方列原文",
            mark="商标",
            sample="抽样编号",
            date_text="原文日期或批号",
            date_header="日期列名",
            kind="日期口径",
            day="日期",
            finding="不合格项目或整段原文",
            reading="单列检验值",
            standard="单列标准",
            claim="单列明示",
            published="通报日",
            url="通报",
            attachment="附件",
            sheet="工作表或页码",
            row="表内行",
            number="原序号",
            id="候选编号",
            file_sha256="附件 SHA256",
            mentions="引用同一行的页面",
        ),
        candidates,
    )
    table(
        folder / "03-处置线索.csv",
        dict(
            published="通报日",
            title="公告",
            paragraph="正文段序",
            cues="核对词",
            samples="可能的编号",
            url="查证原文",
        ),
        (
            {"published": n["published"], "title": n["title"], "url": n["url"], **hint}
            for n in notices
            for hint in n["hints"]
        ),
    )
    table(
        folder / "04-附件.csv",
        dict(
            caption="附件",
            notice="公告",
            url="附件地址",
            revision="相对上次运行",
            sha256="附件 SHA256",
            manual="需人工查页",
            error="未获取或解析原因",
        ),
        files,
    )
    table(
        folder / "05-留待核实.csv",
        dict(notice="通报", attachment="附件", sheet="工作表或页码", row="表内行", reason="不提取原因"),
        (
            dict(notice=a["notice"], attachment=a["url"], **item)
            for a in files
            for item in a.get("held", [])
        ),
    )
    table(folder / "06-异常.csv", dict(stage="环节", url="原文", message="问题"), report["errors"])
    table(
        folder / "07-栏目.csv",
        dict(
            code="代号",
            name="栏目",
            url="入口",
            found="识别条数",
            latest="目录最新日期",
            oldest="目录最早日期",
            selected="本次选中",
            skipped="条数限制未取",
            issues="覆盖提示",
        ),
        report["feeds"],
    )
    message = [
        "本轮只生成待核资料，正式库和公开网页未改动。",
        "数据基准 " + report["reviewed_on"] + "。" + report["scope"],
        f"已读 {len(notices)} 篇原文、{len(files)} 个附件或正文表入口。{summary['previously_listed']} 篇已在库内被引用。",
        f"跳过 {counts['pass']} 行合格结果，单列 {counts['hold']} 行待核。按附件和行号去重后有 {len(candidates)} 行候选。",
        f"{summary['reviewed_rows']} 行原件相同且已经复核。其余有 {summary['matches']} 行存在库内匹配线索，"
        f"{summary['needs_review']} 行尚未匹配。未匹配不代表新增，不能直接入库。",
        f"有 {summary['assay_diffs']} 行的检验表述和可能匹配的旧记录不同。可能是简称、格式或缺值，请核对原件。",
        f"识别 {summary['page_hints']} 处核查线索。供货、处置和标签身份必须核对原文。扫描件、跨页和复检须逐项复核。",
        f"有 {summary['errors']} 项异常、{summary['manual_files']} 个附件或正文表需人工查页。查看 04、05、06、07 表，空结果不能推断没有新通报。",
    ]
    if summary["changed_notices"] or summary["changed_files"]:
        message.insert(
            2,
            f"先核对变更的 {summary['changed_notices']} 篇公告和 {summary['changed_files']} 个附件，不能据此删除旧记录。",
        )
    message.append("打开 00-本地复核.html 可按类别搜索并核对原件。")
    (folder / "读我.txt").write_text("\n".join(message) + "\n", encoding="utf-8")
    render(folder, report)
    print("\n".join(message))
    print(folder)
    return folder
