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
        day = [d for _, _, d in entries.values() if d["reviewed_on"] == "2026-12-18"]
        self.assertEqual(len(day), 184)
        self.assertEqual(len({d["reviewed_sample"] for d in day if d["reviewed_sample"]}), 18)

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
            public = json.loads(args.replay.read_text())
            public["feeds"][0]["url"] = "https://attacker.invalid/"
            args.replay.write_text(json.dumps(public))
            self.assertEqual(parameters(args, date(2026, 12, 18))[0]["bj"]["url"], FEEDS["bj"]["url"])
            public["window"]["days"] = -1
            public["window"]["limit"] = 10000
            args.replay.write_text(json.dumps(public))
            with self.assertRaises(ValueError):
                parameters(args, date(2026, 12, 18))
