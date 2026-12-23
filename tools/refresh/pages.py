"""Discover dated bulletins. Refuse to infer a publication date from a food date."""

import json
import re
from datetime import date
from urllib.parse import unquote, urljoin, urlsplit

from bs4 import BeautifulSoup

from http_source import CHANNELS, Unavailable, channel_url, digest, official, zhengzhou_sheet


def text(value):
    return re.sub(r"[\s\u200b\ufeff]+", "", str(value or ""))


def parse_date(value):
    match = re.fullmatch(r"(20\d\d)[.年/-]?(\d{1,2})[.月/-]?(\d{1,2})日?", text(value))
    if not match:
        return ""
    try:
        return date(*map(int, match.groups())).isoformat()
    except ValueError:
        return ""


DAY = r"(?<!\d)20\d\d[年./-]\d{1,2}[月./-]\d{1,2}日?(?!\d)"
TITLE = re.compile(r"不合格|抽检|监督抽样|抽样检验|你点我检|食品.{0,12}风险控制|核查处置")
IGNORE = re.compile(
    r"化妆品|药品|药械|工业产品|检验机构招标|意见征集|抽检计划|监督抽查实施细则|招标公告|招聘|处罚裁量|保健食品广告|邀您参与|征集公告|问卷调查|线上投票|陪同抽检|活动预告|水质监测|工程质量|建筑材料|建设工程|活动在.+举办|（合格产品）结果信息查询"
)
DISPOSAL = re.compile(r"核查处置|处置情况|行政处罚|风险控制|案件查处|处罚决定")
CORRECT = re.compile(r"更正|修正|撤销|勘误|补充说明|撤回|复检合格|澄清|声明|复检.{0,5}推翻")
EXTENSION = re.compile(r"\.(xls[xm]?|pdf|csv|docx?|rar|zip|ofd|et)(?:$|[?&#])", re.IGNORECASE)


def soup_of(body):
    try:
        html = body.decode("utf-8-sig")
    except UnicodeDecodeError:
        html = body.decode("gb18030", errors="replace")
    if html.count("\ufffd") > 10 or not re.search(
        r"<(?:html|head|body|title|a\b|table|div)", html, re.IGNORECASE
    ):
        raise Unavailable("不是可读的公告网页")
    return BeautifulSoup(html, "html.parser")


def link_date(a, url):
    context = (
        a.find_parent(["li", "tr", "article", "dd"]) or a.find_parent(class_="b-content") or a.parent
    )
    if urlsplit(url).hostname == "www.kaiping.gov.cn" and a.find_parent(class_="text_intercept"):
        context = a.find_parent(class_="text_intercept").parent
    host = urlsplit(url).hostname
    if host in {"www.dg.gov.cn", "www.cnts.gov.cn", "www.xilinhaote.gov.cn", "www.shantou.gov.cn"}:
        box = a.find_parent(class_=["list_div", "trBox", "sjtp"])
        if box and len(box.select("a[href]")) == 1:
            context = box
        elif host == "www.dg.gov.cn" and box and a.find_parent(class_="tt"):
            # Dongguan has an accessibility link, a thumbnail and a column link
            # alongside a single notice. Use only that notice's time element.
            if len(box.select(".tt a[href]")) == 1 and len(times := box.select("span.time")) == 1:
                if day := parse_date(times[0].get_text()):
                    return day, "目录日期"
    # Hebei publishes both a drafting date and a publication date. Read by heading.
    if context.name == "tr" and (table := context.find_parent("table")):
        header = table.find("tr")
        names = [text(cell.get_text()) for cell in header.find_all(["th", "td"])]
        cells = context.find_all(["th", "td"])
        if "发布日期" in names and len(cells) == len(names):
            if day := parse_date(cells[names.index("发布日期")].get_text()):
                return day, "目录日期"
    # Zhengzhou groups multiple anchors in a single list item. Never let a date
    # from a sibling bleed over into the current notice.
    if len(context.select("a[href]")) > 1:
        context = a
    # A reporting period such as “2024年1-6月” in a title is not a publication date.
    if urlsplit(url).hostname == "www.lw.gov.cn" and len(times := context.select("span.time")) == 1:
        if day := parse_date(times[0].get_text()):
            return day, "目录日期"
    local = re.sub(r"(?<=\d)([年./月-])\s+(?=\d)", r"\1", " ".join(context.stripped_strings))
    days = {parse_date(x) for x in re.findall(DAY, local)}
    if len(days) == 1 and next(iter(days)):
        return next(iter(days)), "目录日期"
    part = re.search(r"/t?(20\d{6})(?=[_./])", urlsplit(url).path)
    if part:
        return parse_date(part.group(1)), "路径线索"
    return "", "日期待核"


