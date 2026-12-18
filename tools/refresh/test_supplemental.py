"""Network-free fixture tests for supplemental bulletin formats."""

import json
import struct
import unittest
from unittest.mock import Mock, patch
from urllib.parse import quote

from http_source import Unavailable, official, zhengzhou_sheet
from inline_tables import inline_tables
from pages import article, article_path, discover
from reconcile import Catalog
from refresh import FEEDS, scan
from tables import column
from test_refresh import BODY, EMPTY, TITLE, doc, raw_article
from word_tables import HEADER, flat_table


class MoreSources(unittest.TestCase):
    def test_weixian_food_only(self):
        base = "https://www.weixian.gov.cn/"
        directory = base + "xxgk/list/list.jsp?classId=269&pn=2"
        self.assertEqual(official(directory), directory)
        for url in [directory.replace("269", "260"), directory + "&b=1", directory + "2"]:
            with self.assertRaises(Unavailable):
                official(url)
        self.assertFalse(article_path(directory, base + "single/260/12.html"))
        self.assertFalse(article_path(directory, base + "single/269/12.html?a=1"))
        html = "".join(
            f'<li><a href="/single/269/{i}.html">{t}</a><span>2026-12-17</span></li>'
            for i, t in enumerate([TITLE, "招聘不合格情况公告", "产品质量抽检不合格情况通告"])
        )
        self.assertEqual([v["title"] for v in discover(doc(html, directory))[0]], [TITLE])
        self.assertEqual(discover(doc(html.replace(TITLE, "其他公开通告"), directory))[0], [])

    def test_static_download_array_filters_pass_other_publications_and_expressions(self):
        start = "https://scjg.ln.gov.cn"
        folder = "/scjdglj/fw/wyk/tbtg/spcj/2026121110325196444/"
        url = start + folder + "index.shtml"
        path = folder + "2026121109521542502.xlsx"

        def record(src, label):
            return (
                "attachHuilanMediaArray.push({'src':'"
                + src
                + "','title':'"
                + label
                + "','desc':'',"
                + ("'type':'ATTACHMENT','id':'" + "1" * 32 + "','isTitleImage':false});")
            )

        script = "\n".join(
            [
                record(path, "食品抽检不合格信息"),
                record(path.replace("02.", "05."), "食品抽检合格信息"),
                record(path.replace("194444/", "114444/"), "不合格信息"),
                record(path + "'+fn()+'", "不合格信息"),
                record("https://another.gov.cn/table.xlsx", "不合格信息"),
            ]
        )
        html = raw_article("<script>" + script + "</script>")
        self.assertEqual([a["url"] for a in article(doc(html, url), {})["attachments"]], [start + path])
        self.assertFalse(article(doc(html), {})["attachments"])
        self.assertEqual(column("标称生产企业名称/进货来源名称"), "purchase_hint")

    def test_inline_mixed_table_and_superscripts(self):
        headers = ["序号", "被抽样单位名称", "食品名称", "检验结果", "不合格项目"]

        def tr(fields):
            return "<tr>" + "".join("<td>" + f + "</td>" for f in fields) + "</tr>"

        header = tr(headers)
        passed = tr(["1", "示例甲店", "甜瓜", "合格", "/"])
        failed = tr(["2", "示例乙店", "茶饮", "不合格", "菌落总数║10<sup>3</sup>CFU/g║≤50CFU/g"])
        html = "<table>" + header + passed + failed + "</table>"
        data = inline_tables(html.encode())
        self.assertEqual(data["counts"], {"pass": 1, "candidate": 1})
        self.assertEqual(data["candidates"][0]["row"], 3)
        self.assertIn("10³", data["candidates"][0]["finding"])
        self.assertNotEqual(data["sha256"], inline_tables(html.replace("≤50", "≤90").encode())["sha256"])
        for bad in ["<td hidden>", '<td style="display: none">', '<td rowspan="2">', "<td><img>"]:
            data = inline_tables(html.replace("<td>", bad, 1).encode())
            self.assertTrue(data["manual"])
            self.assertFalse(data["candidates"])
        missing = html.replace("检验结果", "中性文字")
        self.assertFalse(inline_tables(missing.encode())["candidates"])
        single = "<p>监督抽检不合格产品信息</p><p></p><div>" + missing.replace(passed, "") + "</div>"
        self.assertEqual(len(inline_tables(single.encode())["candidates"]), 1)
        self.assertFalse(
            inline_tables(single.replace("不合格产品", "合格及不合格产品").encode())["candidates"]
        )

    def test_wps_binary_layout_rejects_fragments_and_other_tables(self):
        row = ["1", "/", "/", "测试商店", "虚拟地址", "豆花", "/", "/", "2026/1/1", "项目甲", "示例"]

        def stream(cells):
            text = (
                "食品安全监督抽检不合格产品信息\r\r"
                + "\x07".join(HEADER)
                + "\x07\x07"
                + "\x07".join(cells)
                + "\x07\x07\r"
            )
            payload = text.encode("utf-16le")
            head = bytearray(2048)
            head[:4] = b"\xec\xa5\xc1\x00"
            for i, v in [(10, 0x5014), (32, 14), (62, 22), (152, 164)]:
                struct.pack_into("<H", head, i, v)
            for i, v in [(24, 2048), (28, 2048 + len(payload)), (76, len(text)), (418, 0), (422, 21)]:
                struct.pack_into("<I", head, i, v)
            return head + payload, struct.pack("<BIIIHIH", 2, 16, 0, len(text), 0, 2048, 0)

        main, table = stream(row)
        self.assertEqual(flat_table(main, table)[1][5], "豆花")
        for bad in [
            (main[:-4], table),
            (main, table[1:]),
            stream(["3"] + row[1:]),
            stream(row[:-1]),
            stream(row[:4] + ["\x13"] + row[5:]),
        ]:
            with self.assertRaises(Unavailable):
                flat_table(*bad)

    def test_wps_request_uses_only_same_site_and_does_not_leave_opaque_link_in_report(self):
        url = "https://amr.zhengzhou.gov.cn/tzgg/123456.jhtml"
        link = (
            "https://amr.zhengzhou.gov.cn/attachment/"
            + quote("食品安全监督抽检不合格产品信息(第22期）.wps")
            + "?"
            + "x" * 94
            + "=="
        )
        self.assertTrue(zhengzhou_sheet(url, link))
        for bad in [
            link + "#unsafe",
            link.replace("/attachment/", "/other/"),
            link.replace("amr.", "test."),
            link.replace(".wps", ".exe"),
            link.replace("wps?", "wps?\n"),
        ]:
            self.assertFalse(zhengzhou_sheet(url, bad))
        self.assertFalse(zhengzhou_sheet(url.replace("amr.", "test."), link))
        page = doc(raw_article(f'<a href="{link}">食品抽检不合格产品信息.wps</a>'), url)
        reader = Mock(offline=True)
        reader.read.side_effect = [
            doc(f'<li><a href="{url}">{TITLE}</a><span>2026-12-10</span></li>', FEEDS["ha-zz"]["url"]),
            page,
            doc(BODY, url),
        ]
        with patch("refresh.parse_cached", return_value={"candidates": [], "counts": {"pass": 1}}):
            report = scan(
                reader,
                Catalog(EMPTY),
                {"ha-zz": FEEDS["ha-zz"]},
                [],
                "2026-12-03",
                "2026-12-17",
                2,
                dict(pages={}, files={}, rows={}),
                partial=True,
            )
        self.assertFalse(report["errors"])
        self.assertEqual(reader.read.call_args.kwargs["wps"], link)
        self.assertNotIn("x" * 60, json.dumps(report))
        self.assertEqual(report["notices"][0]["attachments"][0]["url"], url)
