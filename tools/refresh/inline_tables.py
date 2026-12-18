"""Inspect only explicit, rectangular food inspection tables in official bulletins."""

import json
import re
from collections import Counter

from http_source import Unavailable, digest
from pages import soup_of, text
from tables import MAX_CELLS, MAX_COLS, MAX_ROWS, SUB, SUPER, column, extract, field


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
        header = trs[0].find_all(["td", "th"], recursive=False)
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
        for tr in trs:
            cells = tr.find_all(["td", "th"], recursive=False)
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
            candidates.extend(items)
    if not tables and not manual:
        return None
    signature = digest(json.dumps(tables, ensure_ascii=False, separators=(",", ":")).encode())
    return dict(sha256=signature, candidates=candidates, counts=dict(totals), held=held, manual=manual)
