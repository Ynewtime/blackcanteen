"""Local-only tests for official source scope, replay, privacy and the decision ledger."""

import json
import tempfile
import unittest
from datetime import date
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock

from decisions import apply_decisions, decisions
from http_source import CHANNELS, Unavailable, channel_url, official, qinghai_list
from national import parameters
from pages import article_path, channel_page, discover, government_link
from public_report import publish, read_previous
from reconcile import Catalog, compatible_merchant, reconcile
from refresh import FEEDS, scan
from test_refresh import EMPTY, TITLE, candidate, doc

REGIONS = set(
    "北京 天津 河北 山西 内蒙古 辽宁 吉林 黑龙江 上海 江苏 浙江 安徽 福建 江西 山东 河南 湖北 湖南 广东 广西 海南 "
    "重庆 四川 贵州 云南 西藏 陕西 甘肃 青海 宁夏 新疆".split()
)


class Directories(unittest.TestCase):
    def test_national_scope(self):
        self.assertEqual({f["province"] for f in FEEDS.values()}, REGIONS | {"全国"})
        self.assertEqual({f["level"] for f in FEEDS.values()}, {"国家", "省级", "市县"})
        self.assertEqual(
            {f["url"] for f in FEEDS.values() if f.get("format") == "channel"}, set(CHANNELS)
        )
        for code, item in FEEDS.items():
            self.assertRegex(code, r"^[a-z0-9-]+$")
            self.assertRegex(item["name"], r"^[\u4e00-\u9fffA-Za-z0-9]+$")
            self.assertIn(item.get("second", 1), (1, 2))

    def test_exact_paths_and_dates(self):
        for code, href, body in [
            ("ln", "2026121110325196444/index.shtml", "<li>{}<span>2026-12-11</span></li>"),
            ("ha-zz", "123456.jhtml", "<li>{}<i>2026-12-12</i><a href='other'>另一条</a></li>"),
            ("ha", "http://scjg.henan.gov.cn/2026/12-11/1.html", "<li>{}<b>2026- 12- 11</b></li>"),
            (
                "he",
                "/info/123",
                "<table><tr><td>标题</td><td>成文日期</td><td>发布日期</td></tr>"
                "<tr><td>{}</td><td>2026-12-06</td><td>2026-12-11</td></tr></table>",
            ),
            (
                "qh",
                "/Article/FormDetailsSJJ?Article_ID=15322F7D-FF2A-48C7-8444-E08D291F37B7",
                "<li><time>2026-12-11</time>{}</li>",
            ),
        ]:
            url = FEEDS[code]["url"]
            inner = "<em>2026-12-11</em>" if code == "ha-zz" else ""
            page = doc(body.format(f'<a href="{href}" title="{TITLE}">{inner}</a>'), url)
            row = discover(page)[0][0]
            self.assertEqual(row["listed"], "2026-12-11", code)
            self.assertTrue(row["url"].startswith("https://"))
            self.assertEqual(row["date_basis"], "目录日期")
        self.assertFalse(article_path(FEEDS["ln"]["url"], "https://scjg.ln.gov.cn/other/index.shtml"))
        with self.assertRaises(Unavailable):
            government_link(FEEDS["ha"]["url"], "http://other.gov.cn/2026/12-11/1.html")
        for bad in (
            qinghai_list(9),
            qinghai_list(1) + "&url=xx",
            channel_url(FEEDS["hl-hh"]["url"], 1) + "&q=1",
        ):
            with self.assertRaises(Unavailable):
                official(bad)

    def test_literal_json_only(self):
        url = FEEDS["jx"]["url"]
        data = [
            dict(
                title=TITLE,
                urls=json.dumps({"pc": "/amr/spcjxx/content/content_123.html"}),
                pubDate="2026-12-11 10:00",
            )
        ]
        raw = "<html><script>const config = { articleList: " + json.dumps(data) + " }</script></html>"
        self.assertEqual(discover(doc(raw, url))[0][0]["listed"], "2026-12-11")
        with self.assertRaises(Unavailable):
            discover(doc(raw.replace("/amr/spcjxx/", "//evil.example/"), url))
        with self.assertRaises(Unavailable):
            discover(doc(raw.replace("articleList: [", "articleList: compute(["), url))

    def test_municipal_listing(self):
        url = FEEDS["hl-hh"]["url"]
        cid = CHANNELS[url][0]
        page = doc(f'<html><meta id="channelId" content="{cid}"></html>', url)
        row = dict(
            channelId=cid,
            url="/hhs/c102629/202612/c11_365233.shtml",
            title=TITLE,
            publishedTimeStr="2026-12-12 08:00",
        )

        def read(row):
            payload = dict(data=dict(channelId=cid, page=1, results=[row]))
            reader = Mock()
            reader.read.side_effect = [page, doc(json.dumps(payload), channel_url(url, 1))]
            return channel_page(reader, url, 1)[0]

        self.assertEqual(read(row)[0]["listed"], "2026-12-12")
        self.assertEqual(read({**row, "title": "药品公示"}), [])
        with self.assertRaises(Unavailable):
            read({**row, "channelId": "wrong"})
        with self.assertRaises(Unavailable):
            read({**row, "url": "https://other.gov.cn/item.html"})

    def test_mixed_directory_requires_dated_articles_even_without_food(self):
        url = FEEDS["tj-dj"]["url"]
        links = "".join(
            f'<li><a href="/contents/25/{i}.html">其他事项公示</a><span>2026-12-12</span></li>'
            for i in range(4)
        )
        self.assertEqual(discover(doc(links, url)), ([], []))
        for invalid in (links.replace("/25/", "/27/"), links.replace("2026-12-12", ""), "无访问权限"):
            with self.assertRaises(Unavailable):
                discover(doc(invalid, url))
        first = doc(links, url)
        second = doc(
            f'<li><a href="/contents/25/5.html">{TITLE}</a><span>2026-12-09</span></li>',
            url.replace("25.html", "25_2.html"),
        )
        reader = Mock(offline=True)
        reader.read.side_effect = [first, second]
        result = scan(
            reader, Catalog(EMPTY), {"tj-dj": FEEDS["tj-dj"]}, [], "2026-12-04", "2026-12-18", 0,
            dict(pages={}, files={}, rows={}), 2, partial=True,
        )
        self.assertEqual(reader.read.call_args.args[0], second.url)
        self.assertEqual(result["feeds"][0]["pages_read"], 2)
        self.assertEqual(result["feeds"][0]["found"], 1)
        self.assertEqual(result["errors"], [])

    def test_mixed_sichuan_notices_do_not_include_non_food_products(self):
        url = FEEDS["sc"]["url"]
        links = "".join(
            f'<li><a href="/scsjgj/c104536/2026/12/2/{i:032x}.shtml">{title}</a>'
            '<span>2026-12-02</span></li>'
            for i, title in enumerate((TITLE, "省级监督抽查不合格产品通告", "关于抽检计划的通告"))
        )
        self.assertEqual([x["title"] for x in discover(doc(links, url))[0]], [TITLE])
        self.assertFalse(article_path(url, url.replace("list.shtml", "list_2.shtml")))

    def test_pagination(self):
        for code, number in (("hn", 2), ("bj", 1)):

            def listing(n):
                return doc(
                    f"<li><a href='a{n}.html'>{TITLE}</a><i>2026-12-17</i></li>", FEEDS[code]["url"]
                )

            reader = Mock(offline=True)
            reader.read.side_effect = [listing(1), listing(2)]
            # Cap at zero in this unit test to isolate directory traversal.
            data = scan(
                reader,
                Catalog(EMPTY),
                {code: FEEDS[code]},
                [],
                "2026-12-04",
                "2026-12-18",
                0,
                dict(pages={}, files={}, rows={}),
                2,
                partial=True,
            )
            self.assertTrue(reader.read.call_args.args[0].endswith(f"index_{number}.html"))
            self.assertEqual(data["feeds"][0]["found"], 2)
            self.assertEqual(data["feeds"][0]["pages_read"], 2)


