"""Compare cached Excel documents with national.json, with no network or database writes."""

import argparse
import json
import re
import subprocess
import sys
from collections import Counter, defaultdict
from datetime import UTC, datetime
from pathlib import Path

from http_source import Document, Reader, Unavailable, digest, official
from reconcile import key
from refresh import CACHE, ROOT, parse_cached
from reports import table


def records(data):
    """Read only the national supplement rows with exact physical Excel locators."""
    for r in data["rows"]:
        if r[6] not in {"label", "supply"}:
            continue
        match = re.match(r"(.+?) 第 (\d+) 行", r[2])
        if not match:
            continue
        src = data["sources"][r[1]]
        yield dict(
            id=r[0],
            notice=src[3],
            url=src[4],
            caption=src[5],
            locator=r[2],
            sheet=match[1].strip("《》"),
            line=int(match[2]),
            role=r[6],
            upstream=data["up"][r[4]][0],
            merchant=data["down"][r[5]][0],
            day=r[7],
            kind=r[8],
            food=r[9],
            sample=r[12],
        )


def compare(record, item):
    if not item:
        return ["未提取原行，核对留待核实表或原件"], []
    issues, notes = [], []
    for field, label in [("food", "食品"), ("merchant", "受检单位"), ("day", "批次日期")]:
        if key(record[field]) != key(item[field]):
            issues.append(label + "不同")
    if record["kind"] != item["kind"]:
        notes.append("日期口径再核")
    if key(item["sample"]) != key(record["sample"]):
        if not item["sample"] and "编号为公式，留空核对" in item["flags"]:
            notes.append("原编号是公式，未读取")
        else:
            issues.append("抽样编号不同")
    direct = record["role"] == "supply"
    if direct != bool(item["supplier"]):
        issues.append("供货角色不同")
    if key(record["upstream"]) != key(item["supplier" if direct else "maker"]):
        issues.append("上游名称不同")
    return issues, notes


def cached(reader, url, archive):
    canonical = official(url)
    if archive is None:
        return reader.read(canonical, sheet=True), None
    # Previous local collections indexed documents by a prefix of the URL hash.
    # This only locates the file. Compute a full content digest before parsing.
    name = digest(url.encode())
    path = next((archive / s for s in [name, name[:16]] if (archive / s).is_file()), None)
    if not path or path.is_symlink() or path.stat().st_size > 18 * 1024**2:
        raise Unavailable("找不到对应大小的历史快照")
    content = path.read_bytes()
    if not content.startswith((b"PK\x03\x04", b"\xd0\xcf\x11\xe0")):
        raise Unavailable("旧快照不是 Excel 表格")
    return Document(canonical, content, "本地归档"), path


def main():
    parser = argparse.ArgumentParser(
        description="只读回放全国补录的 Excel 原行，默认从刷新缓存核查，缺件单列。"
    )
    parser.add_argument("--archive", type=Path, help="可选，按 URL 摘要命名的原件目录")
    parser.add_argument(
        "--strict", action="store_true", help="缺件或有待确认的编号、日期口径时也返回非零"
    )
    args = parser.parse_args()
    if args.archive and not args.archive.is_dir():
        parser.error("指定目录不存在")
    db = json.loads((ROOT / "src" / "data" / "national.json").read_text(encoding="utf-8"))
    groups = defaultdict(list)
    for record in records(db):
        groups[(record["url"], record["caption"])].append(record)
    reader = Reader(CACHE / "cache", offline=True)
    output = []
    stats = Counter()
    for index, ((url, caption), items) in enumerate(groups.items(), 1):
        if index % 50 == 0:
            print(f"已读至第 {index}/{len(groups)} 个附件", file=sys.stderr, flush=True)
        try:
            doc, path = cached(reader, url, args.archive)
            found = parse_cached(reader, doc, caption, source=path)
        except (ValueError, OSError, subprocess.SubprocessError) as exc:
            message = str(exc) if isinstance(exc, Unavailable) else type(exc).__name__
            for row in items:
                output.append(dict(**row, issues=[message], status="未核"))
                stats["missing"] += 1
            continue
        by_row = {(i["sheet"], i["row"]): i for i in found["candidates"]}
        for row in items:
            issues, notes = compare(row, by_row.get((row["sheet"], row["line"])))
            stats["checked"] += 1
            if issues:
                stats["diff"] += 1
            else:
                stats[row["role"]] += 1
            if notes:
                stats["notes"] += 1
            output.append(
                dict(
                    **row,
                    issues=issues,
                    notes=notes,
                    sha256=doc.sha256,
                    status="关键字段不同" if issues else "另核备注" if notes else "关键字段一致",
                )
            )
    path = CACHE / ("原行回放-" + datetime.now(UTC).strftime("%Y%m%dT%H%M%S%fZ") + ".csv")
    table(
        path,
        dict(
            status="核对情况",
            id="样品编号",
            issues="待核字段",
            notes="口径或编号提示",
            locator="原定位",
            notice="通报",
            url="原表",
            sha256="本地附件 SHA256",
        ),
        output,
    )
    print(f"应核 {len(output)} 行，已核 {stats['checked']} 行，缺件或未解析 {stats['missing']} 行。")
    print(f"关键字段一致的供货记录 {stats['supply']} 行、标称生产 {stats['label']} 行。")
    print(f"关键字段不同 {stats['diff']} 行，编号或日期口径需另核 {stats['notes']} 行。")
    print("只核对表内身份、日期、角色和可读编号。未核对检验数值、处置文书、PDF 或后续更正。")
    print(path)
    if not stats["checked"] or stats["diff"]:
        return 2
    return 3 if args.strict and (stats["missing"] or stats["notes"]) else 0


if __name__ == "__main__":
    sys.exit(main())
