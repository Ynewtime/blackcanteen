"""Cross-check stable row references without treating a name or a sale as a positive match."""

import json
import re
import unicodedata
from collections import defaultdict

from http_source import digest
from pages import parse_date, text


def key(value):
    return text(unicodedata.normalize("NFKC", str(value or ""))).casefold()


def hash_values(*parts):
    return digest(json.dumps(parts, sort_keys=True, ensure_ascii=False).encode())


def compatible_food(old, current):
    if key(old) == key(current):
        return True
    # A few legacy records retained the packaging after a spaced middle dot.
    # Only allow this exception after an exact sample-code match.
    prefix, sep, size = old.partition(" · ")
    return bool(
        sep
        and key(prefix) == key(current)
        and re.match(r"^\d+(?:\.\d+)?\s*(?:[mk]?g|[mM]?[lL]|千克|毫升|升|克)(?:[/／（(\s]|$)", size)
    )


def compatible_merchant(old, current):
    if key(old) == key(current):
        return True
    # Applied only after an exact sample-code match. A labelled platform and
    # online storefront suffix is not a second sampled business.
    merchant, sep, platform = key(current).partition(";网络平台:")
    return bool(sep and merchant == key(old) and re.fullmatch(r"[^;]+;网店名称:[^;]+", platform))


def sample_date(period):
    m = re.match(r"^(20\d\d[./-]\d\d[./-]\d\d)(?:\s|$)", period)
    return parse_date(m[1]) if m else ""


def identity(merchant, food, day):
    if merchant and food and day:
        return key(merchant), key(food), day


def compare_assays(current, previous):
    """Compare matching projects literally; do not normalize superscripts or infer missing results."""

    def by_project(rows):
        records = {}
        for values in rows:
            if not values or not values[0] or not isinstance(values[0], str):
                return {}
            name = values[0].strip()
            if name == "防腐剂混合使用时各自用量占其最大使用量的比例之和":
                name = "防腐剂混用比例"
            if name in records:
                return {}
            # Superscript notation, units and the separate label claim are significant.
            records[name] = tuple(
                re.sub(r"(?<=[;；,，])\s+", "", (v or "").strip().replace("µ", "μ"))
                for v in (list(values[1:4]) + ["", "", ""])[:3]
            )
        return records

    new = by_project(current)
    old = by_project([v["assay"] for v in previous])
    if not new or not old:
        return "未拆分或无逐项记录", []
    if new.keys() != old.keys():
        return "项目名称或数量有别，需核对", ["项目名称或数量有别"]
    differences = []
    results = 0
    for name, values in new.items():
        for label, before, after in zip(("检验结果", "标准", "明示"), old[name], values):
            if after != before:
                differences.append(f"{name} · {label}  旧 {before or '空'} → 原表 {after or '空'}")
        if values[0]:
            results += 1
    if differences:
        return "原文有别，需核对", differences
    if not results:
        return "仅项目相同，未列实测", []
    if results != len(new):
        return "已列字段相同，部分缺值", []
    return "已列检验字段相同", []