class Reviews(unittest.TestCase):
    def test_review_keys(self):
        entries = decisions(Path(__file__).parent / "reviews")
        samples = set()
        for file, rows, accepted in [
            ("2026-12-18.json", 184, 18),
            ("2026-12-18-national.json", 223, 33),
        ]:
            data = json.loads((Path(__file__).parent / "reviews" / file).read_text(encoding="utf-8"))
            records = data["decisions"]
            self.assertEqual(len(records), rows)
            self.assertEqual(len({r[0] for r in records}), rows)
            self.assertEqual(sum(bool(r[-1]) for r in records), accepted)
            for uid, doc_index, sheet, row, number, _, sample in records:
                url, page_hash, attachment, file_hash = data["files"][doc_index]
                key = uid, url, attachment, sheet, row, number
                stored_page, stored_file, current = entries[key]
                if current["reviewed_on"] == data["reviewed"]:
                    self.assertEqual((stored_page, stored_file), (page_hash, file_hash))
                    self.assertEqual(current["reviewed_sample"], sample)
                if sample:
                    self.assertNotIn(sample, samples)
                    samples.add(sample)

    def test_only_actual_business_matches(self):
        self.assertTrue(compatible_merchant("示例店", "示例店；网络平台：示例平台；网店名称：示例网店"))
        self.assertFalse(
            compatible_merchant("示例平台", "示例店；网络平台：示例平台；网店名称：示例网店")
        )
        self.assertFalse(compatible_merchant("示例店", "示例店；另一家分店"))

    def test_reopen_if_content_or_match_changes(self):
        catalog = Catalog(EMPTY)
        row = reconcile([candidate()], catalog, {})[0]
        notice = dict(url=row["url"], content_sha256="b" * 64, flags=[])
        with tempfile.TemporaryDirectory() as temp:
            folder = Path(temp)
            entry = [row["id"], 0, row["sheet"], row["row"], row["number"], "x", ""]
            data = dict(
                reviewed="2026-12-18",
                decisions=[entry],
                reasons={"x": "测试"},
                files=[[row["url"], notice["content_sha256"], row["attachment"], row["file_sha256"]]],
            )
            (folder / "sample.json").write_text(json.dumps(data), encoding="utf-8")

            def check(page=notice, **kw):
                item = {**row, **kw, "flags": []}
                return apply_decisions([item], [page], catalog, folder)[0]

            self.assertEqual(check()["queue"], "已暂缓")
            self.assertEqual(check(file_sha256="c" * 64)["queue"], "重新复核")
            self.assertEqual(check(page={**notice, "content_sha256": "d" * 64})["queue"], "重新复核")
            self.assertEqual(check(existing=["another"])["queue"], "重新复核")
            self.assertNotIn("reviewed_as", check(number="2"))