def government_link(base, href):
    target = urljoin(base, href)
    parsed = urlsplit(target)
    if parsed.scheme == "http" and parsed.netloc == urlsplit(base).netloc:
        target = parsed._replace(scheme="https").geturl()
    return official(target)


def channel_page(reader, directory, page_number):
    """Validate the municipal channel, the pagination and the article paths."""
    channel_id, size, _ = CHANNELS[directory]
    if page_number == 1:
        dom = soup_of(reader.read(directory).body)
        meta = dom.select_one("meta#channelId")
        if not (meta and meta.get("content") == channel_id) and not re.search(
            r"""\bchannelId\s*=\s*['"]""" + channel_id + r"""['"]""", str(dom)
        ):
            raise Unavailable("栏目编号已变化")
    doc = reader.read(channel_url(directory, page_number))
    try:
        data = json.loads(doc.body)["data"]
        rows = data["results"]
        if data["page"] != page_number or data["channelId"] != channel_id or not isinstance(rows, list):
            raise ValueError
        if not rows or len(rows) > size:
            raise ValueError
        results = []
        for row in rows:
            if row["channelId"] != channel_id:
                raise ValueError
            title = text(row["title"])
            if not TITLE.search(title) or IGNORE.search(title):
                continue
            link = government_link(directory, row["url"])
            day = parse_date(row["publishedTimeStr"][:10])
            if not link.startswith(directory.rsplit("/", 1)[0] + "/") or not day:
                raise ValueError
            if not re.fullmatch(r"/[a-z]+/c\d+/\d{6}/[a-zA-Z0-9_-]+\.shtml", urlsplit(link).path):
                raise ValueError
            results.append(dict(url=link, title=title[:200], listed=day, date_basis="目录日期"))
        return results, []
    except (KeyError, IndexError, TypeError, ValueError, RecursionError) as exc:
        raise Unavailable("公开栏目返回的清单格式未识别") from exc


def embedded_list(dom, content):
    # Jiangxi publishes a literal JSON array inside a script. No code evaluation.
    match = re.search(r"\barticleList\s*:\s*(?=\[)", content)
    if not match:
        return
    try:
        entries, _ = json.JSONDecoder().raw_decode(content[match.end() :])
        if not isinstance(entries, list) or len(entries) > 500:
            raise ValueError
        for item in entries:
            href = json.loads(item["urls"])["pc"]
            if not re.fullmatch(r"/amr/spcjxx/content/content_\d+\.html", href):
                raise ValueError
            li = dom.new_tag("li")
            link = dom.new_tag("a", href=href)
            link.string = item["title"]
            li.append(link)
            li.append(item["pubDate"][:10])
            dom.append(li)
    except (KeyError, IndexError, TypeError, ValueError, RecursionError) as exc:
        raise Unavailable("内嵌公告清单格式未识别") from exc


DONGJIANG = re.compile(r"https://www\.dongjiang\.gov\.cn/channels/25(?:_[2-8])?\.html")
SICHUAN = re.compile(r"https://scjgj\.sc\.gov\.cn/scsjgj/c104536/list(?:_[2-8])?\.shtml")
WEIXIAN = re.compile(
    r"https://www\.weixian\.gov\.cn/(?:channel/list/269\.html|xxgk/list/list\.jsp\?classId=269&pn=[2-8])"
)
FOOD = re.compile(r"食品|食用农产品|餐饮|粮食|食用油|肉制品|乳制品|保健食品")
QIANJIANG = r"sscjgj/zfxxgk/fdzdgknr/gysyjs_34501/spypaq/jdjc/"
XILIN = "https://www.xilinhaote.gov.cn/xilinhaote/zwgk/zfxxgkzl/fdzdgknr/tzgg/"
SHENZHEN_QUALITY = "https://amr.sz.gov.cn/xxgk/qt/ztlm/zdlygk/sygk/spzl_zd/"
MIXED_SITES = {
    "www.dg.gov.cn",
    "www.cnts.gov.cn",
    "www.xilinhaote.gov.cn",
    "kbs.gov.cn",
    "wsq.gov.cn",
    "www.suzhou.gov.cn",
    "www.fjlylc.gov.cn",
}


