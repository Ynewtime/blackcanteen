"""Check a fixed sample of public directories with the normal HTTPS client."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from http_source import Reader, Unavailable
from pages import discover, channel_page
from public_report import failure_class
from refresh import FEEDS


SAMPLE = (
    "js-tz",
    "gd-hz2",
    "xz",
    "nm-yj",
    "nm-hjq",
    "hb-gs",
    "sn-xx",
    "hn-hh",
    "hn-hc",
    "hn-ht",
    "sd",
    "gd-qc",
    "nm-dlt",
    "hn-yyl",
    "js-nj",
    "sz-agri",
)
FEEDS.update(
    {
        "js-tz": {"url": "https://scjgj.taizhou.gov.cn/xwzx/tzgg/"},
        "gd-hz2": {"url": "https://www.huazhou.gov.cn/zdlyxxgk/spypaq/gzjh/"},
        "xz": {"url": "https://amr.xizang.gov.cn/content/spaqjdcjxxgs/"},
        "nm-yj": {"url": "https://yjhl.gov.cn/zwgk_142802/zfxxgk_142819/fdzdgknr/zdxxgk_142930/spaq/"},
        "nm-hjq": {"url": "https://hjq.gov.cn/zwgk2023/xxgk/zwgkqd/zdlygk/spypjg_156793/ssqk_156795/"},
        "hb-gs": {
            "url": "https://www.guangshui.gov.cn/jcxxgkpt/bmxxgk/sscjgj_16307/fdzdgknr_15747/gysyjs_21403/spjg_21623/"
        },
        "sn-xx": {"url": "https://www.xixianxinqu.gov.cn/zwgk/fdzdgknr/spypjg/"},
        "hn-hh": {"url": "https://www.huaihua.gov.cn/amr/c115072/zfxxgk.shtml"},
        "hn-hc": {"url": "https://www.hechengqu.gov.cn/hechengqu/c116145/zfxxgk.shtml"},
        "hn-ht": {"url": "https://www.huitong.gov.cn/huitong/c131865/xxgk_list.shtml"},
        "sd": {"url": "https://amr.shandong.gov.cn/col/col392020/index.html"},
        "gd-qc": {"url": "https://www.qingcheng.gov.cn/qcqzdlyxxgk/spyp/zlxx/"},
        "nm-dlt": {"url": "https://dlt.gov.cn/dltqrmzf2023/xwzx_151490/bmdt_151494/"},
    }
)


def check(code):
    url = FEEDS[code]["url"]
    host = urlsplit(url).hostname
    with TemporaryDirectory() as temp:
        reader = Reader(Path(temp), feeds=FEEDS, secondary_dns=True, retry=True)
        status, errors = "", ""
        try:
            if code == "hl-jms":
                rows, _ = channel_page(reader, url, 1)
            else:
                page = reader.read(url)
                status = "HTTP-200"
                rows, _ = discover(page)
            status = f"parsed-{len(rows)}-" + max([x["listed"] for x in rows] or ["empty"])
        except Unavailable as e:
            errors = failure_class({"stage": "目录", "message": str(e)})
            if "28" in str(e):
                errors = str(e)
        except Exception as e:
            errors = type(e).__name__
        print(
            "catalog:",
            code,
            (status or "failed"),
            errors.replace(" ", "-") or "ok",
            "secondary" if host in reader.resolved else "system",
            flush=True,
        )


with ThreadPoolExecutor(4) as pool:
    list(pool.map(check, SAMPLE))
