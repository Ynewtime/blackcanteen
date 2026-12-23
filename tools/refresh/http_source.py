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
from urllib.parse import parse_qsl, quote, unquote, urlencode, urljoin, urlsplit, urlunsplit


class Unavailable(ValueError):
    """A failed request is never an empty bulletin."""


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# These public JSON endpoints are used by the two municipal directories themselves.
# Match the complete request, rather than allowing arbitrary search parameters.
CHANNELS = {
    "https://www.heihe.gov.cn/hhs/c102629/zfxxgk.shtml": (
        "6ecf6d93edfd448da45d39001c35b1e3",
        25,
        "true",
    ),
    "https://www.jms.gov.cn/jms/c100186/common_list.shtml": (
        "cf5f6c0f46a24a73a31f5a8943cdddbe",
        15,
        "false",
    ),
    "https://www.harbin.gov.cn/haerbin/c108125/bmzfxxgk_fdzt.shtml": (
        "76c659dfe07e4b45a56c4118c454f63b",
        15,
        "false",
    ),
    "https://www.harbin.gov.cn/haerbin/c108156/bmzfxxgk_fdzt.shtml": (
        "e51cb66fe63b4b1c83910da6b117257b",
        15,
        "false",
    ),
}


def channel_url(directory: str, page: int) -> str:
    if directory not in CHANNELS or page not in range(1, 9):
        raise Unavailable("栏目或页码未登记")
    channel, size, aggregate = CHANNELS[directory]
    return (
        f"https://{urlsplit(directory).hostname}/common/search/{channel}"
        f"?_isAgg={aggregate}&_isJson=true&_pageSize={size}&_template=index"
        f"&_rangeTimeGte=&_channelName=&page={page}"
    )


PUBLIC_LISTS = {channel_url(directory, page) for directory in CHANNELS for page in range(1, 9)}


def qinghai_list(page: int) -> str:
    return (
        "https://scjgj.qinghai.gov.cn/Article/ArticlePageSJJ?ParentSectionName="
        + quote("食品抽检信息")
        + f"&section_id=666C81E4-9E71-4405-98D1-A89BE67C661C&page={page}&pagesize=15"
    )


PUBLIC_LISTS.update(qinghai_list(n) for n in range(1, 9))
WENZHOU = "https://data.wenzhou.gov.cn/jdop_front/detail/data.do?iid=12944"
PUBLIC_LISTS.add(WENZHOU)


def zhengzhou_sheet(article, raw):
    """Bound to the exact public bulletin, endpoint, filename and opaque parameter format."""
    if not re.fullmatch(r"https://amr\.zhengzhou\.gov\.cn/tzgg/\d+\.jhtml", article):
        return False
    if not re.fullmatch(
        r"https://amr\.zhengzhou\.gov\.cn/attachment/[A-Za-z0-9%()._-]{1,300}\.wps\?"
        r"[a-zA-Z0-9+/_-]{94}==",
        raw,
    ):
        return False
    return bool(
        re.fullmatch(
            r"/attachment/食品安全监督抽检不合格产品信息[（(]第[0-9]{1,3}期[）)]\.wps",
            unquote(urlsplit(raw).path),
        )
    )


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
    if re.fullmatch(r"https://www\.weixian\.gov\.cn/xxgk/list/list\.jsp\?classId=269&pn=[2-8]", url):
        return url
    if url in PUBLIC_LISTS:
        return url
    if (
        host == "scjgj.qinghai.gov.cn"
        and parts.path == "/Article/FormDetailsSJJ"
        and re.fullmatch(r"Article_ID=[\da-fA-F]{8}-(?:[\da-fA-F]{4}-){3}[\da-fA-F]{12}", parts.query)
    ):
        return urlunsplit(("https", host, parts.path, parts.query, ""))
    if (
        host == "scjg.linyi.gov.cn"
        and parts.path == "/system/_content/download.jsp"
        and re.fullmatch(
            r"urltype=news\.DownloadAttachUrl&owner=\d{6,16}&wbfileid=[A-Fa-f0-9]{16,64}",
            parts.query,
        )
    ):
        return urlunsplit(("https", host, parts.path, parts.query, ""))
    params = []
    for k, v in parse_qsl(parts.query, keep_blank_values=True, max_num_fields=30):
        if k.lower() in {"sessionid", "sid", "from", "xxgkhide", "spm"} or k.lower().startswith("utm_"):
            continue
        if host == "scjg.hebei.gov.cn" and parts.path == "/node/1042" and k == "attr" and v == "270":
            params.append((k, v))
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


# Only these registered, public directories intermittently fail system DNS on
# hosted runners. Never send article URLs or arbitrary attachment hosts to a resolver.
SECONDARY_DNS = frozenset({"www.dg.gov.cn", "ssl.dg.gov.cn"})


def resolve_directory(host):
    if host not in SECONDARY_DNS:
        raise Unavailable("域名解析失败")
    try:
        raw = subprocess.run(
            [
                "curl",
                "--disable",
                "--proto",
                "=https",
                "--fail",
                "--silent",
                "--max-time",
                "8",
                "--max-filesize",
                "65536",
                "--url",
                f"https://dns.alidns.com/resolve?name={host}&type=A",
            ],
            capture_output=True,
            timeout=10,
            check=True,
        ).stdout
        answer = json.loads(raw)
        question = answer["Question"]
        if (
            answer["Status"] != 0
            or answer.get("TC")
            or question["name"].rstrip(".") != host
            or question["type"] != 1
            or not 1 <= len(answer["Answer"]) <= 16
        ):
            raise ValueError
        result = []
        for record in answer["Answer"]:
            if record["type"] != 1 or record["name"].rstrip(".") != host:
                raise ValueError
            ip = ipaddress.IPv4Address(record["data"])
            if not ip.is_global or ip.is_multicast:
                raise ValueError
            result.append(str(ip))
        return ",".join(dict.fromkeys(result))
    except (
        AttributeError,
        KeyError,
        TypeError,
        ValueError,
        OSError,
        subprocess.SubprocessError,
        RecursionError,
    ):
        raise Unavailable("域名解析失败") from None


