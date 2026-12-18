"""Small, bounded HTTPS reader for public government bulletins. No login or cookies."""

import hashlib
import ipaddress
import json
import re
import socket
import subprocess
import time
from dataclasses import dataclass
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import parse_qsl, quote, urlencode, urljoin, urlsplit, urlunsplit


class Unavailable(ValueError):
    """A failed request is never an empty bulletin."""


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def official(url: str) -> str:
    """Validate before following links, redirects or saving external citations."""
    if len(url) > 4096 or re.search(r"[\x00-\x1f\\]", url):
        raise Unavailable("网址格式异常")
    parts = urlsplit(url.strip())
    host = parts.hostname or ""
    if (
        parts.scheme != "https"
        or parts.username is not None
        or parts.password is not None
        or parts.port not in (None, 443)
        or not re.fullmatch(r"(?:[a-z0-9-]+\.)+gov\.cn", host)
    ):
        raise Unavailable("仅接受无凭据的 HTTPS 政府网站")
    params = []
    for k, v in parse_qsl(parts.query, keep_blank_values=True, max_num_fields=30):
        if k.lower() in {"sessionid", "sid", "from", "xxgkhide", "spm"} or k.lower().startswith("utm_"):
            continue
        if k.lower() not in {
            "id",
            "classid",
            "filename",
            "fileurl",
            "fileid",
            "articleid",
            "colid",
            "infoid",
        }:
            raise Unavailable("链接参数需人工确认")
        if re.search(r"[?&#@\x00-\x1f]", v):
            raise Unavailable("附件参数需人工确认")
        params.append((k, v))
    path = quote(parts.path or "/", safe="/%+.-_~!$'()*,:")
    return urlunsplit(("https", host, path, urlencode(params, quote_via=quote, safe="/:"), ""))


def addresses(host: str, configured=False):
    try:
        values = list(
            dict.fromkeys(e[4][0] for e in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM))
        )
    except OSError as exc:
        raise Unavailable("域名解析失败") from exc
    # Pin only public unicast answers. Ignore a non-routable companion address.
    public = [
        v
        for v in values
        if ipaddress.ip_address(v).is_global and not ipaddress.ip_address(v).is_multicast
    ]
    # Some desktop resolvers return an RFC 2544 / RFC 5180 proxy address.
    # Only a hostname explicitly listed in the repo may use that OS route.
    # Never extend this exception to user input or arbitrary attachment hosts.
    proxy = [
        v
        for v in values
        if ipaddress.ip_address(v) in ipaddress.ip_network("198.18.0.0/15")
        or ipaddress.ip_address(v) in ipaddress.ip_network("2001:2::/48")
    ]
    values = public + (proxy if configured else [])
    if not values:
        raise Unavailable("地址不属于公网")
    return ",".join("[" + ip + "]" if ":" in ip else ip for ip in values)


@dataclass(frozen=True)
class Document:
    url: str
    body: bytes
    mode: str

    @property
    def sha256(self):
        return digest(self.body)


class Reader:
    """Conditional requests, single-host pacing, explicit offline replay, immutable bodies."""

    def __init__(self, root: Path, offline=False, fresh=False, feeds=None):
        self.root, self.offline, self.fresh = root, offline, fresh
        self.last = {}
        self.memo = {}
        self.hosts = {urlsplit(f["url"]).hostname for f in (feeds or {}).values()}
        root.mkdir(parents=True, exist_ok=True)

    def read(self, url: str, *, sheet=False, hops=0) -> Document:
        url = official(url)
        if hops > 4:
            raise Unavailable("重定向过多")
        if url in self.memo:
            return self.memo[url]
        key = digest(url.encode())
        meta = self.root / (key + ".json")
        saved = json.loads(meta.read_text(encoding="utf-8")) if meta.exists() else {}
        prior = saved.get("digest", "")
        cached = self.root / prior if re.fullmatch("[a-f0-9]{64}", prior) else None
        if not cached or not cached.is_file():
            cached = None
            saved = {}
        if self.offline:
            if saved.get("redirect"):
                return self.read(saved["redirect"], sheet=sheet, hops=hops + 1)
            if not cached:
                raise Unavailable("无本地快照")
            body = cached.read_bytes()
            if digest(body) != prior:
                raise Unavailable("本地快照校验失败")
            return Document(official(saved["url"]), body, "离线")
        host = urlsplit(url).hostname
        resolved = addresses(host, host in self.hosts)
        limit = (40 if urlsplit(url).path.lower().endswith(".pdf") else 18 if sheet else 4) * 1024**2
        with TemporaryDirectory(dir=self.root) as tmp:
            out = Path(tmp) / "response"
            args = [
                "curl",
                "--disable",
                "--globoff",
                "--proto",
                "=https",
                "--resolve",
                f"{host}:443:{resolved}",
                "--max-filesize",
                str(limit),
                "--max-time",
                "22",
                "--connect-timeout",
                "7",
                "--silent",
                "--show-error",
                "--compressed",
                "--output",
                str(out),
                "--write-out",
                "%{http_code}\n%{redirect_url}\n%header{etag}\n%header{last-modified}",
            ]
            if not self.fresh:
                for name in ("ETag", "Last-Modified"):
                    value = saved.get(name, "")
                    if value and re.fullmatch(r"[\x20-\x7e]{1,200}", value):
                        args += [
                            "--header",
                            ("If-None-Match" if name == "ETag" else "If-Modified-Since") + ": " + value,
                        ]
            for attempt in range(2):
                time.sleep(max(0, self.last.get(host, 0) + (1.2 if attempt else 0.6) - time.monotonic()))
                self.last[host] = time.monotonic()
                if attempt:
                    args[args.index("--resolve") + 1] = f"{host}:443:" + addresses(
                        host, host in self.hosts
                    )
                run = subprocess.run([*args, "--url", url], capture_output=True, timeout=28, check=False)
                parts = run.stdout.decode("utf-8", "replace").split("\n")
                code, redirect, etag, modified = (parts + [""] * 4)[:4]
                if run.returncode == 63 or (
                    not run.returncode and code not in {"500", "502", "503", "504"}
                ):
                    break
            if run.returncode == 63:
                raise Unavailable("文件超过大小限制")
            if run.returncode:
                raise Unavailable(f"下载失败（curl {run.returncode}）")
            if code in {"301", "302", "303", "307", "308"} and redirect:
                doc = self.read(urljoin(url, redirect), sheet=sheet, hops=hops + 1)
                self._store(meta, {"url": doc.url, "digest": doc.sha256, "redirect": doc.url})
                self.memo[url] = doc
                return doc
            if code == "304" and cached:
                raw = cached.read_bytes()
                if digest(raw) != prior:
                    raise Unavailable("本地快照校验失败")
                doc = Document(url, raw, "304")
            elif code == "200" and out.exists() and 100 < out.stat().st_size <= limit:
                raw = out.read_bytes()
                sha = digest(raw)
                doc = Document(url, raw, "首次" if not prior else "相同" if prior == sha else "变化")
                out.replace(self.root / sha)
                self._store(meta, {"url": url, "digest": sha, "ETag": etag, "Last-Modified": modified})
            else:
                raise Unavailable(f"响应异常（HTTP {code}）")
            self.memo[url] = doc
            return doc

    @staticmethod
    def _store(file, data):
        with TemporaryDirectory(dir=file.parent) as tmp:
            item = Path(tmp) / "entry"
            item.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            item.replace(file)
