"""Synthetic hosted-runner handoff, publisher outages and local replay checks."""

import json
import subprocess
import tempfile
import unittest
from copy import deepcopy
from io import BytesIO
from pathlib import Path
from unittest.mock import Mock, patch
from urllib.parse import urlsplit

from openpyxl import Workbook

from assistance import CODES, MAX_BYTES, accept, combine, offer
from http_source import Reader, Unavailable, digest, resolve_directory, timeout_stage
from inline_tables import YUEYANG_HEADER, YUEYANG_TITLE, inline_tables
from national import repair_partial, retry_codes, retry_directories
from pages import article_path, discover
from public_report import coverage_delta, coverage_notes, projection
from reconcile import Catalog
from refresh import FEEDS, scan
from tables import PRODUCE_HEADER, PROJECT_HEADER, extract, project_identities, sheet_rows
from test_refresh import EMPTY, TITLE, doc

WINDOW = dict(first="2026-12-05", last="2026-12-19", pages=2, limit=24)


def empty():
    return dict(
        scanned_at="2026-12-19T12:00:00+08:00",
        offline=False,
        feeds=[],
        notices=[],
        candidates=[],
        errors=[],
    )


class Handoff(unittest.TestCase):
    def setUp(self):
        hidden = "private-unit.invalid"
        self.hidden = hidden
        self.report = empty()
        self.report["feeds"].append(
            dict(
                code="gd-ssl",
                found=1,
                selected=1,
                pages_read=2,
                latest="2026-12-17",
                issues=[hidden],
                skipped=0,
            )
        )
        self.report["notices"].append(
            dict(
                feed="gd-ssl",
                url=hidden,
                title=hidden,
                flags=["更正或撤回"],
                kind="核查处置",
                content_sha256="a" * 64,
                attachments=[
                    dict(
                        url=hidden + "1",
                        sha256="b" * 64,
                        counts=dict(hold=1, **{"pass": 3}),
                        manual=[hidden],
                    )
                ],
            )
        )
        self.report["candidates"].append(
            dict(merchant=hidden, url=hidden, existing=[], queue="重新复核")
        )

    def test_summary_equivalent_to_one_runner(self):
        value = offer(self.report, WINDOW)
        self.assertNotIn(self.hidden, value)
        self.assertNotIn("https", value)
        self.assertNotIn("\n", value)
        rows = accept(value, WINDOW)
        self.assertEqual(list(rows), ["gd-ssl"])
        baseline = {digest((self.hidden + "1").encode()): "c" * 64}
        mixed = projection(empty(), WINDOW, baseline, assisted=rows)
        self.assertEqual(mixed["counts"]["assisted_notices"], 1)
        self.assertEqual(mixed["counts"]["first_seen"], 1)
        self.assertEqual(mixed["counts"]["changes"], 1)
        original = projection(self.report, WINDOW, baseline)
        self.assertEqual(mixed["fingerprints"], original["fingerprints"])
        for k, v in original["counts"].items():
            if not k.startswith("assisted"):
                self.assertEqual(mixed["counts"][k], v, k)
        with self.assertRaises(ValueError):
            projection(self.report, WINDOW, assisted=rows)

    def test_failed_truncated_and_offline_feeds_return_to_primary(self):
        for field, value in (("skipped", 1), ("pages_read", 0), ("pages_read", 3), ("code", "bj")):
            partial = deepcopy(self.report)
            partial["feeds"][0][field] = value
            self.assertFalse(accept(offer(partial, WINDOW), WINDOW))
        for change in (
            dict(offline=True),
            dict(errors=[dict(feed="gd-ssl", message="HTTP 403", stage="公告")]),
            dict(errors=[dict(feed="gd-ssl", message="curl 60", stage="公告")]),
        ):
            self.assertFalse(accept(offer(self.report | change, WINDOW), WINDOW))
        for code in CODES:
            host = urlsplit(FEEDS[code]["url"]).hostname
            self.assertTrue(
                {c for c, f in FEEDS.items() if urlsplit(f["url"]).hostname == host} <= set(CODES)
            )

    def test_reject_malformed_or_mismatched_job_output(self):
        raw = offer(self.report, WINDOW)
        for bad in (
            "",
            "x" * (MAX_BYTES + 1),
            "[]",
            "null",
            raw.replace("gd-ssl", "bj"),
            raw.replace("2026-12-05", "2026-12-04"),
            raw.replace("a" * 64, "https://unit.invalid/"),
        ):
            self.assertEqual(accept(bad, WINDOW), {})
        for patch_row in (
            dict(flags=["unsafe"]),
            dict(url="unexpected"),
            dict(latest=5),
            dict(entries=[]),
            dict(metrics={"found": 1}),
            dict(metrics={"manual": True}),
        ):
            packet = json.loads(raw)
            packet["rows"]["gd-ssl"].update(patch_row)
            self.assertEqual(accept(json.dumps(packet), WINDOW), {})

    def test_user_limit_does_not_discard_an_otherwise_complete_feed(self):
        feed = self.report["feeds"][0]
        feed.update(found=7, selected=6, skipped=1, issues=["达到单栏目条数上限"])
        limited = WINDOW | {"limit": 6}
        self.assertFalse(accept(offer(self.report, WINDOW), WINDOW))
        result = accept(offer(self.report, limited), limited)
        self.assertEqual(result["gd-ssl"]["flags"], ["条数受限"])
        self.assertEqual(projection(empty(), limited, assisted=result)["counts"]["skipped"], 1)
        for invalid in (dict(found=6), dict(issues=[]), dict(skipped=0), dict(selected=5)):
            other = deepcopy(self.report)
            other["feeds"][0].update(invalid)
            self.assertFalse(accept(offer(other, limited), limited))

    def test_only_transient_errors_go_to_backup(self):
        failures = [
            ("gd-hm", "curl 28"),
            ("gd-fg", "同站连续连接超时，暂缓访问"),
            ("hl-jms", "域名解析失败"),
            ("sd-xha", "HTTP 420"),
            ("hb-tm", "curl 60"),
            ("gd-hj", "HTTP 502"),
            ("gd-hj", "HTTP 403"),
            ("bj", "curl 28"),
        ]
        report = dict(errors=[dict(feed=c, message=m, stage="目录") for c, m in failures])
        self.assertEqual(set(retry_codes(report)), {"gd-hm", "gd-fg", "hl-jms"})

    def test_handoff_union_is_idempotent_and_missing_jobs_are_safe(self):
        arm = offer(self.report, WINDOW)
        backup = arm.replace("gd-ssl", "gd-hm").replace("a" * 64, "f" * 64)
        self.assertEqual(set(combine(arm, backup, WINDOW)), {"gd-ssl", "gd-hm"})
        self.assertEqual(combine(arm, arm, WINDOW), accept(arm, WINDOW))
        self.assertEqual(combine(arm, "", WINDOW), accept(arm, WINDOW))
        self.assertEqual(combine("invalid", backup, WINDOW), accept(backup, WINDOW))
        self.assertEqual(combine("invalid", "", WINDOW), {})

    def test_partial_is_kept_only_if_primary_cannot_read_directory(self):
        clean = offer(self.report, WINDOW)
        damaged = empty()
        damaged["feeds"] = deepcopy(self.report["feeds"])
        damaged["errors"] = [dict(feed="gd-ssl", stage="公告", message="下载失败（curl 28，传输超时）")]
        partial = offer(damaged, WINDOW)
        for left, right in [(clean, partial), (partial, clean)]:
            self.assertEqual(combine(left, right, WINDOW), accept(clean, WINDOW))
        failed = empty()
        failed["feeds"] = [damaged["feeds"][0] | dict(pages_read=0, selected=0, found=0)]
        failed["errors"] = [dict(feed="gd-ssl", stage="目录", message="域名解析失败")]
        fallback = accept(partial, WINDOW)
        p = projection(failed, WINDOW, assisted=fallback)
        self.assertEqual(p["counts"]["assisted_partial"], 1)
        self.assertEqual(p["counts"]["errors"], 1)
        self.assertEqual(p["counts"]["read"], 1)
        self.assertEqual(p["counts"]["notices"], 0)
        self.assertEqual(p["feeds"][0]["status"], "部分异常")
        q = projection(self.report, WINDOW, assisted=fallback)
        self.assertEqual(q["counts"]["notices"], 1)
        self.assertEqual(q["counts"]["assisted"], 0)
        self.assertEqual(q["counts"]["errors"], 0)
        self.assertEqual(accept(partial.replace("curl 28", "HTTP 403"), WINDOW), {})
        self.assertEqual(accept(partial.replace('"errors":1', '"errors":0'), WINDOW), {})

    def test_identical_scope_is_distinct_from_new_channels(self):
        def feed(c, p):
            return dict(code=c, url=FEEDS[c]["url"], pages_read=p, notices=2 if p else 0, flags="")

        old = [feed("bj", 0), feed("gd-hm", 1), feed("sd-xha", 1) | dict(url="unsafe")]
        current = [feed("bj", 1), feed("gd-hm", 0), feed("sd-xha", 1), feed("gd-ssl", 1)]
        delta = coverage_delta(old, current)
        self.assertEqual(
            delta,
            dict(
                common=2,
                before=1,
                after=1,
                regained=["bj"],
                lost=["gd-hm"],
                added=2,
                added_read=2,
                added_notices=4,
            ),
        )
        self.assertNotIn("unsafe", str(coverage_notes(dict(coverage_delta=delta, feeds=current))))
        self.assertIsNone(coverage_delta(old + [old[0]], current))
        self.assertIsNone(coverage_delta([dict(code=["bj"])], current))