def article_path(directory, url):
    """Only allow exceptions to a same-column article path on known publishers."""
    parsed = urlsplit(url)
    if (
        url == directory
        or parsed.hostname != urlsplit(directory).hostname
        or ".." in parsed.path.split("/")
    ):
        return False
    if WEIXIAN.fullmatch(directory):
        return bool(re.fullmatch(r"/single/269/\d+\.html", parsed.path)) and not parsed.query
    if directory == XILIN:
        return bool(re.fullmatch(r"20\d{17}/index\.html", url.removeprefix(XILIN))) and url.startswith(
            XILIN
        )
    if DONGJIANG.fullmatch(directory):
        return bool(re.fullmatch(r"/contents/25/\d+\.html", parsed.path)) and not parsed.query
    if SICHUAN.fullmatch(directory):
        return bool(
            re.fullmatch(r"/scsjgj/c104536/20\d\d/\d{1,2}/\d{1,2}/[a-f0-9]{32}\.shtml", parsed.path)
        )
    # Qianjiang redirects the directory to a short path but links to the full
    # disclosure tree. Do not accept a different department or neighbouring column.
    if re.fullmatch(r"https://www\.hbqj\.gov\.cn/" + QIANJIANG + r"(?:index_[1-7]\.html)?", directory):
        return not parsed.query and bool(
            re.fullmatch(
                r"/xxgk/xxgkml/szfbmxxgkml/" + QIANJIANG + r"20\d{4}/t20\d{6}_\d+\.html", parsed.path
            )
        )
    if directory == "https://www.huangzhong.gov.cn/html/public/spypaq.html":
        return bool(re.fullmatch(r"/html/spypaq/\d+\.html", parsed.path))
    if directory == "https://www.qj.gov.cn/html/fdzdgknr/zdlyxxgk/spcj/":
        return bool(re.fullmatch(r"/html/20\d{2}/spcj_\d{4}/\d+\.html", parsed.path))
    if directory.startswith("https://scjgj.qinghai.gov.cn/Article/ArticlePageSJJ?"):
        return parsed.path == "/Article/FormDetailsSJJ" and parsed.query.startswith("Article_ID=")
    if directory == "https://scjg.hebei.gov.cn/node/1042?attr=270":
        return bool(re.fullmatch(r"/info/\d+", parsed.path))
    if directory.startswith("https://scjg.henan.gov.cn/zw/"):
        return bool(re.fullmatch(r"/20\d{2}/\d{2}-\d{2}/\d+\.html", parsed.path))
    if directory.startswith("https://scjg.ln.gov.cn/scjdglj/fw/wyk/tbtg/spcj/"):
        return bool(
            re.fullmatch(r"/scjdglj/fw/wyk/tbtg/spcj/(?:\d{19}|[a-f0-9]{32})/index\.shtml", parsed.path)
        )
    if directory == "https://scjg.linyi.gov.cn/zfxxgk/zdly/scjg/spypaq.htm":
        return not parsed.query and bool(re.fullmatch(r"/info/1591/\d+\.htm", parsed.path))
    column = re.search(r"/col/col(\d+)/", directory)
    archive = column and ("/art_" + column[1] + "_") in parsed.path
    if not url.startswith(directory.rsplit("/", 1)[0] + "/") and not archive:
        return False
    return bool(
        re.search(r"/(?!index[_0-9]*\.)[^/]+\.(?:s?html?|jhtml|jsp)$", parsed.path, re.IGNORECASE)
    )


def discover(page):
    """Only follow individual notice links under the configured column."""
    dom = soup_of(page.body)
    found, issues = {}, []
    mixed = urlsplit(page.url).hostname in MIXED_SITES or any(
        pattern.fullmatch(page.url) for pattern in (DONGJIANG, SICHUAN, WEIXIAN)
    )
    dated_rows = set()
    # Static e-government archives can embed an HTML list inside XML CDATA.
    # Extract the anchors only. Do not execute publisher scripts.
    for block in list(dom.select("script")):
        content = block.string or ""
        if page.url.startswith("https://amr.jiangxi.gov.cn/amr/spcjxx/"):
            embedded_list(dom, content)
        if "<record>" in content and "<![CDATA[" in content:
            items = re.findall(r"<!\[CDATA\[(.*?)\]\]>", content, re.DOTALL)
            dom.append(BeautifulSoup("".join(items), "html.parser"))
    for a in dom.select("a[href]"):
        title = text(a.get("title") or (a.select_one("h3") or a).get_text())
        relevant = len(title) >= 9 and TITLE.search(title) and not IGNORE.search(title)
        if not relevant and not mixed:
            continue
        href = a["href"].strip()
        if not href or href.startswith(("#", "javascript:", "mailto:")):
            continue
        try:
            url = government_link(page.url, href)
        except ValueError:
            if relevant:
                issues.append("站外或参数异常的公告链接")
            continue
        if not article_path(page.url, url):
            continue
        day, how = link_date(a, url)
        if mixed:
            if day and how == "目录日期":
                dated_rows.add(url)
            if not relevant or not FOOD.search(title):
                continue
        title = re.sub(r"(?:发布日期[:：]?)?" + DAY + r"$", "", title)
        found[url] = {"url": url, "title": title[:200], "listed": day, "date_basis": how}
    # A mixed public-notices page may have no food notices. Confirm the publisher's
    # exact article paths and multiple distinct dated rows before paging past it.
    if not found and len(dated_rows) < 3:
        raise Unavailable("目录未识别到公告，请核对页面结构")
    if page.url.startswith(SHENZHEN_QUALITY):
        # The general food bulletins are mirrored with different URLs. Those
        # are already read from cyjytg. Only the separate produce series is new.
        found = {url: row for url, row in found.items() if "食用农产品质量安全监督抽检" in row["title"]}
    return sorted(found.values(), key=lambda j: j["listed"] or "9999", reverse=True), sorted(set(issues))


