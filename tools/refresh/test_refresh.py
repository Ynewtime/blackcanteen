"""Entirely synthetic source fixtures. No network, raw names, or writes to the application."""

import csv
import io
import json
import socket
import subprocess
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from datetime import date
from pathlib import Path
from unittest.mock import patch
from zipfile import ZipFile

from openpyxl import Workbook

from http_source import Document, Reader, Unavailable, addresses, digest, official
from pages import article, discover, parse_date
from reconcile import Catalog, compatible_food, reconcile
from refresh import FEEDS, scan
from reports import literal, write_run
from tables import date_info, extract, field, finding_parts, sheet_rows

INDEX = "https://test.gov.cn/food/"
NOTICE = INDEX + "t20261210_122.html"
ATTACHMENT = INDEX + "table.xlsx"
COLS = [
    "序号",
    "抽样编号",
    "标称生产企业名称",
    "被抽样单位名称",
    "食品名称",
    "生产/购进日期",
    "不合格项目",
    "检验结果",
    "标准值",
    "检验结论",
    "备注",
]
ROW = [
    "1",
    "DEMO20261210001",
    "测试标称甲厂",
    "示例乙门店",
    "木瓜",
    "2026-12-01",
    "噻虫胺",
    "0.011mg/kg",
    "≤0.01mg/kg",
    "不合格",
    "",
]
TITLE = "测试食品安全监督抽检通报"
LIST = f'<ul><li><a href="t20261210_122.html">{TITLE}</a><time>2026-12-10</time></li></ul>'
BODY = "本期食品安全监督抽检工作有关情况，详见附件。" * 7
HEAD = '<meta name="PubDate" content="2026-12-10 12:00">'
BUTTON = '<a href="table.xlsx">附件：监督抽检不合格名单.xlsx</a>'
EMPTY = {"reviewedOn": "2026-12-18", "samples": []}


def doc(value, url=NOTICE):
    return Document(url, value.encode(), "测试")


def raw_article(links=BUTTON, title=TITLE):
    return f"<html><head>{HEAD}</head><h1>{title}</h1><article><p>{BODY}</p>{links}</article></html>"


def candidate(**overrides):
    entry = extract("抽检信息", [COLS, ROW], "")[0][0]
    entry.update(url=NOTICE, attachment=ATTACHMENT, file_sha256="a" * 64, published="2026-12-10")
    entry.update(overrides)
    return entry


def workbook():
    book = Workbook()
    sheet = book.active
    sheet.title = "混合抽检"
    sheet.append(COLS)
    sheet.append(ROW)
    sheet.append(
        ["2", "DEMO20261210002", "", "示例丙门店", "西瓜", date(2026, 12, 1), "", "", "", "合格", ""]
    )
    sheet.append([*ROW[:-1], "被抽样单位已提出异议"])
    sheet.append([*ROW[:7], "=5+2", *ROW[8:]])
    sheet.append([ROW[0], "=1+2", *ROW[2:]])
    other = book.create_sheet("合格信息")
    other.append(COLS)
    other.append(ROW)
    hidden = book.create_sheet("隐藏")
    hidden.sheet_state = "hidden"
    hidden.append(COLS)
    hidden.append(ROW)
    output = io.BytesIO()
    book.save(output)
    return output.getvalue()