class Connectivity(unittest.TestCase):
    def test_cert_failure_and_denials_are_not_retried(self):
        for exitcode, status, failure in [
            (60, "000", "curl 60"),
            (0, "403", "HTTP 403"),
            (0, "420", "HTTP 420"),
        ]:
            response = subprocess.CompletedProcess([], exitcode, status.encode())
            with (
                tempfile.TemporaryDirectory() as tmp,
                patch("http_source.addresses", return_value="1.1.1.1"),
                patch("http_source.subprocess.run", return_value=response) as run,
                self.assertRaisesRegex(Unavailable, failure),
            ):
                Reader(Path(tmp), feeds=FEEDS).read(FEEDS["bj"]["url"])
            self.assertEqual(run.call_count, 1)

    def test_resolver_used_only_after_local_dns_failure_on_two_registered_hosts(self):
        with (
            tempfile.TemporaryDirectory() as tmp,
            patch("http_source.resolve_directory", return_value="8.8.8.8") as dns,
        ):
            reader = Reader(Path(tmp), feeds=FEEDS, secondary_dns=True)
            host = "www.dg.gov.cn"
            with patch("http_source.addresses", return_value="1.1.1.1"):
                self.assertEqual(reader.resolve(host), "1.1.1.1")
            with (
                patch("http_source.addresses", side_effect=Unavailable("地址不属于公网")),
                self.assertRaises(Unavailable),
            ):
                reader.resolve(host)
            with patch("http_source.addresses", side_effect=Unavailable("域名解析失败")):
                for r, h in [
                    (reader, "test.gov.cn"),
                    (Reader(Path(tmp), feeds=FEEDS), host),
                    (Reader(Path(tmp), secondary_dns=True), host),
                ]:
                    with self.assertRaises(Unavailable):
                        r.resolve(h)
                dns.assert_not_called()
                self.assertEqual(reader.resolve(host), "8.8.8.8")
                self.assertEqual(reader.resolve(host), "8.8.8.8")
                dns.assert_called_once_with(host)

    def test_only_matching_public_dns_answers(self):
        host = "ssl.dg.gov.cn"
        q = dict(name=host + ".", type=1)
        base = dict(Status=0, Question=q, Answer=[dict(q, data="8.8.8.8")])

        def resolve(data):
            response = subprocess.CompletedProcess([], 0, json.dumps(data).encode())
            with patch("http_source.subprocess.run", return_value=response):
                return resolve_directory(host)

        self.assertEqual(resolve(base), "8.8.8.8")
        for bad in (
            dict(TC=True),
            dict(Status=2),
            dict(Question={}),
            dict(Answer=[]),
            dict(Answer=[dict(q, data="8.8.8.8", name="wrong.gov.cn")]),
            *(
                dict(Answer=base["Answer"] + [dict(q, data=ip)])
                for ip in ("169.254.169.254", "127.0.0.1", "198.18.0.1", "224.0.0.1", "10.0.0.1")
            ),
        ):
            with self.assertRaises(Unavailable):
                resolve(base | bad)
        with patch("http_source.subprocess.run") as fetch, self.assertRaises(Unavailable):
            resolve_directory("test.gov.cn")
        fetch.assert_not_called()

    def test_timeout_phases(self):
        for timing, result in [
            ("0 0 0", "TCP 连接超时"),
            ("0.1 0 0", "TLS 握手超时"),
            ("0.1 0.2 0", "等待响应超时"),
            ("0.1 0.2 0.3", "传输超时"),
            ("unknown", ""),
        ]:
            self.assertEqual(timeout_stage(timing), result)

    def test_partial_repairs_preserve_successful_documents(self):
        reader = Mock()
        saved = dict(feeds=[dict(code="bj", pages_read=1)], notices=[dict(url="one")], errors=[])
        partial = saved | dict(errors=[dict(stage="公告", feed="bj", message="curl 28")])
        visit = Mock(return_value=saved | dict(notices=[dict(url="two")]))
        self.assertIs(repair_partial(partial, reader, visit), partial)
        visit.return_value = deepcopy(saved)
        visit.return_value["notices"].append(dict(url="two"))
        result = repair_partial(partial, reader, visit)
        self.assertTrue(result["feeds"][0]["repaired"])
        self.assertEqual(len(result["notices"]), 2)
        for reason in ("HTTP 403", "HTTP 420", "curl 60", "目录未识别到公告"):
            blocked = saved | dict(errors=[dict(stage="目录", feed="bj", message=reason)])
            visit.reset_mock()
            self.assertIs(repair_partial(blocked, reader, visit), blocked)
            visit.assert_not_called()

    def test_skip_only_after_two_connection_failures_and_revisit_after_recovery(self):
        feeds = {k: FEEDS[k] for k in ("cq", "cq-bb", "cq-bn", "cq-yc")}
        reader = Mock(offline=False)
        reader.read.side_effect = Unavailable("下载失败（curl 28，TCP 连接超时）")

        def run(reader, group, defer):
            return scan(
                reader,
                Catalog(EMPTY),
                group,
                [],
                "2026-12-05",
                "2026-12-19",
                24,
                dict(pages={}, files={}, rows={}),
                partial=True,
                defer_outages=defer,
            )

        report = run(reader, feeds, True)
        self.assertEqual(reader.read.call_count, 2)
        self.assertEqual(projection(report, WINDOW)["counts"]["read"], 0)
        self.assertEqual(len(report["errors"]), 4)
        back = Mock(offline=False)
        back.read.side_effect = lambda u: doc(f'<li><a href="older.html">{TITLE}</a>2026-10-11</li>', u)
        retry_directories(report, lambda group, retry: run(back, group, False), feeds)
        self.assertEqual(back.read.call_count, 4)
        self.assertEqual(projection(report, WINDOW)["counts"]["recovered"], 4)
        self.assertFalse(report["errors"])
        for message in ("下载失败（curl 28，等待响应超时）", "响应异常（HTTP 403）"):
            reader.reset_mock()
            reader.read.side_effect = Unavailable(message)
            run(reader, feeds, True)
            self.assertEqual(reader.read.call_count, 4)


