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

codes = "sd-qd sd-xha fj-lc gx-gl gx-nn cq cq-ck cq-wz qh jx nm-qs sd-zb sc-nc sx gz gd-dj sh sz".split()
feeds = json.loads(Path(__file__).with_name("feeds.json").read_text(encoding="utf-8"))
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
    random.Random(platform.platform()).shuffle(codes)
    print("catalog: code curl_status http tcp tls first_byte total bytes", flush=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        for result in pool.map(check, codes):
            print("catalog:", " ".join(map(str, result)), flush=True)
