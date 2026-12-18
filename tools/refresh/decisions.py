"""Attach signed-off decisions only to the exact inspected versions of a bulletin and file."""

import json
from pathlib import Path

from reconcile import hash_values

REVIEWS = Path(__file__).with_name("reviews")


def decisions(folder=REVIEWS):
    index = {}
    for path in sorted(folder.glob("*.json")):
        review = json.loads(path.read_text(encoding="utf-8"))
        for row_id, n, sheet, row, number, resolution, admitted in review["decisions"]:
            url, page_digest, file_url, file_digest = review["files"][n]
            if hash_values(url, file_url, sheet, row)[:20] != row_id:
                raise ValueError("复核编号与原表坐标不一致")
            key = (row_id, url, file_url, sheet, row, number)
            current = dict(
                reviewed_on=review["reviewed"],
                reviewed_as="已收录" if admitted else "已暂缓",
                reviewed_note=review["reasons"][resolution],
                reviewed_sample=admitted,
            )
            if key in index and current["reviewed_on"] <= index[key][2]["reviewed_on"]:
                raise ValueError("同一行重复登记或复核日期倒置")
            index[key] = (page_digest, file_digest, current)
    return index


def apply_decisions(rows, notices, catalog, folder=REVIEWS):
    """Preserve full rows. Never use a matching title, merchant or filename as proof."""
    index = decisions(folder)
    pages = {n["url"]: n for n in notices}
    for row in rows:
        key = (row["id"], row["url"], row["attachment"], row["sheet"], row["row"], row["number"])
        if key not in index:
            continue
        page_hash, file_hash, prior = index[key]
        page = pages[row["url"]]
        admitted = prior["reviewed_sample"]
        if (
            page_hash != page["content_sha256"]
            or file_hash != row["file_sha256"]
            or (admitted and admitted not in catalog.ids)
            or set(row["existing"]) - {admitted}
            or len(row["mentions"]) > 1
            or any("更正或撤回" in f for f in page["flags"])
            or any("抽样编号匹配但" in f or "本次存在重复编号" in f for f in row["flags"])
        ):
            row["flags"].append("原文、附件或匹配线索有变化，重新复核")
            row["queue"] = "重新复核"
            continue
        row.update(prior)
        row["queue"] = prior["reviewed_as"]
    return rows