class Sources(unittest.TestCase):
    def test_registry(self):
        self.assertGreaterEqual(len(FEEDS), 28)
        self.assertEqual(len({f["url"] for f in FEEDS.values()}), len(FEEDS))
        for feed in FEEDS.values():
            self.assertEqual(official(feed["url"]), feed["url"])
            if "page" in feed:
                self.assertIn("{n}", feed["page"])
                if feed["url"] == "https://www.weixian.gov.cn/channel/list/269.html":
                    self.assertEqual(feed["page"], "/xxgk/list/list.jsp?classId=269&pn={n}")
                else:
                    self.assertRegex(feed["page"], r"^[a-z0-9]+_\{n\}\.s?html?$")

    def test_url_scope(self):
        self.assertEqual(official(NOTICE + "?sid=omit&id=2&utm_source=a#here"), NOTICE + "?id=2")
        self.assertEqual(official(INDEX + "a b"), INDEX + "a%20b")
        for bad in [
            "http://test.gov.cn/",
            "https://gov.cn.example.com/",
            "https://aa.gov.cn:8443/",
            "https://bad@test.gov.cn/",
            NOTICE + "?other=s",
            NOTICE + "?id=a%0ab",
            "https://127.0.0.1/",
            NOTICE + "\\a",
            NOTICE + "\nfoo",
        ]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                official(bad)

    def test_public_routes(self):
        def answers(*ips):
            return [(0, socket.SOCK_STREAM, 0, "", (ip, 443)) for ip in ips]

        for ip in (
            "127.0.0.1",
            "10.2.0.1",
            "::1",
            "169.254.169.254",
            "fe80::1",
            "224.0.0.1",
            "198.18.0.5",
        ):
            with patch("socket.getaddrinfo", return_value=answers(ip)), self.assertRaises(Unavailable):
                addresses("test.gov.cn")
        with patch("socket.getaddrinfo", return_value=answers("127.0.0.1", "8.8.8.8")):
            self.assertEqual(addresses("test.gov.cn"), "8.8.8.8")
        with patch("socket.getaddrinfo", return_value=answers("198.18.0.5")):
            self.assertEqual(addresses("test.gov.cn", True), "198.18.0.5")

    def test_redirects_rechecked(self):
        response = subprocess.CompletedProcess([], 0, b"302\nhttps://wrong.example/file\n\n", b"")
        with (
            tempfile.TemporaryDirectory() as tmp,
            patch("http_source.addresses", return_value="8.8.8.8"),
            patch("subprocess.run", return_value=response) as fetch,
        ):
            with self.assertRaises(Unavailable):
                Reader(Path(tmp)).read(NOTICE)
            self.assertEqual(fetch.call_count, 1)

    def test_conditional_cache_and_integrity(self):
        data = raw_article().encode()

        def fake(args, **kwargs):
            if "--header" in args:
                self.assertIn('If-None-Match: "testing"', args)
                return subprocess.CompletedProcess([], 0, b"304\n\n\n", b"")
            Path(args[args.index("--output") + 1]).write_bytes(data)
            return subprocess.CompletedProcess([], 0, b'200\n\n"testing"\n', b"")

        with (
            tempfile.TemporaryDirectory() as tmp,
            patch("http_source.addresses", return_value="8.8.8.8"),
            patch("subprocess.run", side_effect=fake) as fetch,
        ):
            path = Path(tmp)
            self.assertEqual(Reader(path).read(NOTICE).sha256, digest(data))
            self.assertEqual(Reader(path).read(NOTICE).mode, "304")
            self.assertEqual(Reader(path, offline=True).read(NOTICE).body, data)
            self.assertEqual(fetch.call_count, 2)
            (path / digest(data)).write_bytes(b"wrong")
            with self.assertRaisesRegex(Unavailable, "校验"):
                Reader(path, offline=True).read(NOTICE)

    def test_discover_has_an_explicit_date_basis(self):
        raw = (
            LIST + f'<a href="../other/q.html">{TITLE}</a><a href="junk.html">工业产品抽检不合格公告</a>'
        )
        found, issues = discover(doc(raw, INDEX))
        self.assertEqual(issues, [])
        self.assertEqual(
            [(i["url"], i["listed"], i["date_basis"]) for i in found],
            [(NOTICE, "2026-12-10", "目录日期")],
        )
        result = discover(doc(f'<a href="{NOTICE}">{TITLE}</a>', INDEX))[0]
        self.assertEqual(result[0]["date_basis"], "路径线索")
        with self.assertRaises(Unavailable):
            discover(doc("<html>页面已迁移</html>", INDEX))

    def test_cdata_and_script_literals_only(self):
        col = "https://test.gov.cn/col/col300/index.html"
        raw = f'<html><script><record><![CDATA[<li><a href="/art/2026/1/2/art_300_123.html">{TITLE}</a></li>]]></record></script></html>'
        self.assertEqual(len(discover(doc(raw, col))[0]), 1)
        js = """<script>var hasFJ='<a href="./p.xlsx">附件：不合格名单.xlsx</a>'</script>
        <a onclick="downloadFj('附件.pdf','./q.pdf')">附件.pdf</a>
        <a onclick="downloadFj('附件.pdf',unknown)">不可处理</a>"""
        rows = article(doc(raw_article(js)), {})["attachments"]
        self.assertEqual({a["url"] for a in rows}, {INDEX + "p.xlsx", INDEX + "q.pdf"})

    def test_corrections_and_hints(self):
        links = (
            BUTTON
            + BUTTON
            + '<a href="pass.xlsx">合格信息</a><a href="method.doc">抽检依据及检验项目</a>'
        )
        links += (
            '<p>有关进货来源和供货单位，抽样编号 TEST202612100001</p><img src="./W020261204000000.jpg">'
        )
        n = article(doc(raw_article(links, TITLE + "核查处置更正")), {"listed": "2026-12-11"})
        self.assertEqual([a["ext"] for a in n["attachments"]], ["xlsx", "image"])
        self.assertTrue(any("更正" in x for x in n["flags"]))
        self.assertTrue(any("日期不同" in x for x in n["flags"]))
        self.assertEqual(n["published"], "2026-12-10")
        self.assertEqual(
            n["hints"],
            [dict(paragraph=2, cues=["供货单位", "抽样编号", "进货来源"], samples=["TEST202612100001"])],
        )
        self.assertNotIn("supplier", n)

    def test_not_a_publish_date(self):
        n = article(doc(raw_article("<p>购进日期为 2026-09-01</p>").replace(HEAD, "")), {})
        self.assertEqual(n["published"], "")
        self.assertIn("发布日期待核", n["flags"])
        self.assertEqual(parse_date("2026-02-30"), "")
        self.assertEqual(parse_date("2024年2月29日"), "2024-02-29")
        with self.assertRaises(Unavailable):
            article(doc("<html><h1>维护中</h1></html>"), {})