class Catalog:
    def __init__(self, snapshot):
        self.reviewed = snapshot["reviewedOn"]
        self.ids = {}
        self.samples = {}
        self.identities = defaultdict(list)
        self.pages = defaultdict(set)
        for row in snapshot["samples"]:
            if row["id"] in self.ids:
                raise ValueError("库内样品主键重复")
            self.ids[row["id"]] = row
            if code := key(row["sample"]):
                if code in self.samples:
                    raise ValueError("库内抽样编号重复")
                self.samples[code] = row["id"]
            if signature := identity(row["merchant"], row["item"], sample_date(row["period"])):
                self.identities[signature].append(row["id"])
            for link in row["links"]:
                self.pages[link.split("#")[0]].add(row["id"])

    def classify(self, item):
        """All matches are review hints. No automatic replacement even for a sampled code."""
        code = key(item["sample"])
        signature = identity(item["merchant"], item["food"], item["day"])
        possible = set(self.identities.get(signature, []))
        prior = self.samples.get(code)
        if prior:
            old = self.ids[prior]
            if (
                not compatible_food(old["item"], item["food"])
                or not compatible_merchant(old["merchant"], item["merchant"])
                or (item["day"] and sample_date(old["period"]) not in ("", item["day"]))
            ):
                item["flags"].append("抽样编号匹配但商品、单位或批次不同")
            possible.add(prior)
        # Exact notice and source locator with a matching name and food is an
        # additional hint, including rows without an explicit production date.
        for previous in self.pages.get(item["attachment"], set()):
            old = self.ids[previous]
            if key(old["merchant"]) == key(item["merchant"]) and key(old["item"]) == key(item["food"]):
                if item["number"] and re.search(
                    r"序号\s*" + re.escape(item["number"]) + r"(?!\d)", old["locator"]
                ):
                    possible.add(previous)
        item["existing"] = sorted(possible)
        item["match"] = "抽样编号" if prior else "疑似同批" if possible else "未匹配"
        item["assay_check"] = ""
        item["old_assays"] = []
        item["assay_differences"] = []
        if len(possible) > 1:
            item["flags"].append("多个旧样品可能相同")
        elif len(possible) == 1:
            old = self.ids[item["existing"][0]]
            if "抽样编号匹配但商品、单位或批次不同" not in item["flags"]:
                status, diffs = compare_assays(item["assays"], old.get("items", []))
                item.update(assay_check=status, assay_differences=diffs)
                for previous in old.get("items", []):
                    a = previous["assay"]
                    fields = [a[0]] + [
                        label + " " + v for label, v in zip(("结果", "标准", "明示"), a[1:4]) if v
                    ]
                    item["old_assays"].append(" · ".join(fields))
                if diffs:
                    item["flags"].append("检验信息与可能的旧样品有别，先查是否更正")
            other = item["supplier"] or item["maker"]
            if other and old.get("upstream") and key(other) != key(old["upstream"]):
                item["flags"].append("上游名称或角色需核对")
        if item["day"] and item["published"] and item["day"] > item["published"]:
            item["flags"].append("批次晚于公告")
        item["role"] = (
            "表列供货方" if item["supplier"] else "生产方字段" if item["maker"] else "上游待核"
        )


def changed(previous, current):
    if not previous:
        return "首次见到"
    return "内容相同" if previous == current else "内容变化"


def reconcile(candidates, catalog, state):
    """Deduplicate identical physical rows. Keep ambiguous identities for a person."""
    physical = {}
    groups = defaultdict(list)
    for item in candidates:
        row_key = hash_values(item["file_sha256"], item["sheet"], item["row"])
        if row_key in physical:
            prior = physical[row_key]
            if item["url"] not in prior["mentions"]:
                prior["mentions"].append(item["url"])
            if "同一附件行有多处引用" not in prior["flags"]:
                prior["flags"].append("同一附件行有多处引用")
            continue
        values = [
            item[k]
            for k in (
                "sample",
                "merchant",
                "food",
                "maker",
                "supplier",
                "day",
                "kind",
                "finding",
                "date_header",
                "date_text",
                "standard",
                "reading",
                "claim",
                "mark",
                "number",
                "purchase_hint",
                "maker_statement",
            )
        ]
        item["mentions"] = [item["url"]]
        stable = hash_values(item["url"], item["attachment"], item["sheet"], item["row"])
        item["id"] = stable[:20]
        mark = hash_values(values)
        item["revision"] = changed(state.get(stable), mark)
        state[stable] = mark
        catalog.classify(item)
        physical[row_key] = item
        if item["sample"]:
            groups[key(item["sample"])].append(item)
        if sig := identity(item["merchant"], item["food"], item["day"]):
            groups[sig].append(item)
    for group in groups.values():
        if len(group) < 2:
            continue
        for item in group:
            if "本次存在重复编号或同店同品同日" not in item["flags"]:
                item["flags"].append("本次存在重复编号或同店同品同日")
    result = list(physical.values())
    for item in result:
        if item["revision"] == "内容变化" or item["flags"]:
            item["queue"] = "需核对"
        elif item["existing"]:
            item["queue"] = "比对旧样品"
        elif item["supplier"]:
            item["queue"] = "核实供货"
        else:
            item["queue"] = "核实标称"
    return result
