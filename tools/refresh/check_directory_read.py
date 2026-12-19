"""Check a fixed sample of public directories with the normal HTTPS client."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from http_source import Reader, Unavailable
from pages import discover, channel_page
from public_report import failure_class
from refresh import FEEDS


SAMPLE = ("js-tz", "js-tzsp", "js-nj", "sz-agri")
FEEDS.update(
    {
        "js-tz": {"url": "https://scjgj.taizhou.gov.cn/xwzx/tzgg/"},
        "js-tzsp": {"url": "https://scjgj.taizhou.gov.cn/zfxxgk/fdzdgknr/msgy/spaq/"},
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
                from pages import soup_of, text

                dom = soup_of(page.body)
                anchors = dom.select("a[href]")
                referenced = sum("食品安全监督抽检" in text(el.get_text()) for el in anchors)
                print("directory-links", code, len(anchors), referenced, flush=True)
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


with ThreadPoolExecutor(1) as pool:
    list(pool.map(check, SAMPLE))