class NewDirectories(unittest.TestCase):
    def test_shenzhen_produce_does_not_repeat_general_inspections(self):
        value = (
            '<li><a href="content/post_1.html">某市食用农产品质量安全监督抽检结果</a>2026-12-07</li>'
            f'<li><a href="content/post_2.html">{TITLE}</a>2026-12-06</li>'
        )
        for page in ("", "index_2.html"):
            rows, _ = discover(doc(value, FEEDS["sz-agri"]["url"] + page))
            self.assertEqual([row["listed"] for row in rows], ["2026-12-07"])
        self.assertEqual(len(discover(doc(value, FEEDS["sz"]["url"]))[0]), 2)

    def test_dongguan_topic_and_date_are_bound_to_the_current_item(self):
        value = (
            '<div class="sjtp"><a href="content/post_1.html"></a>'
            f'<div class="tt"><a href="content/post_1.html">{TITLE}</a></div>'
            '<span class="time">2026-12-02</span><a href="index.html">通知公告</a></div>'
            '<div class="sjtp"><div class="tt"><a href="content/post_2.html">某区纺织用品抽检公告通报</a>'
            '</div><span class="time">2026-12-05</span></div>'
        )
        hits, _ = discover(doc(value, FEEDS["gd-hj"]["url"]))
        self.assertEqual([i["listed"] for i in hits], ["2026-12-02"])
        value = f'<div class="list_div"><a href="content/post_3.html">{TITLE}</a><div>发布时间：2026-12-06</div></div>'
        for code in ("gd-hm", "gd-st"):
            hits, _ = discover(doc(value, FEEDS[code]["url"]))
            self.assertEqual(hits[0]["listed"], "2026-12-06")

    def test_numbered_subdirectory_on_one_publisher_only(self):
        base = FEEDS["nm-xlh"]["url"]
        path = "2026121812174912325/index.html"
        self.assertTrue(article_path(base, base + path))
        self.assertFalse(article_path(base, base + "other/" + path))
        self.assertFalse(article_path(base, base + "202612/index.html"))
        self.assertFalse(article_path(base, base + path + "?id=4"))

    def test_qianjiang_full_disclosure_tree_is_scoped(self):
        directory = FEEDS["hb-qj"]["url"]
        u = directory.replace(".cn/", ".cn/xxgk/xxgkml/szfbmxxgkml/") + "202612/t20261219_123456.html"
        self.assertTrue(article_path(directory, u))
        self.assertTrue(article_path(directory + "index_1.html", u))
        for changed in (u.replace("jdjc/", "other/"), u.replace("www.", "wrong."), u + "?id=1"):
            self.assertFalse(article_path(directory, changed))

    def test_publication_date_beats_period_in_title_and_excludes_query_portal(self):
        value = (
            '<li><a href="content/post_123.html">某区2024年1-6月食品抽检结果汇总表</a>'
            '<span class="time">2024-07-22</span></li>'
            '<a href="https://elsewhere.invalid/">食品安全监督抽检（合格产品）结果信息查询</a>'
        )
        hits, issues = discover(doc(value, FEEDS["gd-lw"]["url"]))
        self.assertEqual([i["listed"] for i in hits], ["2024-07-22"])
        self.assertFalse(issues)