class CandidateRules(unittest.TestCase):
    def test_excel_sheet_scope_and_formulas(self):
        rows = dict(sheet_rows(workbook()))
        self.assertEqual(set(rows), {"混合抽检", "合格信息"})
        self.assertEqual(rows["混合抽检"][2][5], "2026-12-01")
        held = []
        data, counts = extract("混合抽检", rows["混合抽检"], "", held)
        self.assertEqual(counts, {"candidate": 2, "pass": 1, "hold": 2})
        self.assertEqual([i["row"] for i in held], [4, 5])
        self.assertEqual([i["row"] for i in data], [2, 6])
        self.assertEqual([i["sample"] for i in data], [ROW[1], ""])
        self.assertIn("编号为公式，留空核对", data[-1]["flags"])
        self.assertEqual(extract("合格信息", rows["合格信息"], "不合格名单")[0], [])
        self.assertEqual(data[0]["assays"], [["噻虫胺", "0.011mg/kg", "≤0.01mg/kg", ""]])
        self.assertEqual(data[0]["kind"], "批次")

    def test_no_guess_from_missing_columns(self):
        self.assertEqual(
            extract("混合抽检", [COLS[:6], ROW[:6]], "不合格名单"), ([], {"unknown_sheets": 1})
        )
        data, count = extract("结果", [COLS[:9], ROW[:9]], "混合抽检结果")
        self.assertEqual(data, [])
        self.assertEqual(count["hold"], 1)
        data, count = extract("不合格名单", [COLS[:9], ROW[:9]], "")
        self.assertEqual(count["candidate"], 1)
        self.assertEqual(data[0]["maker"], "测试标称甲厂")
        self.assertEqual(data[0]["supplier"], "")

    def test_hold_objections_pass_and_ambiguous_outcomes(self):
        lines = []
        for t in ("复检合格", "经核查为冒用", "提出异议", "已撤销", "更正", "待复核", "申诉"):
            lines.append([*ROW[:-1], t])
        for t in ("合格", "未发现不合格", "无不合格项目", "不合格项目：无", "疑似不合格", "待判定"):
            lines.append([*ROW[:9], t, ""])
        lines.extend(
            [ROW[:7] + [s, "", "", ""] for s in ["疑似不合格", "未发现不合格", "不合格项目：无"]]
        )
        held = []
        rows, counts = extract("不合格名单", [COLS, *lines], "", held)
        self.assertEqual(rows, [])
        self.assertEqual(counts, {"hold": len(lines)})
        self.assertEqual(len(held), len(lines))

    def test_mixed_micro_and_nutrient_lower_limits(self):
        for finding, reading, standard in [
            ("沙门氏菌", "检出；未检出；未检出", "n=3,c=0,m=0"),
            ("维生素B1", "未检出（定量限：0.10mg/100g）", "≥0.5mg/100g"),
            ("左旋肉碱║未检出g/每日║1-2g/每日", "", ""),
        ]:
            record = ROW[:6] + [finding, reading, standard]
            data, _ = extract("不合格信息", [COLS[:9], record], "")
            self.assertEqual(len(data), 1)
            self.assertEqual(data[0]["assays"][0][1], reading or "未检出g/每日")

    def test_names_and_roles(self):
        data, _ = extract("不合格名单", [COLS, [*ROW[:-1], "供货单位：测试甲配送部"]], "")
        self.assertEqual(data[0]["supplier"], "测试甲配送部")
        self.assertEqual(data[0]["evidence"], "原表明确标注")
        cols = COLS.copy()
        cols[4] = "食用农产品名称"
        data, _ = extract("不合格名单", [[*cols, "进货来源"], [*ROW, "甲地市场"]], "")
        self.assertEqual(data[0]["purchase_hint"], "甲地市场")
        self.assertFalse(data[0]["supplier"])
        self.assertIn("进货来源需核对主体", data[0]["flags"])
        data, _ = extract("结果", [[*cols, "供货者名称"], [*ROW, "测试甲配送部"]], "")
        self.assertEqual(data[0]["evidence"], "独立供货列")
        self.assertEqual(data[0]["supplier"], "测试甲配送部")
        data, _ = extract(
            "结果", [[*cols, "供货者名称"], [*ROW[:-1], "供货商：测试乙配送部", "测试甲配送部"]], ""
        )
        self.assertFalse(data[0]["supplier"])
        self.assertIn("供货方表述不唯一", data[0]["flags"])

    def test_do_not_reproduce_contact_or_oversized_field(self):
        rows, counts = extract("结果", [COLS, [*ROW[:-1], "测试电话 13800000000"]], "")
        self.assertEqual((rows, counts), ([], {"hold": 1}))
        with self.assertRaises(Unavailable):
            field("a" * 3500)
        out = io.BytesIO()
        with ZipFile(out, "w") as file:
            file.writestr("xl/vbaProject.bin", "")
        with self.assertRaises(Unavailable):
            list(sheet_rows(out.getvalue()))

    def test_date_role_and_multi_project(self):
        self.assertEqual(date_info("生产/购进日期", "购进日期：20261201"), ("2026-12-01", "购进"))
        self.assertEqual(date_info("生产/购进日期", "20261201"), ("2026-12-01", "批次"))
        self.assertEqual(date_info("购进日期", "2026/12/1"), ("2026-12-01", "购进"))
        self.assertEqual(date_info("生产日期", "AB123"), ("", ""))
        self.assertEqual(
            finding_parts("检项甲║0.3║≤0.1；检项乙‖1‖≤0.2")[0],
            [["检项甲", "0.3", "≤0.1", ""], ["检项乙", "1", "≤0.2", ""]],
        )
        self.assertTrue(finding_parts("检项甲、检项乙", "0.1", "≤0.01")[1])
        self.assertTrue(finding_parts("检项甲║限量未知")[1])


