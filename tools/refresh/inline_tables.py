"""Inspect only explicit, rectangular food inspection tables in official bulletins."""

import json
import re
from collections import Counter

from http_source import Unavailable, digest
from pages import soup_of, text
from tables import MAX_CELLS, MAX_COLS, MAX_ROWS, SUB, SUPER, column, extract, field

YUEYANG_HEADER = tuple(
    "序号 抽样编号 报告书编号 被抽样单位名称 被抽样单位地址 标称生产企业名称 标称生产企业地址 "
    "样品名称 抽样日期 生产日期/批号 检验项目 检验结果 不合格项目标准值及检出值".split()
)
YUEYANG_TITLE = "岳阳市岳阳楼区市场监督管理局食品日常监督抽检信息公示"


def yueyang_rows(rows):
    """Validate the preamble and per-row verdicts. The limit precedes the result."""
    if not rows[2][0].startswith(YUEYANG_TITLE) or tuple(rows[3]) != YUEYANG_HEADER:
        return None
    total = re.search(r"抽检(\d+)批次。经检验，合格样品(\d+)批次，不合格样品(\d+)批次", rows[1][0])
    body = rows[4:]
    verdicts = Counter(r[11] for r in body)
    if not total or tuple(map(int, total.groups())) != (len(body), verdicts["合格"], verdicts["不合格"]):
        return None
    # Preserve physical row numbers, use only the labelled sample date, and
    # never infer a purchase from a production date or lot code.
    out = [[], [], [], rows[3][:9] + ["", "", "检验结论", "不合格项目", "标准值", "检验值"]]
    for i, row in enumerate(body, 1):
        if row[0] != str(i):
            return None
        if row[11] == "合格" and not row[12]:
            out.append(row + ["", ""])
            continue
        m = re.fullmatch(r"([^║；;]{1,64})║([≤≥]\d+(?:\.\d+)?([mμµ]?g/kg))║(\d+(?:\.\d+)?\3)", row[12])
        if row[11] != "不合格" or not m:
            return None
        out.append(row[:12] + [m[1], m[2], m[4]])
    return out


def caption_for(table):
    label = table.find("caption", recursive=False)
    if label and text(label.get_text()):
        return text(label.get_text())[:120]
    # Stop at the nearest non-empty heading. Never use a previous table's label.
    container = (
        table.parent if table.find_previous_sibling() is None and table.parent.name == "div" else table
    )
    for block in container.find_previous_siblings(limit=6):
        if block.name not in ("p", "h2", "h3", "h4", "strong"):
            break
        title = text(block.get_text())
        if title:
            return title[:120]
    return ""


def inline_tables(body):
    if b"<table" not in body.lower():
        return None
    dom = soup_of(body)
    tables = []
    manual = []
    totals, held, candidates = Counter(), [], []
    cell_count = 0
    for position, table in enumerate(dom.select("table"), 1):
        # Skip layout wrappers. Avoid accidentally inheriting data from nested tables.
        if table.find("table"):
            continue
        trs = table.find_all("tr")
        if len(trs) < 2:
            continue
        prefixed = len(trs) > 4 and text(trs[0].get_text()).startswith(YUEYANG_TITLE)
        header = trs[3 if prefixed else 0].find_all(["td", "th"], recursive=False)
        cols = [column(c.get_text()) for c in header]
        if not {"food", "merchant"} <= set(cols) or not set(cols) & {"finding", "result", "judgment"}:
            continue
        # Only proceed where a row carries a finding or a verdict. Counts or
        # explanations alone are not a test. The same row rules apply to XLS.
        name = "正文表 " + str(position)
        if len(trs) > MAX_ROWS or len(cols) > MAX_COLS or cell_count + len(trs) * len(cols) > MAX_CELLS:
            raise Unavailable("正文表格超出核对上限")
        cell_count += len(trs) * len(cols)
        caption = caption_for(table)
        if re.search(r"(?<!不)合格", caption) and "不合格" not in caption:
            continue
        if any(
            el.has_attr("hidden")
            or el.get("aria-hidden") == "true"
            or re.search(r"display:none|visibility:hidden", text(el.get("style")).lower())
            for el in [table, *table.parents, *table.select("[hidden],[aria-hidden],[style]")]
        ):
            manual.append(name + " · 含隐藏内容")
            continue
        if table.select_one("img,script,iframe,object,del,s"):
            manual.append(name + " · 含图像或需核实的标注")
            continue
        rows = []
        for index, tr in enumerate(trs):
            cells = tr.find_all(["td", "th"], recursive=False)
            if prefixed and index < 3:
                if (
                    len(cells) != 1
                    or cells[0].get("colspan") != "13"
                    or cells[0].get("rowspan", "1") != "1"
                ):
                    manual.append(name + " · 表头范围需核对")
                    break
                rows.append([field(text(cells[0].get_text()))])
                continue
            if len(cells) != len(cols) or any(
                tag.get(attr, "1") != "1" for tag in cells for attr in ("rowspan", "colspan")
            ):
                manual.append(name + " · 有合并单元格或列数不同")
                break
            for tag in tr.select("sup,sub"):
                tag.replace_with(tag.get_text().translate(SUPER if tag.name == "sup" else SUB))
            rows.append([field(text(c.get_text())) for c in cells])
        else:
            tables.append([name, caption, rows])
            if prefixed:
                rows = yueyang_rows(rows)
                if rows is None:
                    manual.append(name + " · 批次数、项目或限值顺序需核对")
                    continue
            # A failure-only designation must explicitly name the table, not mention
            # a failure somewhere in a paragraph about a mixed inspection.
            fail_only = re.match(
                r"^(?:附件\d*[：:]?)?(?:食品安全|食品)?(?:监督)?抽检(?:产品)?不合格(?:产品|食品|样品)?信息",
                caption,
            )
            items, counts = extract(name, rows, "不合格信息" if fail_only else "", held)
            totals.update(counts)
            if counts.get("unknown_sheets"):
                manual.append(name + " · 列名需核对")
            for row in items:
                row["flags"].append("正文表需核对序号、表头与备注")
                if prefixed:
                    row["flags"].append("取抽样日期，生产日期或批号另列。标准值在检出值之前")
            candidates.extend(items)
    if not tables and not manual:
        return None
    signature = digest(json.dumps(tables, ensure_ascii=False, separators=(",", ":")).encode())
    return dict(sha256=signature, candidates=candidates, counts=dict(totals), held=held, manual=manual)
