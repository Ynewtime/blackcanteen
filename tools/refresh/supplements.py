"""Secondary official open-data catalogues. Their update date never dates a sample."""

import re
import subprocess

from http_source import WENZHOU, Reader, Unavailable, digest
from pages import parse_date, soup_of, text


def wen_metadata(document):
    """Recognise this particular Wenzhou resource, not an adjacent pass-only dataset."""
    if document.url != WENZHOU:
        raise Unavailable("目录重定向，需复核")
    dom = soup_of(document.body)
    values = {}
    columns = set()
    for tr in dom.select("tr"):
        cells = [text(t.get_text()) for t in tr.find_all(["td", "th"], recursive=False)]
        if len(cells) > 4:
            columns.add(cells[0])
        for key, value in zip(cells[::2], cells[1::2]):
            if key.endswith(("：", ":")):
                values[key[:-1]] = value
    day = parse_date(values.get("更新日期"))
    volume = values.get("数据量", "")
    body = text(dom.get_text())
    if not (
        "食品监督抽查不合格信息" in body
        and values.get("资源代码") == "S330301TAB0220230109000018"
        and values.get("数源单位") == "温州市市场监管局"
        and values.get("数据分级") == "完全开放"
        and day
        and re.fullmatch(r"[0-9]{1,9}", volume)
        and {"抽样单号", "被抽样单位地址", "标称生产名称", "检验项名称"} <= columns
        and "被抽样单位名称" not in columns
    ):
        raise Unavailable("资源或字段变化，需复核")
    # Views, downloads and current website text are deliberately excluded.
    return {"updated": day, "total": int(volume)}


def check_supplements(root, offline, feeds):
    if "zj" not in feeds:
        return {}
    reader = Reader(root / "cache", offline, feeds={"wz": {"url": WENZHOU}})
    try:
        return {"wz": wen_metadata(reader.read(WENZHOU))}
    except (ValueError, OSError, subprocess.SubprocessError):
        return {"wz": None}


def public_supplements(report, fingerprints, previous):
    """Only publish the registered site, validated catalogue date and aggregate volume."""
    entries = report.get("supplements", {})
    if "wz" not in entries:
        return []
    row = {"name": "浙江温州", "url": WENZHOU, "status": "未读到或字段变化，需复查"}
    data = entries["wz"] or {}
    date = parse_date(data.get("updated"))
    count = data.get("total")
    if (
        date and date <= report["scanned_at"][:10] and type(count) is int and 0 <= count < 10**9
    ):
        key, value = digest(WENZHOU.encode()), digest(f"{date}|{count}".encode())
        fingerprints[key] = value
        prior = (previous or {}).get(key)
        status = "首次读取" if not prior else "日期或总量变化" if prior != value else "日期和总量相同"
        row.update(updated=date, total=count, status=status)
    return [row]
