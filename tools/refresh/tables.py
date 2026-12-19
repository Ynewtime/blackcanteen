"""Extract review candidates, never publish a conclusion or infer a delivery."""

import re
from collections import Counter
from datetime import date, datetime
from io import BytesIO
from zipfile import ZipFile

import openpyxl
import xlrd
from defusedxml.ElementTree import iterparse
from openpyxl.cell.rich_text import CellRichText

from http_source import Unavailable
from pages import parse_date, text

MAX_ROWS = 30_000
MAX_COLS = 110
MAX_CELLS = 1_500_000
FORMULA = "【公式待核】"
PASS = re.compile(r"(?<!不)合格")
DISPUTE = re.compile(
    r"复检.{0,9}(?<!不)合格|复检中|撤销|异议|假冒|冒用|申诉|不认可|非本|无法确认|不予认定|待复核|仿冒|更正"
)
BIO = re.compile(r"(?:1[3-9]\d{9}|[1-9]\d{16}[\dXx])(?!\d)")
FIELD = r"(?:供应商|供货商|供货单位|供应单位|供货者|供货方)(?:名称)?"
COLUMNS = {
    "number": r"序号",
    "sample": r"(?:抽样单?编?号|抽检编号)",
    "maker": r"(?:标称|标识|标示)?(?:食品)?生产(?:单位|企业|者|商)(?:名称)?",
    "supplier": FIELD,
    "merchant": r"(?:被抽[样检查]|被采样|受检|被检)(?:单位|企业)(?:名称)?",
    "food": r"(?:标称)?(?:样品|食品|产品|食用农产品)名称",
    "purchase_hint": r"(?:进货来源|进货渠道|来源单位|标称生产企业名称[/／]进货来源)(?:名称)?",
    "period": r"(?:标称)?(?:生产|购进|批号|加工|抽样|收货|消毒)(?!企业|单位|厂|者|商|地|地址).*?(?:日期|批号|时间).*|批号",
    "finding": r"不合格(?:检验)?(?:项|参数|指标).*",
    "judgment": r"(?:复检结论|判定结果|结果判定|综合判定|抽检结论|检验结论|报告结论|结论)",
    "result": r"(?:检验结果|检测结果|检验值|检测值|实测值|抽检结果|监督抽检结果)",
    "standard": r"(?:标准值|标准要求|标准规定|限量值|标准限量).*",
    "claim": r"(?:明示|标签|标示|产品明示).*?(?:值|要求|标注|指标|规定).*",
    "mark": r"(?:标称|标示)?(?:文字)?商标",
    "note": r"备注.*",
}