def article(page, listing, *, downloads=None):
    dom = soup_of(page.body)
    meta = {
        str(m.get("name", "")).lower(): str(m.get("content") or "").strip()
        for m in dom.select("meta[content]")
    }
    heading = dom.select_one("h1, .article-title, .article_title")
    title = meta.get("articletitle") or (text(heading.get_text()) if heading else "")
    if not TITLE.search(title):
        title = listing.get("title") or (text(dom.title.get_text()) if dom.title else "")
    # Some publishers place a literal, static collection of links in a script,
    # or use a known two-argument handler. Never evaluate JavaScript or expressions.
    for script in list(dom.select("script")):
        if page.url.startswith("https://scjg.ln.gov.cn/scjdglj/fw/wyk/tbtg/spcj/"):
            # Only literal sheet records under this article's own identifier.
            # No JavaScript evaluation, generic download URLs or arbitrary attributes.
            base = urlsplit(page.url).path.rsplit("/", 1)[0]
            for src, label in re.findall(
                r"(?m)^\s*attachHuilanMediaArray\.push\(\{'src':'([^']{1,180})','title':'"
                r"([^'<>\\]{1,90})','desc':'','type':'ATTACHMENT','id':'[a-f0-9]{32}',"
                r"'isTitleImage':false\}\);\s*$",
                script.string or "",
            ):
                if "不合格" in label and re.fullmatch(re.escape(base) + r"/\d{19}\.xlsx?", src):
                    link = dom.new_tag("a", href=src)
                    link.string = label
                    dom.append(link)
        for fragment in re.findall(r"\bvar\s+hasFJ\s*=\s*'([^']{1,24000})'", script.string or ""):
            block = BeautifulSoup(fragment, "html.parser")
            for link in list(block.select("a[href]")):
                dom.append(link)
    for link in dom.select("a[onclick]"):
        pair = re.fullmatch(
            r"""\s*downloadFj\(\s*'([^'<>]{1,240})'\s*,\s*'(\./[\w.-]{1,180})'\s*\)\s*;?\s*""",
            link["onclick"],
        )
        if pair:
            link["href"] = pair[2]
            link["download"] = pair[1]
    for el in dom.select("script,style,nav,footer,header"):
        el.decompose()
    section = dom.select_one(".TRS_UEDITOR, .TRS_Editor, .article-content, article, #zoom, .arc-content")
    # These sites include page counters and navigation outside the notice body.
    # Keep the title, date and attachment links in the digest independently.
    article_box = {
        "www.xa.gov.cn": "#article",
        "scjgj.qinghai.gov.cn": ".xl_con1",
    }.get(urlsplit(page.url).hostname)
    if article_box:
        boxes = dom.select(article_box)
        if len(boxes) == 1 and len(text(boxes[0].get_text())) >= 40:
            section = boxes[0]
    body = text((section or dom).get_text())
    full = text(dom.get_text())
    if (
        not TITLE.search(title)
        or IGNORE.search(title)
        or len(full) < 120
        or not re.search("不合格|抽检|抽样检验|你点我检|核查处置", full)
    ):
        raise Unavailable("未识别到公告正文，请核对原文")
    day = ""
    for k in ["pubdate", "publishdate", "publishedtime", "publishtime", "publicdate", "pubtime", "date"]:
        m = re.match(DAY, meta.get(k, ""))
        if m:
            day = parse_date(m[0])
            if day:
                break
    if not day:
        m = re.search(r"(?:发布时间|发布日期|发表时间|发文日期|公布日期|时间)[:：](" + DAY + ")", full)
        if m:
            day = parse_date(m[1])
    flags = []
    if day and listing.get("listed") and listing["listed"] != day:
        flags.append("公告与目录或路径日期不同")
    basis = "原文日期" if day else listing.get("date_basis", "日期待核")
    day = day or listing.get("listed", "")
    if not day or basis == "路径线索":
        flags.append("发布日期待核")
    if CORRECT.search(title):
        flags.append("更正或撤回类公告，先复核旧条目")
    kind = "核查处置" if DISPOSAL.search(title) else "抽检公告"
    links = {}
    for a in dom.select("a[href]"):
        href = a["href"].strip()
        label = text(a.get_text()) or text(a.get("title")) or text(a.get("download"))
        filename = unquote(href.split("?")[0].split("/")[-1])
        hint = label or filename
        if filename.endswith(".wps") and "不合格产品信息" in label:
            target = urljoin(page.url, href)
            if zhengzhou_sheet(page.url, target):
                if page.url in links:
                    links[page.url]["ext"] = "unlabelled"
                    flags.append("多个 WPS 附件，需逐一确认")
                else:
                    links[page.url] = dict(url=page.url, caption=label[:220], ext="wps")
                    if downloads is not None:
                        downloads[page.url] = target
            else:
                flags.append("有无法自动读取的附件链接")
            continue
        ext = EXTENSION.search(filename) or EXTENSION.search(label)
        if not ext and not (
            "不合格" in label and re.search("file|down|upload|attach", href, re.IGNORECASE)
        ):
            continue
        # Never fetch a pass-only list. A mixed workbook is filtered again sheet by sheet.
        if ("合格" in hint and "不合格" not in hint) or re.search(
            "项目解读|风险解析|知识|科普|风险提示|项目说明|合格率|本次检验项目|检验项目的说明|抽检依据及检验项目",
            hint,
        ):
            continue
        try:
            link = government_link(page.url, href)
        except ValueError:
            flags.append("有无法自动读取的附件链接")
            continue
        if not label and not a.find("img") and not a.get("aria-label"):
            # An empty editor anchor can point to a superseded draft beside the
            # public attachment. Keep it for inspection, never ingest it as a list.
            links.setdefault(link, dict(url=link, caption=hint[:220], ext="unlabelled"))
            continue
        if (
            link not in links
            or links[link]["ext"] == "unlabelled"
            or len(label) > len(links[link]["caption"])
        ):
            links[link] = dict(url=link, caption=hint[:220], ext=ext[1].lower() if ext else "")
    if section:
        # A single announcement can contain dozens of table scans. Record their
        # URLs in order, without silently ingesting them or downloading all images.
        for i, img in enumerate(section.select("img[src]"), 1):
            src = img["src"].strip()
            if not re.search(r"/[WP]0\d{12,}\.(?:jpe?g|png)$", src, re.IGNORECASE):
                continue
            try:
                url = official(urljoin(page.url, src))
                links.setdefault(url, dict(url=url, caption=f"正文图片 {i}", ext="image"))
            except ValueError:
                flags.append("图片链接需人工核对")
    # Only navigation hints. Keep names and sentences from running prose out of the relationship graph.
    hints = []
    if kind == "核查处置":
        blocks = (section or dom).select("p")
        for i, node in enumerate(blocks, 1):
            t = text(node.get_text())
            cues = sorted(
                set(
                    re.findall(
                        r"供应商|供货商|供货者|供货单位|进货来源|供货方|进货票据|购进|购自|采购|配送|供货凭证|抽样编号|检验报告编号",
                        t,
                    )
                )
            )
            if cues:
                hints.append(
                    {
                        "paragraph": i,
                        "cues": cues,
                        "samples": sorted(
                            set(re.findall(r"(?<![A-Z0-9])[A-Z]{2,5}\d{12,26}[A-Z]{0,4}(?![A-Z0-9])", t))
                        ),
                    }
                )
    fingerprint = digest((title + "\n" + day + "\n" + body + "\n" + "\n".join(sorted(links))).encode())
    return dict(
        title=re.sub(r"<br\s*/?>", "", title, flags=re.IGNORECASE)[:200],
        published=day,
        date_basis=basis,
        kind=kind,
        hints=hints,
        content_sha256=fingerprint,
        flags=sorted(set(flags)),
        attachments=list(links.values()),
    )