class Publication(unittest.TestCase):
    def test_only_aggregates_leave_runner(self):
        hidden = "不应公开的测试单位"
        opts = dict(first="2026-12-04", last="2026-12-18", limit=12, pages=2)
        report = dict(
            scanned_at="2026-12-18T14:30:00+08:00",
            offline=False,
            feeds=[
                dict(
                    code="bj",
                    name=hidden,
                    pages_read=1,
                    latest="2026-12-18",
                    found=1,
                    selected=1,
                    skipped=0,
                    issues=[hidden],
                ),
                dict(
                    code="zj",
                    pages_read=0,
                    latest=hidden,
                    found=0,
                    selected=0,
                    skipped=0,
                    issues=[hidden],
                ),
            ],
            notices=[
                dict(
                    feed="bj",
                    url=hidden,
                    title=hidden,
                    kind="核查处置",
                    content_sha256="a" * 64,
                    attachments=[dict(url=hidden + "1", sha256="b" * 64, manual=[hidden])],
                    flags=[hidden],
                )
            ],
            candidates=[dict(url=hidden, merchant=hidden, existing=[], queue="核实标称")],
            errors=[dict(feed="zj", message=hidden, stage="目录", url=hidden)],
        )
        with tempfile.TemporaryDirectory() as temp:
            output = Path(temp)
            first = publish(report, opts, output)
            self.assertEqual(first["counts"]["regions_unreached"], ["浙江"])
            self.assertEqual(first["counts"]["unmatched"], 1)
            baseline = read_previous(output / "coverage.json")
            report["notices"][0]["content_sha256"] = "e" * 64
            self.assertEqual(publish(report, opts, output, baseline)["counts"]["changes"], 1)
            self.assertEqual(
                {f.name for f in output.iterdir()}, {"summary.md", "feeds.csv", "coverage.json"}
            )
            for file in output.iterdir():
                self.assertNotIn(hidden, file.read_text(encoding="utf-8"))
            args = SimpleNamespace(
                replay=output / "coverage.json",
                workers=3,
                days=None,
                until=None,
                pages=None,
                limit=None,
                feed=None,
            )
            new, config = parameters(args, date(2026, 12, 18))
            self.assertEqual(config, opts)
            self.assertEqual(set(new), {"bj", "zj"})
            args.gaps = True
            missing, _ = parameters(args, date(2026, 12, 18))
            self.assertEqual(set(missing), {"zj"})
            args.gaps = False
            public = json.loads(args.replay.read_text())
            public["feeds"][0]["url"] = "https://attacker.invalid/"
            args.replay.write_text(json.dumps(public))
            self.assertEqual(parameters(args, date(2026, 12, 18))[0]["bj"]["url"], FEEDS["bj"]["url"])
            public["window"]["days"] = -1
            public["window"]["limit"] = 10000
            args.replay.write_text(json.dumps(public))
            with self.assertRaises(ValueError):
                parameters(args, date(2026, 12, 18))