def timeout_stage(timing):
    """Report the last completed HTTPS phase, never stderr, headers or addresses."""
    try:
        tcp, tls, first = [float(x) for x in timing.split()]
    except ValueError:
        return ""
    if not tcp:
        return "TCP 连接超时"
    if not tls:
        return "TLS 握手超时"
    return "等待响应超时" if not first else "传输超时"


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

    def __init__(
        self, root: Path, offline=False, fresh=False, feeds=None, *, retry=False, secondary_dns=False
    ):
        self.retry = retry
        self.root, self.offline, self.fresh = root, offline, fresh
        self.last = {}
        self.memo = {}
        self.secondary_dns = secondary_dns
        self.resolved = {}
        self.hosts = {urlsplit(f["url"]).hostname for f in (feeds or {}).values()}
        root.mkdir(parents=True, exist_ok=True)

    def resolve(self, host, *, connect_timeout=False):
        if host in self.resolved:
            return self.resolved[host]
        fallback = self.secondary_dns and host in self.hosts and host in SECONDARY_DNS
        try:
            system = addresses(host, host in self.hosts)
        except Unavailable as exc:
            if not fallback or str(exc) != "域名解析失败":
                raise
            system = ""
        if system and not (connect_timeout and fallback):
            return system
        # This is still the same HTTPS request. An unsuccessful second
        # resolver must not suppress an available, valid system answer.
        try:
            self.resolved[host] = resolve_directory(host)
        except Unavailable:
            if not system:
                raise
            self.resolved[host] = system
        return self.resolved[host]

    def read(self, url: str, *, sheet=False, hops=0, wps=None, referer=None) -> Document:
        url = official(url)
        if wps and (not sheet or hops or not zhengzhou_sheet(url, wps)):
            raise Unavailable("不是本站公开抽检表")
        # The publisher signs the download link. Only the stable article URL
        # and document digest belong in reports, request arguments or cache metadata.
        cache_key = url + ("#wps" if wps else "")
        if hops > 4:
            raise Unavailable("重定向过多")
        if cache_key in self.memo:
            return self.memo[cache_key]
        key = digest(cache_key.encode())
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
        resolved = self.resolve(host)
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
                "30" if self.retry else "22",
                "--connect-timeout",
                "14" if self.retry else "7",
                "--silent",
                "--show-error",
                "--compressed",
                "--output",
                str(out),
                "--write-out",
                "%{http_code}\n%{redirect_url}\n%header{etag}\n%header{last-modified}"
                "\n%{time_connect} %{time_appconnect} %{time_starttransfer}",
            ]
            if referer and urlsplit(referer).hostname == host and re.fullmatch(r"https://[\x21-\x7e]{1,2000}", referer):
                args += ["--referer", referer]
            if not self.fresh:
                for name in ("ETag", "Last-Modified"):
                    value = saved.get(name, "")
                    if value and re.fullmatch(r"[\x20-\x7e]{1,200}", value):
                        args += [
                            "--header",
                            ("If-None-Match" if name == "ETag" else "If-Modified-Since") + ": " + value,
                        ]
            connect_timeout = False
            for attempt in range(1 if self.retry else 2):
                time.sleep(max(0, self.last.get(host, 0) + (1.2 if attempt else 0.6) - time.monotonic()))
                self.last[host] = time.monotonic()
                if attempt:
                    address = self.resolve(host, connect_timeout=connect_timeout)
                    args[args.index("--resolve") + 1] = f"{host}:443:{address}"
                    if self.memo:
                        # A working publisher may still have a slow second page or large attachment.
                        args[args.index("--max-time") + 1] = "30"
                        args[args.index("--connect-timeout") + 1] = "14"
                run = subprocess.run(
                    [*args, *(["--config", "-"] if wps else ["--url", url])],
                    input=(f'url = "{wps}"\n'.encode() if wps else None),
                    capture_output=True,
                    timeout=36 if self.retry or attempt else 28,
                    check=False,
                )
                parts = run.stdout.decode("utf-8", "replace").replace("\r\n", "\n").split("\n")
                code, redirect, etag, modified = (parts + [""] * 4)[:4]
                connect_timeout = (
                    run.returncode == 28
                    and code == "000"
                    and len(parts) == 5
                    and timeout_stage(parts[4]) == "TCP 连接超时"
                )
                if run.returncode in {60, 63} or (
                    not run.returncode and code not in {"500", "502", "503", "504"}
                ):
                    break
            if run.returncode == 63:
                raise Unavailable("文件超过大小限制")
            if run.returncode == 28 and len(parts) == 5:
                if stage := timeout_stage(parts[4]):
                    raise Unavailable(f"下载失败（curl 28，{stage}）")
            if run.returncode:
                raise Unavailable(f"下载失败（curl {run.returncode}）")
            if code in {"301", "302", "303", "307", "308"} and redirect:
                if wps:
                    raise Unavailable("WPS 下载重定向，需人工核对")
                doc = self.read(urljoin(url, redirect), sheet=sheet, hops=hops + 1)
                self._store(meta, {"url": doc.url, "digest": doc.sha256, "redirect": doc.url})
                self.memo[cache_key] = doc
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
            self.memo[cache_key] = doc
            return doc

    @staticmethod
    def _store(file, data):
        with TemporaryDirectory(dir=file.parent) as tmp:
            item = Path(tmp) / "entry"
            item.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
            item.replace(file)