class OfficialTables(unittest.TestCase):
    def test_strict_produce_test_names_and_no_invented_measurements(self):
        def sample(verdict):
            return ["1", "AB000010", "样品商户", "", "芹菜", "", "", "", "", "2026-12-02", verdict, ""]

        rows = [list(PRODUCE_HEADER), sample("合格"), sample("不合格【甲项目；乙项目】")]
        for bad in (
            "未发现不合格【甲项目】",
            "不合格【未检出】",
            "不合格【甲项目】复检合格",
            "不合格【】",
            "不合格【甲；甲】",
            "不合格【待核】",
            "不合格【项目；】",
        ):
            rows.append(sample(bad))
        candidates, counts = extract("附表", rows, "")
        self.assertEqual(counts.get("pass"), 1)
        self.assertEqual(len(candidates), 1)
        candidate = candidates[0]
        self.assertEqual(candidate["assays"], [["甲项目", "", "", ""], ["乙项目", "", "", ""]])
        self.assertEqual((candidate["row"], candidate["kind"]), (3, "批次"))
        rows[0][3] = "其他地址"
        self.assertFalse(extract("附表", rows, "")[0])

    def test_captioned_table_keeps_physical_rows_and_standard_before_measurement(self):
        def tr(data):
            return "<tr>" + "".join("<td>" + s + "</td>" for s in data) + "</tr>"

        info = "监督抽检2批次。经检验，合格样品1批次，不合格样品1批次"
        lead = "".join(
            f'<tr><td colspan="13">{v}</td></tr>' for v in (YUEYANG_TITLE, info, YUEYANG_TITLE)
        )
        data = [
            "1",
            "A12345678",
            "B12345678",
            "测试商户",
            "",
            "",
            "",
            "萝卜",
            "2026-12-03",
            "2026-11-30",
            "甲项目",
        ]
        html = (
            "<table>"
            + lead
            + tr(YUEYANG_HEADER)
            + tr(data + ["合格", ""])
            + tr(["2", "A12345679"] + data[2:] + ["不合格", "甲项目║≤1mg/kg║1.2mg/kg"])
            + "</table>"
        )
        out = inline_tables(html.encode())
        self.assertEqual(out["counts"], {"candidate": 1, "pass": 1})
        row = out["candidates"][0]
        self.assertEqual((row["row"], row["day"], row["kind"]), (6, "2026-12-03", "抽样"))
        self.assertEqual(row["assays"], [["甲项目", "1.2mg/kg", "≤1mg/kg", ""]])
        for before, after in (
            ("≤1mg/kg║1.2mg/kg", "1.2mg/kg║≤1mg/kg"),
            ("≤1mg/kg║1.2mg/kg", "≤1mg/kg║1.2g/kg"),
            ('colspan="13"', 'colspan="10"'),
            ("合格样品1批次", "合格样品3批次"),
            (">不合格<", ">合格<"),
            (">2<", ">1<"),
            (">甲项目║", ' rowspan="2">甲项目║'),
        ):
            broken = inline_tables(html.replace(before, after, 1).encode())
            self.assertFalse(broken["candidates"])
            self.assertTrue(broken["manual"])

    def test_zengcheng_verdict_does_not_turn_passes_into_holds(self):
        rows = [
            ["被抽样单位", "产品名称", "不合格项目", "综合判定"],
            ["样例商家", "样品甲", "项目甲", "不合格"],
            ["样例商家", "样品乙", "", "合格"],
            ["样例商家", "样品丙", "项目乙", "合格"],
        ]
        found, counts = extract("Sheet1", rows, "抽检信息")
        self.assertEqual(counts, dict(hold=1, candidate=1, **{"pass": 1}))
        self.assertEqual(found[0]["food"], "样品甲")

    def matrix(self, *, labelled=True, complete=True):
        book = Workbook()
        sheet = book.active
        labels = ["限值/标准值（含单位）", "检出值（含单位）"] if labelled else ["", ""]
        sheet.append([*PROJECT_HEADER, *labels])
        sheet.append(
            [
                1,
                "样例生产者",
                "",
                "样例被抽样单位",
                "",
                "食品甲",
                "",
                "2026-12-06",
                "",
                "",
                "",
                "项目甲",
                "合格",
                "1",
                "0.1",
            ]
        )
        sheet.append([""] * 11 + ["项目乙", "不合格", "0.1", "0.6"])
        sheet.append([""] * 11 + ["项目丙", "未判定", "0.2", "0.9"])
        for col in range(1, 12 if complete else 11):
            sheet.merge_cells(start_row=2, end_row=4, start_column=col, end_column=col)
        data = BytesIO()
        book.save(data)
        book.close()
        name, rows = next(sheet_rows(data.getvalue()))
        return extract(name, rows, "食品监督抽检结果")

    def test_project_uses_only_the_conclusion_on_the_same_line(self):
        found, counts = self.matrix()
        self.assertEqual(counts, {"hold": 1, "pass": 1, "candidate": 1})
        self.assertEqual(found[0]["row"], 3)
        self.assertEqual(found[0]["number"], "1")
        self.assertEqual(found[0]["assays"], [["项目乙", "0.6", "0.1", ""]])
        found, _ = self.matrix(labelled=False)
        self.assertEqual(found[0]["assays"], [["项目乙", "", "", ""]])
        self.assertTrue(any("表头不全" in f for f in found[0]["flags"]))

    def test_no_inference_from_neighbor_or_inconsistent_blocks(self):
        self.assertFalse(self.matrix(complete=False)[0])
        rows = [
            list(PROJECT_HEADER),
            ["1", "", "", "甲商家", "", "商品甲"] + [""] * 7,
            ["", "", "", "乙商家"] + [""] * 7 + ["项目乙", "不合格"],
        ]
        spans = [f"{col}2:{col}3" for col in "ABCDEFGHIJK"]
        project_identities(rows, spans)
        self.assertFalse(rows[2][5])
        rows[2][3] = ""
        for invalid in ([], spans + ["B2:C3"], spans + ["A1:A2"], spans + ["A2:A3"]):
            project_identities(rows, invalid)
            self.assertFalse(rows[2][5])

    def test_reading_and_verdict_have_different_columns(self):
        rows = [
            ["被采样单位", "产品名称", "不合格项目", "标准值", "检验值", "检验结果"],
            ["样例单位", "商品甲", "项目甲", "≤10", "107", "不合格"],
            ["样例单位", "商品乙", "", "≤10", "8", "合格"],
        ]
        result, counts = extract("Sheet1", rows, "不合格抽检表")
        self.assertEqual(counts, {"pass": 1, "candidate": 1})
        self.assertEqual(result[0]["assays"], [["项目甲", "107", "≤10", ""]])