class MatchRules(unittest.TestCase):
    def setUp(self):
        self.old = dict(
            id="x",
            sample=ROW[1],
            merchant=ROW[3],
            item="木瓜",
            period="2026.12.01 批次",
            links=[NOTICE, ATTACHMENT],
            locator="Sheet1 第 2 行 · 序号 1",
        )
        self.catalog = Catalog({**EMPTY, "samples": [self.old]})

    def test_match_requires_more_than_company(self):
        for item, match in [
            (candidate(), "抽样编号"),
            (candidate(sample=""), "疑似同批"),
            (candidate(sample="", day="", number="12"), "未匹配"),
            (candidate(sample="", food="西瓜"), "未匹配"),
            (candidate(sample="", merchant="另外的门店"), "未匹配"),
        ]:
            self.catalog.classify(item)
            self.assertEqual(item["match"], match)
        collision = candidate(food="西瓜")
        self.catalog.classify(collision)
        self.assertTrue(any("抽样编号匹配" in s for s in collision["flags"]))
        self.assertTrue(compatible_food("木瓜 · 500g/袋", "木瓜"))
        self.assertFalse(compatible_food("木瓜 · 木瓜汁", "木瓜"))
        self.assertFalse(compatible_food("木瓜 · 200g/袋", "木瓜 · 500g/袋"))
        with self.assertRaises(ValueError):
            Catalog({**EMPTY, "samples": [self.old, dict(self.old, id="y")]})

    def test_only_collapse_identical_files_and_physical_rows(self):
        items = [candidate(), candidate(url=INDEX + "other.html"), candidate(row=3)]
        rows = reconcile(items, self.catalog, {})
        self.assertEqual(len(rows), 2)
        self.assertEqual(len(rows[0]["mentions"]), 2)
        self.assertTrue(all(any("重复编号" in s for s in i["flags"]) for i in rows))

    def test_rerun_and_changes(self):
        state = {}

        def revision(**kwargs):
            return reconcile([candidate(**kwargs)], self.catalog, state)[0]["revision"]

        self.assertEqual(revision(), "首次见到")
        self.assertEqual(revision(flags=["原附件有变化"]), "内容相同")
        self.assertEqual(revision(reading="0.14mg/kg"), "内容变化")
        self.assertEqual(revision(reading="0.14mg/kg"), "内容相同")


