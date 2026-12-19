"""Compare reachability of a fixed subset of regulatory news indexes, one page per publisher."""

import concurrent.futures
import json
import os
import platform
import random
import subprocess
from pathlib import Path
from urllib.parse import urlsplit

from http_source import official, addresses, channel_url, Unavailable

codes = "js-tz gd-hz2 nm-yj nm-hjq hb-gs sn-xx gd-qc sd nm-dlt hn-yyl sz-agri sd-xha js-nj".split()
feeds = json.loads(Path(__file__).with_name("feeds.json").read_text(encoding="utf-8"))
feeds.update(
    {
        "js-tz": {"url": "https://scjgj.taizhou.gov.cn/xwzx/tzgg/"},
        "gd-hz2": {"url": "https://www.huazhou.gov.cn/zdlyxxgk/spypaq/gzjh/"},
        "nm-yj": {"url": "https://yjhl.gov.cn/zwgk_142802/zfxxgk_142819/fdzdgknr/zdxxgk_142930/spaq/"},
        "nm-hjq": {"url": "https://hjq.gov.cn/zwgk2023/xxgk/zwgkqd/zdlygk/spypjg_156793/ssqk_156795/"},
        "hb-gs": {
            "url": "https://www.guangshui.gov.cn/jcxxgkpt/bmxxgk/sscjgj_16307/fdzdgknr_15747/gysyjs_21403/spjg_21623/"
        },
        "sn-xx": {"url": "https://www.xixianxinqu.gov.cn/zwgk/fdzdgknr/spypjg/"},
        "gd-qc": {"url": "https://www.qingcheng.gov.cn/qcqzdlyxxgk/spyp/zlxx/"},
        "sd": {"url": "https://amr.shandong.gov.cn/col/col392020/index.html"},
        "nm-dlt": {"url": "https://dlt.gov.cn/dltqrmzf2023/xwzx_151490/bmdt_151494/"},
    }
)
assert len(set(urlsplit(feeds[c]["url"]).hostname for c in codes)) == len(codes)


def check(code):
    row = feeds[code]
    url = official(channel_url(row["url"], 1) if row.get("format") == "channel" else row["url"])
    host = urlsplit(url).hostname
    try:
        pin = addresses(host)
        fmt = "%{response_code} %{time_connect} %{time_appconnect} %{time_starttransfer} %{time_total} %{size_download}"
        cmd = [
            "curl.exe" if os.name == "nt" else "curl",
            "--disable",
            "--globoff",
            "--proto",
            "=https",
            "--resolve",
            f"{host}:443:{pin}",
            "--compressed",
            "--silent",
            "--max-time",
            "32",
            "--connect-timeout",
            "19",
            "--max-filesize",
            "4194304",
            "-o",
            os.devnull,
            "-w",
            fmt,
            url,
        ]
        result = subprocess.run(cmd, capture_output=True, timeout=38)
        return [code, result.returncode, *result.stdout.decode("ascii", "replace").split()]
    except Unavailable:
        return [code, "resolve"]
    except (subprocess.SubprocessError, OSError) as exc:
        return [code, type(exc).__name__]


if __name__ == "__main__":
    print("system client", subprocess.check_output(["curl.exe", "--version"]).decode().splitlines()[0])
    random.Random(platform.platform()).shuffle(codes)
    print("catalog: code curl_status http tcp tls first_byte total bytes", flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        for result in pool.map(check, codes):
            print("catalog:", " ".join(map(str, result)), flush=True)
