"""Isolated parser. Input is one cached document; output contains only review candidates."""

import json
import sys
from collections import Counter
from pathlib import Path

from http_source import Unavailable
from pages import text
from tables import column, extract, field, sheet_rows


def pdf_rows(path):
    import pdfplumber

    # Require a fixed grid and a repeatable header. Never recover numbers from an image.
    with pdfplumber.open(path) as pdf:
        if len(pdf.pages) > 160:
            raise Unavailable("PDF 超过 160 页，需分段复核")
        header = None
        for number, page in enumerate(pdf.pages, 1):
            try:
                if len(page.chars) < 30:
                    yield number, None, "整页缺少可读文字"
                    continue
                tables = page.extract_tables()
                if not tables:
                    yield number, None, "未定位表格"
                for index, raw in enumerate(tables, 1):
                    rows = [[field(text(cell)) for cell in row] for row in raw]
                    own = next(
                        (row for row in rows[:12] if {"merchant", "food"} <= set(map(column, row))), None
                    )
                    if own:
                        header = own
                    elif not header or len(rows[0]) != len(header) or not rows[0][0].isdigit():
                        yield number, None, "跨页表头或列数待核"
                        continue
                    else:
                        rows.insert(0, header)
                    yield number, rows, f"第 {number} 页 · 表 {index}"
            finally:
                page.close()


def parse(path, caption):
    stats, candidates, manual, held = Counter(), [], [], []
    with path.open("rb") as handle:
        pdf = handle.read(4) == b"%PDF"
    batches = (
        pdf_rows(path) if pdf else ((0, rows, name) for name, rows in sheet_rows(path.read_bytes()))
    )
    if caption.lower().endswith(".wps") and not pdf:
        from word_tables import word_rows

        batches = [(0, word_rows(path), "WPS 正文表 1")]
    for number, rows, name in batches:
        if not rows:
            if number:
                manual.append(f"第 {number} 页 · {name}")
            else:
                stats["skipped_sheets"] += 1
            continue
        found, counts = extract(name, rows, caption, held)
        stats.update(counts)
        if counts.get("unknown_sheets"):
            manual.append(name + " · 表头未识别")
        if number:
            for entry in found:
                entry["page"] = number
                entry["flags"].append("PDF 需比对页码、序号及换行")
        if name == "WPS 正文表 1":
            for entry in found:
                entry["flags"].append("WPS 需对照原件核实格式、数值与上下标")
        candidates.extend(found)
    if not any(stats[k] for k in ("pass", "hold", "candidate")) and not manual:
        manual.append("没有可核对的数据行")
    return {"counts": dict(stats), "candidates": candidates, "manual": manual, "held": held}


if __name__ == "__main__":
    try:
        import resource

        # Bound memory and parser time independently of the local cache and the parent command.
        resource.setrlimit(resource.RLIMIT_CPU, (50, 55))
        if sys.platform.startswith("linux"):
            resource.setrlimit(resource.RLIMIT_AS, (1024**3, 1024**3))
    except (ImportError, ValueError, OSError):
        pass
    try:
        output = parse(Path(sys.argv[1]), sys.argv[2])
    except Unavailable as exc:
        output = {"error": str(exc)}
    except Exception as exc:
        output = {"error": "附件无法解析，需核对原文（" + type(exc).__name__ + "）"}
    sys.stdout.buffer.write(json.dumps(output, ensure_ascii=False).encode("utf-8"))