class OfflineRun(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.reader = Reader(self.root / "cache", offline=True)
        self.ledger = dict(rows={}, pages={}, files={})
        self.feeds = {"demo": dict(name="测试栏目", url=INDEX)}
        self.seed(INDEX, LIST.encode())
        self.seed(NOTICE, raw_article().encode())

    def seed(self, url, body):
        path = self.reader.root
        (path / digest(body)).write_bytes(body)
        (path / (digest(url.encode()) + ".json")).write_text(
            json.dumps(dict(url=url, digest=digest(body)))
        )

    def execute(self, first="2026-12-01"):
        with (
            patch("socket.getaddrinfo", side_effect=AssertionError("offline attempted DNS")),
            redirect_stderr(io.StringIO()),
            redirect_stdout(io.StringIO()),
        ):
            result = scan(
                self.reader, Catalog(EMPTY), self.feeds, [], first, "2026-12-18", 12, self.ledger
            )
            path = write_run(self.root, result)
        return result, path

    def test_missing_attachment_is_an_explicit_gap(self):
        report, _ = self.execute()
        self.assertEqual(report["summary"]["errors"], 1)
        self.assertEqual(report["errors"][0]["stage"], "附件")
        self.assertEqual(self.ledger["files"], {})
        self.assertEqual(report["summary"]["unique_rows"], 0)
        report, _ = self.execute("2026-12-11")
        self.assertEqual(report["summary"]["errors"], 0)
        self.assertEqual(report["summary"]["notices"], 0)

    def test_readonly_pipeline_and_outputs(self):
        self.seed(ATTACHMENT, workbook())
        report, folder = self.execute()
        self.assertEqual(report["summary"]["unique_rows"], 2)
        self.assertEqual(report["summary"]["first_seen"], 2)
        self.assertEqual(report["summary"]["passes"], 1)
        self.assertEqual(report["summary"]["holds"], 2)
        self.assertEqual(report["summary"]["errors"], 0)
        snapshot = (folder / "run.json").read_bytes()
        self.assertEqual(len(list(folder.glob("*.csv"))), 7)
        for file in folder.glob("*.csv"):
            with file.open(encoding="utf-8-sig", newline="") as f:
                data = list(csv.reader(f))
                self.assertTrue(data)
                self.assertTrue(all(len(row) == len(data[0]) for row in data))
        rep2, second = self.execute()
        self.assertNotEqual(folder, second)
        self.assertEqual(rep2["summary"]["first_seen"], 0)
        self.assertEqual(rep2["summary"]["changed_notices"], 0)
        self.assertEqual(rep2["summary"]["changed_files"], 0)
        self.seed(NOTICE, raw_article(title=TITLE + "更正").encode())
        self.seed(ATTACHMENT, b"\xff\xd8\xff" + bytes(130))
        rep3, _ = self.execute()
        self.assertEqual(rep3["summary"]["changed_notices"], 1)
        self.assertEqual(rep3["summary"]["changed_files"], 1)
        self.assertEqual(rep3["summary"]["manual_files"], 1)
        self.assertEqual(rep3["summary"]["unique_rows"], 0)
        self.assertEqual((folder / "run.json").read_bytes(), snapshot)

    def test_spreadsheet_literal(self):
        for value in ["=1+2", " +1", "\t@a", "-5", "＝7", "@foo", ["\u200b-1", "b"]]:
            self.assertTrue(literal(value).startswith("'"))
        self.assertEqual(literal("中文，保留"), "中文，保留")


if __name__ == "__main__":
    unittest.main()
