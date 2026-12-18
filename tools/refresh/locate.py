"""Optional local page finder. Never turn OCR text into a specimen, finding or role."""

import argparse
import json
import re
import subprocess
import sys
from datetime import UTC, datetime

from refresh import CACHE, HERE, ROOT
from reports import table
from review import render


def index_row(root, ref):
    row = dict(
        caption=ref["caption"], url=ref["url"], notice=ref["notice"], sha256=ref.get("sha256", "")
    )
    sha = row["sha256"]
    if not re.fullmatch("[a-f0-9]{64}", sha):
        return dict(**row, note="未缓存图片，按原文核对")
    result = root / "ocr" / (sha + ".json")
    if not result.exists():
        return dict(**row, note="无识别结果，请直接查看原件")
    report = json.loads(result.read_text(encoding="utf-8"))
    if report["sha256"] != sha:
        raise ValueError("摘要不一致")
    pages = report["pages"]
    if not pages or [p["page"] for p in pages] != list(range(1, len(pages) + 1)):
        raise ValueError("缺页，请核对原件")
    return dict(
        **row,
        count=len(pages),
        hits=[p["page"] for p in pages if p["hits"]],
        other=[p["page"] for p in pages if p["other"]],
        sparse=[p["page"] for p in pages if p["recognizedBlocks"] < 5],
        note="仅为查页线索，漏识别或表头均可能影响结果",
    )


def locate(values, national=False):
    if not values:
        return 0
    if sys.platform != "darwin":
        print("本地识别选项需要 macOS 及 Swift，可以直接使用 04 表查原件。", file=sys.stderr)
        return 2
    error = 0
    for n in range(0, len(values), 128):
        ran = subprocess.run(
            [
                "swift",
                str(HERE / "locate.swift"),
                *(["--national"] if national else []),
                *values[n : n + 128],
            ],
            cwd=ROOT,
            check=False,
        )
        if ran.returncode:
            error = 2
    return error


def main():
    parser = argparse.ArgumentParser(
        description="仅在本地定位 PDF 和图片中的关键词，默认读取最近一次刷新。"
    )
    parser.add_argument("target", nargs="?", help="刷新目录名或 04 表中的附件 SHA256")
    parser.add_argument("--fresh", action="store_true", help="重新识别已处理的文件")
    parser.add_argument("--national", action="store_true", help="使用全国采集的 var/national 目录")
    args = parser.parse_args()
    root = ROOT / "var" / "national" if args.national else CACHE
    base = root / "runs"
    oneshot = re.fullmatch(r"[a-f0-9]{64}", args.target or "")
    if oneshot:
        refs = [dict(sha256=args.target, url="", notice="", caption="指定附件")]
    else:
        runs = list(base.glob("*/run.json"))
        if not runs:
            parser.error(
                "请先运行 npm run data:national" if args.national else "请先运行 npm run data:refresh"
            )
        path = (
            (base / args.target / "run.json").resolve()
            if args.target
            else max(runs, key=lambda f: f.stat().st_mtime_ns)
        )
        if not path.is_file() or path.resolve().parent.parent != base.resolve():
            parser.error("请提供所选采集目录下的本机报告名")
        report = json.loads(path.read_text(encoding="utf-8"))
        refs = [
            dict(a, notice=n["url"])
            for n in report["notices"]
            for a in n["attachments"]
            if a.get("manual")
            and (
                a["ext"] in {"pdf", "image"}
                or "图片附件" in a["manual"][0]
                or a["manual"][0].startswith("第 ")
            )
        ]
    waiting = {}
    for ref in refs:
        sha = ref.get("sha256", "")
        if re.fullmatch("[a-f0-9]{64}", sha) and (
            args.fresh or not (root / "ocr" / (sha + ".json")).exists()
        ):
            waiting[sha] = None
    status = locate(list(waiting), args.national)
    rows = [index_row(root, ref) for ref in refs]
    print("只给出待查位置。表头可能产生误匹配，空白结果不能排除不合格。")
    if oneshot:
        row = rows[0]
        print(row["note"])
        print(
            "不合格字样",
            row.get("hits", []),
            "异议等字样",
            row.get("other", []),
            "文字较少",
            row.get("sparse", []),
        )
        print(root / "ocr" / (args.target + ".json"))
        return status or (0 if row.get("count") else 2)
    output = path.parent / ("08-扫描定位-" + datetime.now(UTC).strftime("%Y%m%dT%H%M%S%fZ") + ".csv")
    rows.sort(
        key=lambda row: (
            0
            if row.get("other")
            else 1
            if row.get("hits")
            else 2
            if not row.get("count") or row.get("sparse")
            else 3
        )
    )
    table(
        output,
        dict(
            caption="原件",
            count="总页数",
            hits="含不合格字样的页码",
            other="含异议复检或撤销的页码",
            sparse="识别文字较少的页码",
            note="核对说明",
            notice="公告",
            url="原件链接",
            sha256="附件 SHA256",
        ),
        rows,
    )
    count = sum(bool(r.get("count")) for r in rows)
    print(f"原件 {len(rows)} 份，已定位 {count} 份，共 {sum(r.get('count', 0) for r in rows)} 页。")
    if len(rows) > count:
        print("需要缓存正文图片时请在刷新命令中增加 --images。")
    print(output)
    print(render(path.parent, report, rows))
    return status


if __name__ == "__main__":
    sys.exit(main())
