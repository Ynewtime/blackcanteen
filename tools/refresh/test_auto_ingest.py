"""Unit tests for deterministic auto-ingestion and verification status workflow."""

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from auto_ingest import ingest_run, is_eligible, normalize_assays, verify_auto_rows


def sample_notice(url="https://amr.example.gov.cn/202612/t20261220_1.htm", flags=None):
    return {
        "feed": "sd-linyi",
        "published": "2026-12-20",
        "title": "临沂市市场监督管理局关于食品抽检不合格情况的通告",
        "url": url,
        "flags": flags or [],
        "attachments": [
            {
                "url": "https://amr.example.gov.cn/202612/fail.xlsx",
                "caption": "食品抽检不合格产品信息.xlsx",
            }
        ],
    }


def sample_cand(**overrides):
    base = {
        "id": "abc123",
        "queue": "核实标称",
        "revision": "首次见到",
        "existing": [],
        "flags": [],
        "merchant": "临沂市兰山区好又多生鲜超市",
        "food": "黑芝麻月饼",
        "maker": "山东祥瑞食品有限公司",
        "supplier": "",
        "evidence": "",
        "day": "2026-11-10",
        "kind": "生产",
        "finding": "脱氢乙酸及其钠盐",
        "assays": [["脱氢乙酸及其钠盐 g/kg", "0.08", "≤0.05", ""]],
        "mark": "祥瑞",
        "sample": "DBJ26371300001234567",
        "published": "2026-12-20",
        "sheet": "Sheet1",
        "row": 8,
        "number": "5",
        "url": "https://amr.example.gov.cn/202612/t20261220_1.htm",
        "attachment": "https://amr.example.gov.cn/202612/fail.xlsx",
    }
    base.update(overrides)
    return base


class AutoIngestTests(unittest.TestCase):
    def test_eligibility_gates(self):
        notice = sample_notice()
        ok, _ = is_eligible(sample_cand(), notice)
        self.assertTrue(ok)

        # Reject disputes, corrections, PII, non-food tableware, future dates, HTTP links
        self.assertFalse(is_eligible(sample_cand(flags=["名称可能是简称或个人"]), notice)[0])
        self.assertFalse(is_eligible(sample_cand(existing=["r-old"]), notice)[0])
        self.assertFalse(is_eligible(sample_cand(merchant="张三13812345678超市"), notice)[0])
        self.assertFalse(is_eligible(sample_cand(food="消毒餐碗"), notice)[0])
        self.assertFalse(is_eligible(sample_cand(day="2026-12-25"), notice)[0])
        self.assertFalse(
            is_eligible(sample_cand(), sample_notice(flags=["更正或撤回类公告，先复核旧条目"]))[0]
        )
        self.assertFalse(
            is_eligible(sample_cand(url="http://amr.example.gov.cn/1.htm"), notice)[0]
        )
        # Retail produce without named upstream is now eligible (marked origin='retail', reviewStatus='auto')
        self.assertTrue(
            is_eligible(sample_cand(maker="", supplier="", flags=["未识别到上游"]), notice)[0]
        )

        # Allow soft PDF reminder when names are clean full entities
        pdf_cand = sample_cand(
            flags=["PDF 需比对页码、序号及换行"],
            sheet="第 5 页 · 表 1",
        )
        self.assertTrue(is_eligible(pdf_cand, notice)[0])
        # Reject soft PDF reminder when name looks truncated mid-word
        trunc_pdf = sample_cand(
            flags=["PDF 需比对页码、序号及换行"],
            maker="黑龙江省万庆农业发",
        )
        self.assertFalse(is_eligible(trunc_pdf, notice)[0])

    def test_assay_unit_normalization(self):
        issue, assays = normalize_assays([["噻虫胺 mg/kg", "0.05", "≤0.04", ""]], "噻虫胺")
        self.assertEqual(issue, "噻虫胺")
        self.assertEqual(assays, [["噻虫胺", "0.05mg/kg", "≤0.04mg/kg"]])

    def test_ingest_idempotent_and_verify_promotion(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            nat_path = root / "national.json"
            assays_path = root / "assays.json"
            meta_path = root / "meta.json"
            run_path = root / "run.json"
            feeds_path = root / "feeds.json"

            nat_path.write_text(
                json.dumps(
                    {
                        "areas": {
                            "370000": ["山东", "", ""],
                            "371300": ["山东", "临沂", ""],
                            "371302": ["山东", "临沂", "兰山区"],
                        },
                        "up": {},
                        "down": {},
                        "sources": [],
                        "extras": {},
                        "rows": [],
                    },
                    ensure_ascii=False,
                ),
                encoding="utf-8",
            )
            assays_path.write_text("{}", encoding="utf-8")
            meta_path.write_text(json.dumps({"reviewedOn": "2026-12-18"}), encoding="utf-8")
            feeds_path.write_text(
                json.dumps({"sd-linyi": {"province": "山东", "level": "市县", "name": "山东临沂"}}),
                encoding="utf-8",
            )
            run_path.write_text(
                json.dumps(
                    {
                        "reviewed_on": "2026-12-18",
                        "feeds": [{"code": "sd-linyi", "pages_read": 1}],
                        "notices": [sample_notice()],
                        "candidates": [
                            sample_cand(),
                            sample_cand(food="餐碗", row=9, number="6", sample="S2"),
                        ],
                    },
                    ensure_ascii=False,
                ),
                encoding="utf-8",
            )

            first = ingest_run(
                run_path,
                national_path=nat_path,
                assays_path=assays_path,
                meta_path=meta_path,
                feeds_path=feeds_path,
            )
            self.assertEqual(first["added"], 1)
            self.assertEqual(first["autoTotal"], 1)

            nat = json.loads(nat_path.read_text(encoding="utf-8"))
            self.assertEqual(len(nat["rows"]), 1)
            self.assertEqual(nat["rows"][0][20], "auto")
            self.assertEqual(nat["rows"][0][10], "脱氢乙酸及其钠盐")

            # Second run must be completely idempotent
            second = ingest_run(
                run_path,
                national_path=nat_path,
                assays_path=assays_path,
                meta_path=meta_path,
                feeds_path=feeds_path,
            )
            self.assertEqual(second["added"], 0)
            self.assertEqual(second["autoTotal"], 1)

            # Promote auto -> verified
            promoted = verify_auto_rows(
                national_path=nat_path,
                meta_path=meta_path,
                verify_all=True,
                reviewed_on="2026-12-23",
            )
            self.assertEqual(promoted["promoted"], 1)
            self.assertEqual(promoted["remainingAuto"], 0)
            nat_after = json.loads(nat_path.read_text(encoding="utf-8"))
            self.assertEqual(len(nat_after["rows"][0]), 20)

    def test_parse_entity_cell_strips_prefixes_and_splits_online_store(self):
        from auto_ingest import parse_entity_cell

        name, note = parse_entity_cell(
            "被抽样单位名称：云阳县肖德早餐店；被抽样网店名称：美团万步梯富正老油条"
        )
        self.assertEqual(name, "云阳县肖德早餐店")
        self.assertEqual(note, "被抽样网店名称：美团万步梯富正老油条。")


if __name__ == "__main__":
    unittest.main()
