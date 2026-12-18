"""Discover dated bulletins. Refuse to infer a publication date from a food date."""

import re
from datetime import date
from urllib.parse import unquote, urljoin, urlsplit

from bs4 import BeautifulSoup

from http_source import Unavailable, digest, official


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
    r"化妆品|药品|药械|工业产品|检验机构招标|意见征集|抽检计划|监督抽查实施细则|招标公告|招聘|处罚裁量|保健食品广告"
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
    context = a.find_parent(["li", "tr", "article", "dd"]) or a.parent
    days = {parse_date(x) for x in re.findall(DAY, text(context.get_text()))}
    if len(days) == 1 and next(iter(days)):
        return next(iter(days)), "目录日期"
    part = re.search(r"/t?(20\d{6})(?=[_./])", urlsplit(url).path)
    if part:
        return parse_date(part.group(1)), "路径线索"
    return "", "日期待核"


def discover(page):
    """Only follow individual notice links under the configured column."""
    dom = soup_of(page.body)
    found, issues = {}, []
    # Static e-government archives can embed an HTML list inside XML CDATA.
    # Extract the anchors only. Do not execute publisher scripts.
    prefix = page.url.rsplit("/", 1)[0] + "/"
    column = re.search(r"/col/col(\d+)/", page.url)
    for block in list(dom.select("script")):
        content = block.string or ""
        if "<record>" in content and "<![CDATA[" in content:
            items = re.findall(r"<!\[CDATA\[(.*?)\]\]>", content, re.DOTALL)
            dom.append(BeautifulSoup("".join(items), "html.parser"))
    for a in dom.select("a[href]"):
        title = text(a.get("title") or (a.select_one("h3") or a).get_text())
        if len(title) < 9 or not TITLE.search(title) or IGNORE.search(title):
            continue
        href = a["href"].strip()
        if not href or href.startswith(("#", "javascript:", "mailto:")):
            continue
        try:
            url = official(urljoin(page.url, href))
        except ValueError:
            issues.append("站外或参数异常的公告链接")
            continue
        archive = (
            column
            and urlsplit(url).hostname == urlsplit(page.url).hostname
            and ("/art_" + column[1] + "_") in urlsplit(url).path
        )
        if not url.startswith(prefix) and not archive:
            continue
        if url == page.url or not re.search(
            r"/(?!index[_0-9]*\.)[^/]+\.(?:s?html?|jsp)$", urlsplit(url).path, re.IGNORECASE
        ):
            continue
        day, how = link_date(a, url)
        title = re.sub(r"(?:发布日期[:：]?)?" + DAY + r"$", "", title)
        found[url] = {"url": url, "title": title[:200], "listed": day, "date_basis": how}
    if not found:
        raise Unavailable("目录未识别到公告，请核对页面结构")
    return sorted(found.values(), key=lambda j: j["listed"] or "9999", reverse=True), sorted(set(issues))


def article(page, listing):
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
        label = text(a.get_text() or a.get("title") or a.get("download"))
        filename = unquote(href.split("?")[0].split("/")[-1])
        hint = label or filename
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
            link = official(urljoin(page.url, href))
        except ValueError:
            flags.append("有无法自动读取的附件链接")
            continue
        if link not in links or len(label) > len(links[link]["caption"]):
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
        title=title[:200],
        published=day,
        date_basis=basis,
        kind=kind,
        hints=hints,
        content_sha256=fingerprint,
        flags=sorted(set(flags)),
        attachments=list(links.values()),
    )
