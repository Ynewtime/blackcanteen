"""Protect boundaries between labels, suppliers, date roles and manual scan aids."""

import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from http_source import Document
from locate import index_row
from refresh import get_item
from replay import compare, records
from tables import extract
from test_refresh import ATTACHMENT, COLS, NOTICE, ROW, candidate


class Review(unittest.TestCase):
    def test_multiple_roles_in_producer_field(self):
        for statement in (
            "生产商：测试标称甲厂；委托商：示例委托方",
            "销售方：示例销售部；生产商：测试标称甲厂",
            "生产商：测试标称甲厂；经销商：示例经销部",
        ):
            result, _ = extract("结果", [COLS, ROW[:2] + [statement] + ROW[3:]], "")
            self.assertEqual(result[0]["maker_statement"], statement)
            self.assertEqual(result[0]["maker"], ROW[2])
            self.assertFalse(result[0]["supplier"])
            self.assertTrue(result[0]["flags"])
        for statement in ["委托商：示例委托方", "生产商：厂家一；生产商：厂家二"]:
            result, _ = extract("结果", [COLS, ROW[:2] + [statement] + ROW[3:]], "")
            self.assertFalse(result[0]["maker"])
            self.assertFalse(result[0]["supplier"])

    def test_supply_chain_name_is_not_a_sale(self):
        producer = "示例供应链食品公司"
        data, _ = extract("结果", [COLS, ROW[:2] + [producer] + ROW[3:]], "")
        self.assertEqual(data[0]["maker"], producer)
        self.assertEqual(data[0]["supplier"], "")

    def test_contradiction_preserves_original_date_and_flags_it(self):
        header = COLS.copy()
        header[5] = "生产日期"
        data, _ = extract("结果", [header, ROW[:5] + ["购进日期：2026/12/1"] + ROW[6:]], "")
        self.assertEqual(data[0]["date_header"], "生产日期")
        self.assertEqual(data[0]["date_text"], "购进日期：2026/12/1")
        self.assertTrue(any("口径不同" in f for f in data[0]["flags"]))
        self.assertFalse(data[0]["supplier"])

    def test_replay_scope_and_compatibility(self):
        row = [
            "test",
            0,
            "Sheet1 第 2 行 · 序号 1",
            "",
            "u",
            "d",
            "label",
            "2026-12-01",
            "批次",
            ROW[4],
            "",
            "",
            ROW[1],
        ]
        data = dict(
            up={"u": [ROW[2]]},
            down={"d": [ROW[3]]},
            sources=[["", "", "", NOTICE, ATTACHMENT, ""]],
            rows=[row, row[:6] + ["case"] + row[7:], row[:2] + ["第 1 页 · 序号 1"] + row[3:]],
        )
        entries = list(records(data))
        self.assertEqual(len(entries), 1)
        record = entries[0]
        self.assertEqual(compare(record, candidate()), ([], []))
        self.assertTrue(compare(record, None)[0])
        self.assertTrue(compare(record, candidate(merchant="不同的受检方"))[0])
        self.assertTrue(compare(record, candidate(supplier="示例配送部"))[0])
        self.assertTrue(compare(record, candidate(kind="购进"))[1])
        self.assertTrue(compare(record, candidate(sample="", flags=["编号为公式，留空核对"]))[1])

    def test_image_opt_in_and_no_candidates(self):
        class Images:
            count = 0

            def read(self, url, sheet=False):
                self.count += 1
                return Document(url, b"\xff\xd8\xff" + bytes(160), "测试")

        reader = Images()
        state = {}
        ref = {"url": ATTACHMENT, "ext": "image"}
        self.assertEqual(get_item(reader, state, {}, ref), [])
        self.assertEqual(reader.count, 0)
        self.assertEqual(get_item(reader, state, {}, ref, True), [])
        self.assertEqual(reader.count, 1)
        self.assertEqual(ref["sha256"], state[ATTACHMENT])
        self.assertTrue(ref["manual"])

    def test_locate_only_reports_pages(self):
        with TemporaryDirectory() as root:
            root = Path(root)
            folder = root / "ocr"
            folder.mkdir()
            ref = dict(sha256="a" * 64, caption="图片附件", notice=NOTICE, url=ATTACHMENT)
            self.assertNotIn("hits", index_row(root, ref))
            path = folder / (ref["sha256"] + ".json")
            page = dict(page=1, hits=2, other=0, recognizedBlocks=20)
            second = dict(page=2, hits=0, other=1, recognizedBlocks=4)
            path.write_text(json.dumps(dict(sha256=ref["sha256"], pages=[page, second])))
            row = index_row(root, ref)
            self.assertEqual((row["hits"], row["other"], row["sparse"]), ([1], [2], [2]))
            self.assertNotIn("merchant", row)
            self.assertNotIn("food", row)
            path.write_text(json.dumps(dict(sha256=ref["sha256"], pages=[second])))
            with self.assertRaises(ValueError):
                index_row(root, ref)


class ReviewDiff(unittest.TestCase):
    def test_assays_are_compared_independently(self):
        from reconcile import compare_assays

        old = [dict(assay=["甲", "1.5µg/kg", "≤1μg/kg"]), dict(assay=["乙", "2", "1", "0.8"])]
        current = [["乙", "2", "1", "0.8"], ["甲", "1.5μg/kg", "≤1μg/kg", ""]]
        self.assertEqual(compare_assays(current, old), ("已列检验字段相同", []))
        diff = compare_assays([["乙", "2", "0.8", "1"], ["甲", "15μg/kg", "≤1μg/kg"]], old)[1]
        self.assertEqual(len(diff), 3)
        self.assertIn("标准", diff[0])
        self.assertIn("明示", diff[1])
        self.assertIn("检验结果", diff[2])
        self.assertTrue(compare_assays(current[:1], old)[1])
        self.assertEqual(compare_assays([], old), ("未拆分或无逐项记录", []))
        self.assertEqual(compare_assays(current + current, old), ("未拆分或无逐项记录", []))
        self.assertTrue(compare_assays([["甲", "1×10³"]], [{"assay": ["甲", "1×103"]}])[1])
        self.assertTrue(compare_assays([["甲", "1.5mg/kg"]], [old[0]])[1])
        self.assertIn("未列实测", compare_assays([["甲"]], [dict(assay=["甲"])])[0])

    def test_conflicting_or_multiple_identifiers_do_not_inherit_results(self):
        from reconcile import Catalog
        from test_refresh import EMPTY

        old = dict(
            id="x",
            sample=ROW[1],
            merchant=ROW[3],
            item="木瓜",
            period="2026.12.01 批次",
            links=[NOTICE],
            locator="Sheet1 第 2 行 · 序号 1",
            items=[dict(assay=["噻虫胺", "0.14mg/kg", "≤0.01mg/kg"])],
        )
        cat = Catalog({**EMPTY, "samples": [old]})
        reading = candidate()
        cat.classify(reading)
        self.assertTrue(reading["assay_differences"])
        self.assertTrue(any("检验信息" in flag for flag in reading["flags"]))
        other = candidate(merchant="其他示例商店")
        cat.classify(other)
        self.assertFalse(other["assay_check"])
        ambiguous = Catalog({**EMPTY, "samples": [old, dict(old, id="y", sample="")]})
        match = candidate()
        ambiguous.classify(match)
        self.assertFalse(match["assay_check"])
        self.assertEqual(match["existing"], ["x", "y"])