SUPER = str.maketrans("0123456789+-", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻")
SUB = str.maketrans("0123456789+-", "₀₁₂₃₄₅₆₇₈₉₊₋")


def formatted_text(value, runs):
    """Keep exponents as printed. Never turn 10² into 102 or guess an exponent."""
    if not runs or not isinstance(value, str):
        return value
    parts = []
    cursor = 0
    for index, (offset, shift) in enumerate(runs):
        end = runs[index + 1][0] if index + 1 < len(runs) else len(value)
        if not cursor <= offset <= end <= len(value):
            raise Unavailable("字符格式位置异常，需核对上下标")
        parts.append(value[cursor:offset])
        part = value[offset:end]
        if shift in (1, 2):
            part = part.translate(SUPER if shift == 1 else SUB)
        parts.append(part)
        cursor = end
    return "".join(parts)


def field(value):
    if value is None:
        return ""
    if isinstance(value, (date, datetime)):
        return value.isoformat()[:10]
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    if isinstance(value, CellRichText):
        value = "".join(
            part
            if isinstance(part, str)
            else part.text.translate(SUPER)
            if part.font.vertAlign == "superscript"
            else part.text.translate(SUB)
            if part.font.vertAlign == "subscript"
            else part.text
            for part in value
        )
    s = str(value).strip()
    if len(s) > 3200:
        raise Unavailable("表格字段过长")
    return (
        "" if text(s) in {"", "/", "／", "—", "——", "-", "//", "不详", "未提供", "未标注", "无"} else s
    )


PRODUCE_HEADER = tuple(
    "序号 抽样单号 受检单位名称 受检单位详细地址 样品名称 标称文字商标 型号规格等级 标称生产单位名称 "
    "标称生产单位地址 批号/生产日期/购进日期 检验结果 备注".split()
)


def produce_findings(result):
    """Shenzhen's produce sheet explicitly lists failed tests but no readings."""
    parts = re.fullmatch(r"不合格【([^【】]{2,300})】", result)
    if not parts:
        return []
    names = parts[1].split("；")
    if not 1 <= len(names) == len(set(names)) <= 10:
        return []
    if any(
        not re.fullmatch(r"[\u4e00-\u9fffA-Za-z0-9()（）-]{2,64}", name)
        or not re.search(r"[\u4e00-\u9fff]", name)
        or re.search(r"合格|复检|待核|未检出|未发现|没有|无项目|不详|未知|未提供|不确定|撤回|待查", name)
        for name in names
    ):
        return []
    return names


PROJECT_HEADER = (
    "序号",
    "标称生产企业名称",
    "标称生产企业地址",
    "被抽样单位名称",
    "被抽样单位地址",
    "食品名称",
    "规格型号",
    "生产日期/批号（或采样日期）",
    "分类",
    "细类",
    "检验机构",
    "检测项目",
    "结论",
)


def project_sheet(row):
    return tuple(map(text, row[:13])) == PROJECT_HEADER


def project_identities(rows, spans):
    """Only Suzhou's per-test layout. Never fill down an ordinary blank cell."""
    # Every identity column from serial number through laboratory must have the
    # exact same vertical merge. Reject horizontal, overlapping or partial groups.
    groups = {}
    for ref in spans:
        match = re.fullmatch(r"([A-K])([1-9]\d{0,4}):\1([1-9]\d{0,4})", ref)
        if not match:
            return
        top, bottom = int(match[2]), int(match[3])
        if not 2 <= top < bottom <= len(rows):
            return
        group = groups.setdefault((top, bottom), set())
        if match[1] in group:
            return
        group.add(match[1])
    previous = 1
    for (top, bottom), columns in sorted(groups.items()):
        if top <= previous or columns != set("ABCDEFGHIJK"):
            return
        previous = bottom
    for top, bottom in groups:
        block = rows[top - 1 : bottom]
        fields = block[0][:11]
        if (
            len(fields) != 11
            or not fields[0].isdigit()
            or not fields[3]
            or not fields[5]
            or FORMULA in fields
            or any(cell and cell != fields[i] for row in block for i, cell in enumerate(row[:11]))
        ):
            continue
        for row in block[1:]:
            if len(row) >= 13 and text(row[12]) == "不合格" and row[11]:
                row[:11] = fields


def xlsx_spans(stream):
    for _, element in iterparse(stream, events=("end",)):
        if element.tag == "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}mergeCell":
            yield element.get("ref", "")
        element.clear()


def sheet_rows(data: bytes):
    """Never execute macros, external links, formulas or extract a ZIP to disk."""
    total = 0
    if data.startswith(b"PK\x03\x04"):
        with ZipFile(BytesIO(data)) as z:
            files = z.infolist()
            if (
                len(files) > 1800
                or sum(x.file_size for x in files) > 75_000_000
                or any(
                    x.flag_bits & 1 or x.filename.lower().endswith(("vbaproject.bin", ".vba"))
                    for x in files
                )
            ):
                raise Unavailable("附件含宏、加密或解压后过大")
            # openpyxl's streaming reader flattens superscripts in inlineStr
            # cells, even with rich_text=True. Use the rich reader only for
            # small books that actually contain inline vertical alignment.
            inline = any(
                b"vertAlign" in z.read(f)
                for f in files
                if f.filename.startswith("xl/worksheets/") and f.filename.endswith(".xml")
            )
            if inline and sum(f.file_size for f in files) > 12_000_000:
                raise Unavailable("较大工作簿含上下标，需打开原表核实")
        book = openpyxl.load_workbook(
            BytesIO(data), read_only=not inline, data_only=False, keep_links=False, rich_text=True
        )
        try:
            for s in book.worksheets:
                if s.sheet_state != "visible":
                    continue
                if (s.max_row or 0) > MAX_ROWS:
                    raise Unavailable("表格尺寸超限")
                # Some publishers write a stale dimension. Stream the actual cells instead.
                if not inline:
                    s.reset_dimensions()
                elif (s.max_row or 0) * (s.max_column or 0) > MAX_CELLS:
                    raise Unavailable("表格尺寸超限")
                rows = []
                for number, row in enumerate(s.iter_rows(), 1):
                    total += len(row)
                    # Formatted but blank trailing columns may extend to XFD.
                    if len(row) > MAX_COLS and any(c.value is not None for c in row[MAX_COLS:]):
                        raise Unavailable("表格列数超限")
                    if number > MAX_ROWS or total > MAX_CELLS:
                        raise Unavailable("表格尺寸超限")
                    rows.append(
                        [FORMULA if c.data_type == "f" else field(c.value) for c in row[:MAX_COLS]]
                    )
                if rows and project_sheet(rows[0]):
                    if inline:
                        project_identities(rows, (str(r) for r in s.merged_cells.ranges))
                    else:
                        # Read merge metadata from this worksheet only. The streaming
                        # reader doesn't expose it and must not expand untrusted dimensions.
                        with (
                            ZipFile(BytesIO(data)) as archive,
                            archive.open(s._worksheet_path) as stream,
                        ):
                            project_identities(rows, xlsx_spans(stream))
                yield s.title, rows
        finally:
            book.close()
    elif data.startswith(b"\xd0\xcf\x11\xe0"):
        book = xlrd.open_workbook(
            file_contents=data, on_demand=True, ragged_rows=True, formatting_info=True
        )
        try:
            for idx in range(book.nsheets):
                s = book.sheet_by_index(idx)
                total += s.nrows * s.ncols
                if s.nrows > MAX_ROWS or total > MAX_CELLS:
                    raise Unavailable("表格尺寸超限")
                if s.visibility:
                    continue

                def cell(c, row, col):
                    if c.ctype == xlrd.XL_CELL_DATE:
                        return xlrd.xldate_as_datetime(c.value, book.datemode)
                    runs = s.rich_text_runlist_map.get((row, col), ())
                    return formatted_text(
                        c.value, [(pos, book.font_list[i].escapement) for pos, i in runs]
                    )

                if s.ncols > MAX_COLS and any(
                    c.value not in ("", None) for i in range(s.nrows) for c in s.row(i)[MAX_COLS:]
                ):
                    raise Unavailable("表格列数超限")
                yield (
                    s.name,
                    [
                        [field(cell(c, i, j)) for j, c in enumerate(s.row(i)[:MAX_COLS])]
                        for i in range(s.nrows)
                    ],
                )
                book.unload_sheet(idx)
        finally:
            book.release_resources()
    else:
        raise Unavailable("附件不是可读取的 Excel 文件")


def column(cell):
    return next((key for key, rx in COLUMNS.items() if re.fullmatch(rx, text(cell))), "")


def date_info(header, value):
    # A combined production/purchase header does not document a purchase.
    raw = re.sub(r"\s+00:00:00$", "", str(value or "").strip())
    raw = re.sub(r"日0时$", "日", text(raw))
    role = r"(生产|购进|收货|抽样|加工|消毒|检疫|包装|订单生成|其他)(?:日期)?"
    m = re.fullmatch(rf"(?:{role}[：:]?)?(.+?)(?:[（(]{role}[）)])?", raw)
    if not m or (m[1] and m[3] and m[1] != m[3]):
        return "", ""
    day = parse_date(m[2])
    if not day:
        return "", ""
    kind = (
        m[1]
        or m[3]
        or (header[:2] if header in {"生产日期", "购进日期", "收货日期", "抽样日期"} else "")
    )
    return day, kind or "批次"


def finding_parts(value, result="", standard="", claim=""):
    """Keep ambiguous, multi-test and qualification text intact for review."""
    if not value:
        return [], ""
    if result or standard or claim:
        # Some sheets list several named projects, results and comparators in
        # three parallel columns. Do not split multi-sample counts or retests.
        if "；" in value and not claim and result and standard:
            names, results, limits = [
                [x.strip() for x in field.split("；")] for field in (value, result, standard)
            ]
            valid = (
                2 <= len(names) == len(set(names)) == len(results) == len(limits) <= 10
                and all(re.fullmatch(r"[\u4e00-\u9fffA-Za-z()（）0-9-]{2,50}", n) for n in names)
                and all(re.fullmatch(r"\d+(?:\.\d+)?[mμµ]?g/(?:kg|L|100g|100mL)", v) for v in results)
                and all(re.fullmatch(r"[≤≥]\d+(?:\.\d+)?[mμµ]?g/(?:kg|L|100g|100mL)", v) for v in limits)
            )
            if valid and all(
                r.lstrip("0123456789.") == s.lstrip("≤≥0123456789.") for r, s in zip(results, limits)
            ):
                return [
                    [n, r, s, ""] for n, r, s in zip(names, results, limits)
                ], "多项分列，需按原表顺序核对"
        if re.search(r"[；;\n║‖、]|[|]{2}", value):
            return [], "多项目或混合列，需逐项核对"
        return [[value, result, standard, claim]], ""
    if len(re.findall(r"║|‖|\|\|", value)) == 2:
        name, reading, bound = [part.strip() for part in re.split(r"║|‖|\|\|", value)]
        if name and reading and bound and not re.search(r"[；;、\n]", name):
            return [[name, reading, re.sub(r"[,，;；]$", "", bound), ""]], ""
    groups = re.split(r"(?:[，,、;；]\s*|\n+)(?=[^║\n,，;；]{1,100}(?:║|‖|\|\|))", value)
    values = []
    for group in groups:
        fields = [v.strip() for v in re.split(r"║|‖|\|\|", group)]
        if len(fields) not in {1, 3} or not fields[0] or re.search(r"[；;、\n]", fields[0]):
            return [], "多项目或混合列，需逐项核对"
        # No isolated value or concentration is guessed from text.
        values.append((fields + ["", "", ""])[:4])
    return values, ""


def isolate(row, columns, headers, has_failure_sheet):
    if len([v for v in row if v]) < 3:
        return "other", None
    values = {}
    flags = []
    for key, cell in zip(columns, row):
        if key and cell:
            if key in values and values[key] != cell:
                flags.append("同名列含不同内容")
            values.setdefault(key, cell)
    if values.get("number") == "序号" or values.get("merchant") in {"受检单位名称", "被抽样单位名称"}:
        return "other", None
    judgment = text(values.get("judgment"))
    result = text(values.get("result"))
    finding = values.get("finding", "")
    raw = text("；".join(row))
    if FORMULA in raw:
        # Do not execute or trust an expression for a specimen identifier.
        expressions = {columns[i] if i < len(columns) else "" for i, v in enumerate(row) if v == FORMULA}
        if not expressions or expressions - {"sample", "number"}:
            return "hold", None
        if "sample" in expressions:
            values["sample"] = ""
            flags.append("编号为公式，留空核对")
        if "number" in expressions:
            values["number"] = ""
            flags.append("序号为公式，按表内行核对")
    if DISPUTE.search(raw):
        return "hold", None
    if any(
        PASS.search(text(v)) and "不合格" not in text(v)
        for k, v in zip(columns, row)
        if k in {"judgment", "result"}
    ):
        return ("hold" if finding or "不合格" in judgment + result else "pass"), None
    if re.search(
        r"(?:(?:未|没有)(?:发现|检出|见|有)?|无)不合格|不合格(?:项目|项)?[：:]?(?:无|0)(?:$|项|；)|疑似|待判|待定|无法判定",
        "；".join([judgment, result, text(finding)]),
    ):
        return "hold", None
    failure = r"(?:经检验|抽检|检验|判定为|结论为)?不合格"
    explicit = bool(re.fullmatch(failure, judgment))
    produce = produce_findings(result) if tuple(headers) == PRODUCE_HEADER else []
    if produce:
        finding = "；".join(produce)
        result = ""
        explicit = True
    if "不合格" in result:
        if not re.match("^" + failure + r"(?:$|[：:/／（(，,；;])", result):
            return "hold", None
        if not finding:
            finding = re.sub("^" + failure + r"[：:/／]?", "", result)
        explicit = True
        result = ""
    if judgment and not re.fullmatch(failure, judgment):
        return "hold", None
    failed = explicit or (has_failure_sheet and finding)
    if not failed or not values.get("merchant") or not values.get("food"):
        return "hold", None
    if not finding:
        flags.append("未列不合格项目，需匹配正文")
    if text(finding) in {"合格", "不合格", "未检出"}:
        return "hold", None
    if not values.get("number", "").isdigit() and not values.get("sample"):
        flags.append("缺少序号和抽样编号")
    sample = text(values.get("sample"))
    if sample and not re.fullmatch(r"[a-zA-Z0-9-]{8,46}", sample):
        sample = ""
        flags.append("编号格式待核")
    maker = values.get("maker", "")
    supplier = values.get("supplier", "")
    # A manufacturer or a company in prose alone is not a documented sale.
    marked = []
    for v in (values.get("note", ""), maker):
        marked.extend(re.findall(r"(?:^|[,，;；、])" + FIELD + r"[：:]([^；;,，。\n|]+)", v))
    if supplier:
        marked.append(supplier)
    evidence = "独立供货列" if supplier else "原表明确标注" if marked else ""
    if marked:
        names = {name.strip() for name in marked}
        if len(names) != 1 or any(re.search(r"[/、,，；;]|地址|委托|经销商[:：]", s) for s in names):
            flags.append("供货方表述不唯一")
            supplier = evidence = ""
        else:
            supplier = next(iter(names))
    # Preserve the entire producer field, but split out only an unambiguous
    # manufacturer. A principal, a dealer or a seller is not a supplier.
    maker_statement = maker
    if re.search(
        r"供应(?!链)|供货|进货|委托|经销商|销售[方商]|经营者|进口商|代理商|运营商|分装|出品方|受托|生产商[:：]",
        maker,
    ):
        parties = re.split(r"[；;\n]", maker)
        named = [
            m[1].strip()
            for p in parties
            if (
                m := re.fullmatch(
                    r"\s*(?:标称)?生产(?:企业|商|者|厂家?)(?:名称)?\s*[:：]\s*([^，,、/；;:：]+)", p
                )
            )
        ]
        maker = named[0] if len(named) == 1 else ""
        if len(parties) > 1 or not maker:
            flags.append("生产方列含其他角色，需核对原文")
    purchase_hint = values.get("purchase_hint", "")
    if purchase_hint:
        flags.append("进货来源需核对主体")
    if not maker and not supplier:
        flags.append("未识别到上游")
    if any(BIO.search(v) for k, v in values.items() if k != "sample"):
        return "hold", None
    if any(len(text(v)) < 4 for v in [values["merchant"], maker or supplier, supplier or maker] if v):
        flags.append("名称可能是简称或个人")
    if text(supplier) == text(values["merchant"]):
        flags.append("购销双方同名")
    header = next((h for k, h in zip(columns, headers) if k == "period"), "")
    day, kind = date_info(header, values.get("period", ""))
    if not day:
        flags.append("批次日期待核")
    elif (
        header in {"生产日期", "生产日期/批号", "购进日期", "收货日期", "抽样日期"}
        and kind != "批次"
        and header[:2] != kind
    ):
        flags.append("表头和单元格日期口径不同，暂列单元格所示口径")
    raw_result = values.get("result", "") if result else ""
    parts, reason = finding_parts(
        finding, raw_result, values.get("standard", ""), values.get("claim", "")
    )
    if produce:
        parts = [[name, "", "", ""] for name in produce]
        flags.append("原表仅列不合格项目，未填入实测值和标准值")
    elif reason:
        flags.append(reason)
    if values.get("claim"):
        flags.append("标准与明示需分别核对")
    return "candidate", dict(
        number=values.get("number", ""),
        sample=sample,
        merchant=values["merchant"],
        food=values["food"],
        maker_statement=maker_statement,
        purchase_hint=purchase_hint,
        mark=values.get("mark", ""),
        maker=maker,
        supplier=supplier,
        evidence=evidence,
        date_header=header,
        date_text=values.get("period", ""),
        day=day,
        kind=kind,
        finding=finding,
        reading=raw_result,
        standard=values.get("standard", ""),
        claim=values.get("claim", ""),
        assays=parts,
        flags=list(dict.fromkeys(flags)),
    )


def extract(name, rows, caption, held=None):
    stats = Counter()
    result = []
    if not rows or not any(any(r) for r in rows) or ("合格" in name and "不合格" not in name):
        return [], {"skipped_sheets": 1}

    def score(r):
        return len(set(column(v) for v in r) - {""})

    idx = max(range(min(15, len(rows))), key=lambda i: score(rows[i]))
    headers = list(map(text, rows[idx]))
    cols = [column(h) for h in headers]
    by_project = idx == 0 and project_sheet(headers)
    if "检验值" in headers and "检验结果" in headers and "judgment" not in cols:
        # A numeric measurement and the verdict have separate columns in Baiyun.
        cols[headers.index("检验结果")] = "judgment"
    if not {"merchant", "food"}.issubset(cols) or not {"finding", "result", "judgment"}.intersection(
        cols
    ):
        return [], {"unknown_sheets": 1}
    heading = text(name + "".join("".join(r) for r in rows[:idx]))
    if "合格" in heading and "不合格" not in heading:
        return [], {"skipped_sheets": 1}
    # Explanatory paragraphs may mention the total number of passing lots.
    # Require a failure-only sheet/title AND the row's actual failing project.
    fail_only = any(
        "不合格" in line and not PASS.search(line)
        for line in [name, caption, *[text(r[0].splitlines()[0]) for r in rows[:idx] if r and r[0]]]
    )
    for pos, row in enumerate(rows[idx + 1 :], idx + 2):
        active = cols
        if by_project and len(row) >= 13 and text(row[12]) == "不合格":
            active = cols.copy()
            active[11] = "finding"
            if headers[13:15] == ["限值/标准值（含单位）", "检出值（含单位）"]:
                active[13:15] = ["standard", "result"]
        state, entry = isolate(row, active, headers, fail_only)
        stats[state] += 1
        if state == "hold" and held is not None:
            content = text("；".join(row))
            reason = (
                "异议、复检或更正说明"
                if DISPUTE.search(content)
                else "公式列"
                if FORMULA in content
                else "结论、字段或身份需核对"
            )
            held.append({"sheet": name, "row": pos, "reason": reason})
        if entry:
            if by_project:
                entry["flags"].append("逐项结论表，需对照合并单元格和原表序号")
                if len(active) < 15 or active[13:15] != ["standard", "result"]:
                    entry["flags"].append("数值列表头不全，未推定标准和实测值")
            entry.update(sheet=name, row=pos)
            result.append(entry)
    return result, dict(stats)