class SourcePrecision(unittest.TestCase):
    def test_dates_are_not_automatically_purchases(self):
        from tables import date_info

        header = "生产日期/批号"
        self.assertEqual(date_info(header, "2026-10-10\n（购进日期）"), ("2026-10-10", "购进"))
        self.assertEqual(date_info(header, "2026-10-10（消毒日期）"), ("2026-10-10", "消毒"))
        self.assertEqual(date_info(header, "2026-10-10（订单生成日期）"), ("2026-10-10", "订单生成"))
        self.assertEqual(date_info(header, "2026-10-10 00:00:00"), ("2026-10-10", "批次"))
        self.assertEqual(date_info(header, "收货日期：2026-10-10（购进日期）"), ("", ""))
        self.assertEqual(date_info(header, "2026-10-10（不明）"), ("", ""))

    def test_super_sub_and_sampling_plan(self):
        from tables import finding_parts, formatted_text

        self.assertEqual(formatted_text("M=102CFU/g", [(0, 0), (4, 1), (5, 0)]), "M=10²CFU/g")
        self.assertEqual(formatted_text("SO2", [(2, 2)]), "SO₂")
        self.assertEqual(formatted_text("102", []), "102")
        self.assertEqual(finding_parts("示例║0.33mg/kg║≤0.2mg/kg,")[0][0][2], "≤0.2mg/kg")
        result = finding_parts("大肠菌群║160；＜10；200；＜10；＜10CFU/g║n=5，c=2，m=10，M=10²CFU/g")
        self.assertEqual(len(result[0]), 1)
        self.assertEqual(result[0][0][1].count("；"), 4)
        self.assertIn("M=10²", result[0][0][2])

    def test_xlsx_inline_rich_text(self):
        from io import BytesIO

        from openpyxl import Workbook
        from openpyxl.cell.rich_text import CellRichText, TextBlock
        from openpyxl.cell.text import InlineFont

        from tables import sheet_rows

        book = Workbook()
        exponent = TextBlock(InlineFont(vertAlign="superscript"), "3")
        book.active.append([CellRichText("m=10", exponent, "CFU/g"), "103"])
        fp = BytesIO()
        book.save(fp)
        self.assertEqual(list(sheet_rows(fp.getvalue()))[0][1][0], ["m=10³CFU/g", "103"])

    def test_row_number_is_not_a_verdict(self):
        from tables import FORMULA, extract
        from test_refresh import COLS, ROW

        passing = [FORMULA, *ROW[1:6], "", "", "", "合格", ""]
        failing = [FORMULA, *ROW[1:]]
        rows, counts = extract("抽检信息", [COLS, passing, failing], "")
        self.assertEqual(counts, {"pass": 1, "candidate": 1})
        self.assertEqual(rows[0]["row"], 3)
        self.assertEqual(rows[0]["number"], "")
        self.assertEqual(rows[0]["sample"], ROW[1])
        self.assertIn("序号为公式，按表内行核对", rows[0]["flags"])

    def test_empty_anchor_does_not_introduce_an_alternate_version(self):
        from pages import article
        from test_refresh import BUTTON, raw_article

        raw = raw_article(BUTTON + '<a href="./previous.pdf"><span> </span></a>')
        results = article(doc(raw), {})["attachments"]
        self.assertEqual([item["ext"] for item in results], ["xlsx", "unlabelled"])
        alternate = raw_article('<a href="./table.xlsx"></a>' + BUTTON)
        self.assertEqual(article(doc(alternate), {})["attachments"][0]["ext"], "xlsx")
