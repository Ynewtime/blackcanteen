"""Deterministic, auditable auto-ingestion of high-confidence government sampling failures.

Every automatically ingested row is tagged with review status 'auto' so the UI,
exports, and subsequent manual/AI reviews keep verified and auto-synced records
transparently distinguished. Ambiguous, disputed, duplicate, or low-confidence
rows are never auto-ingested and remain in the manual review queue.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import unicodedata
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
BEIJING = timezone(timedelta(hours=8))
FEEDS_PATH = HERE / "feeds.json"
NATIONAL_JSON = ROOT / "src" / "data" / "national.json"
ASSAYS_JSON = ROOT / "src" / "data" / "assays.json"
META_JSON = ROOT / "src" / "data" / "meta.json"
NATIONAL_DIR = ROOT / "var" / "national"

PII_RE = re.compile(r"(?<!\d)(?:1[3-9]\d{9}|[1-9]\d{16}[\dXx])(?!\d)")
PLACEHOLDER_RE = re.compile(
    r"^(?:[/／—\-_\\.\s]+|无|不详|未标称|未标注|未提供|未注明|未知|暂无|略|见包装|自制|散装|现制现售|个人|个体|自产|本单位|本店|本公司)$"
)
NON_FOOD_RE = re.compile(
    r"(?:复用)?(?:消毒)?餐(?:饮)?具|(?:小|大|汤|米饭|不锈钢|瓷|密胺)?(?:碗|盘|碟|杯|勺|筷子|茶杯|酒杯|骨碟|汤勺|餐盘|味碟)(?:[（(].*[）)])?$"
)
UNIT_TAIL_RE = re.compile(
    r"\s*(?:[（(])?((?:[mμµ]?g|CFU|MPN|I?U|u|μ|µ)/(?:kg|g|L|mL|100g|100mL|25g|50cm²)|%|%vol|mg/kg|g/kg|μg/kg|µg/kg|g/100g|mg/100g|mg/L|g/L|CFU/g|CFU/mL)(?:[）)])?$"
)
PDF_PAGE_RE = re.compile(r"第\s*(\d+)\s*页")
ENTITY_SUFFIX_RE = re.compile(
    r"(?:有限公司|有限责任公司|股份有限公司|厂|合作社|经营部|商行|超市|商店|门店|店|市场|中心|批发部|食品行|农场|基地|加工坊|作坊|酒业|茶业|渔业|农业|牧业|粮油|配送|供应链|公司|个体工商户[)）]?)$"
)

# Soft parser reminders that do not indicate a dispute, conflict, or missing core evidence.
SOFT_FLAGS = frozenset(
    {
        "PDF 需比对页码、序号及换行",
        "原表仅列不合格项目，未填入实测值和标准值",
        "表头和单元格日期口径不同，暂列单元格所示口径",
        "公告与目录或路径日期不同",
        "未识别到上游",
    }
)
SELF_MADE_RE = re.compile(r"自制|现制|现做|现烤|现炸|自酿|自磨|自泡")

VALID_DATE_TYPES = frozenset({"购进", "收货", "销售", "生产", "批次", "抽样"})
PROVINCE_CODES = {
    "北京": "110000", "天津": "120000", "河北": "130000", "山西": "140000", "内蒙古": "150000",
    "辽宁": "210000", "吉林": "220000", "黑龙江": "230000", "上海": "310000", "江苏": "320000",
    "浙江": "330000", "安徽": "340000", "福建": "350000", "江西": "360000", "山东": "370000",
    "河南": "410000", "湖北": "420000", "湖南": "430000", "广东": "440000", "广西": "450000",
    "海南": "460000", "重庆": "500000", "四川": "510000", "贵州": "520000", "云南": "530000",
    "西藏": "540000", "陕西": "610000", "甘肃": "620000", "青海": "630000", "宁夏": "640000",
    "新疆": "650000",
}

CATEGORY_RULES: list[tuple[re.Pattern[str], str, str]] = [
    (re.compile(r"猪肉|排骨|五花|里脊|蹄|火腿|香肠|腊肉|培根|肉松|肉干|猪"), "肉禽及制品", "pig"),
    (re.compile(r"牛肉|牛排|牛腩|牛肚|毛肚|千层肚|黄喉|牛"), "肉禽及制品", "steak"),
    (re.compile(r"羊肉|羊排|羊"), "肉禽及制品", "sheep"),
    (re.compile(r"鸡爪|凤爪|鸡翅|鸡腿|鸡肉|鸭|鹅|乌鸡|卤蛋|肉制品|板鸭|鸡"), "肉禽及制品", "chicken"),
    (re.compile(r"虾|蟹|小龙虾|皮皮虾|对虾|基围虾|明虾"), "水产海鲜", "shrimp"),
    (re.compile(r"鱼|泥鳅|黄鳝|牛蛙|美蛙|田鸡|贝|螺|蛤|蛏|牡蛎|生蚝|扇贝|海参|鱿鱼|墨鱼|海带|紫菜|水产"), "水产海鲜", "fish"),
    (re.compile(r"牛奶|纯牛奶|酸奶|乳|奶粉|奶酪|炼乳|奶片|奶味"), "乳品蛋类", "milk"),
    (re.compile(r"鸡蛋|鸭蛋|皮蛋|咸蛋|鹌鹑蛋|鹅蛋|蛋"), "乳品蛋类", "eggs"),
    (re.compile(r"白酒|黄酒|啤酒|葡萄酒|红酒|果酒|米酒|露酒|洋酒|烧酒|老白干|酒"), "酒类", "wine"),
    (re.compile(r"饮用水|矿泉水|纯净水|山泉水|包装饮用水|果汁|碳酸饮料|苏打水|功能饮料|蛋白饮料|饮料"), "饮料及饮用水", "drink"),
    (re.compile(r"茶叶|绿茶|红茶|乌龙茶|普洱|白茶|黑茶|花茶|茉莉|铁观音|抹茶|奶茶|咖啡|雪糕|冰淇淋|冰棍|冷饮"), "茶饮及冷食", "tea"),
    (re.compile(r"食用油|花生油|菜籽油|大豆油|玉米油|葵花籽油|芝麻油|香油|橄榄油|山茶油|调和油|猪油|植物油"), "食用油脂", "oil"),
    (re.compile(r"酱油|食醋|醋|蚝油|料酒|豆瓣酱|辣椒酱|番茄酱|甜面酱|腐乳|鸡精|味精|食盐|火锅底料|调味|花椒|八角|桂皮|孜然|胡椒|十三香|五香粉|卤料|辣椒粉"), "调味配料", "sauce"),
    (re.compile(r"豆腐|豆干|豆皮|腐竹|千张|素鸡|豆泡|豆芽|豆制品|纳豆|魔芋"), "豆制品", "package"),
    (re.compile(r"瓜子|葵花籽|花生|核桃|杏仁|巴旦木|腰果|开心果|碧根果|夏威夷果|松子|板栗|蚕豆|兰花豆|青豆|炒货|坚果"), "坚果及炒货", "seeds"),
    (re.compile(r"糖果|软糖|硬糖|奶糖|巧克力|棒棒糖|蜂蜜|蜂王浆|蜂花粉|果冻|蜜饯|话梅|果脯|红糖|冰糖|白砂糖"), "糖果及蜂产品", "sweet"),
    (re.compile(r"保健|特殊膳食|婴幼儿|辅食|营养|蛋白粉|益生菌|维生素|钙片|叶酸|鱼油"), "营养及特殊食品", "package"),
    (re.compile(r"生姜|老姜|嫩姜|仔姜|小黄姜|姜"), "果蔬及制品", "ginger"),
    (re.compile(r"辣椒|小米椒|尖椒|青椒|红椒|线椒|螺丝椒|美人椒|朝天椒|杭椒|彩椒|泡椒"), "果蔬及制品", "chili"),
    (re.compile(r"芒果|台芒|青芒"), "果蔬及制品", "mango"),
    (re.compile(r"芹菜|西芹|香芹"), "果蔬及制品", "celery"),
    (re.compile(r"韭菜|大葱|小葱|香葱|葱"), "果蔬及制品", "chives"),
    (re.compile(r"菠菜|油麦菜|上海青|小白菜|大白菜|青菜|生菜|娃娃菜|空心菜|茼蒿|苋菜|菜心"), "果蔬及制品", "spinach"),
    (re.compile(r"胡萝卜|白萝卜|萝卜|红萝卜"), "果蔬及制品", "carrot"),
    (re.compile(r"橙|柑|橘|桔|柚|沃柑|砂糖橘|耙耙柑|脐橙|柠檬"), "果蔬及制品", "orange"),
    (re.compile(r"酸菜|泡菜|榨菜|咸菜|酱菜|腌制菜|萝卜干|梅干菜|冬菜|雪菜"), "果蔬及制品", "pickle"),
    (re.compile(r"香蕉|苹果|梨|葡萄|提子|草莓|蓝莓|樱桃|车厘子|桃|李|杏|枣|柿|石榴|猕猴桃|火龙果|荔枝|龙眼|桂圆|西瓜|哈密瓜|甜瓜|木瓜|山药|土豆|马铃薯|红薯|芋头|莲藕|黄瓜|西红柿|番茄|茄子|豆角|豇豆|四季豆|荷兰豆|豌豆|毛豆|蒜|洋葱|蘑菇|香菇|金针菇|平菇|木耳|银耳|竹笋|笋|蔬菜|水果"), "果蔬及制品", "produce"),
    (re.compile(r"挂面|面条|拉面|米粉|米线|河粉|粉丝|粉条|宽粉|方便面|螺蛳粉|酸辣粉|年糕|饵块|饺子皮|馄饨皮|汤圆|水饺|包子|馒头"), "粮食及糕点", "noodles"),
    (re.compile(r"饼干|酥|曲奇|威化|锅巴|麻花|膨化|薯片|米饼|沙琪玛"), "粮食及糕点", "cracker"),
    (re.compile(r"蛋糕|面包|月饼|糕点|吐司|蛋挞|绿豆糕|桃酥|肉松饼|老婆饼|蛋卷|大米|小米|面粉|小麦粉|玉米面|糯米|黑米|燕麦|杂粮"), "粮食及糕点", "bread"),
]


def norm_key(value: str) -> str:
    return re.sub(r"[\s\u200b\ufeff]+", "", unicodedata.normalize("NFKC", str(value or ""))).casefold()


def clean_str(value: str) -> str:
    return re.sub(r"\s+", " ", str(value or "").replace("\u200b", "").replace("\ufeff", "")).strip()


ENTITY_PREFIX_RE = re.compile(
    r"^(?:被抽样单位名称|被抽样单位|标称生产企业名称|标称生产企业|生产企业名称|生产企业|标称生产商|生产商|供货商名称|供货商|委托方|委托商)[：:]\s*"
)
SHOP_SPLIT_RE = re.compile(
    r"[；;]\s*(?:被抽样网店名称|网店名称|所在平台|销售平台|平台名称)[：:]\s*(.+)$"
)
DIRTY_ENTITY_RE = re.compile(r"被抽样单位|网店名称|生产商[：:]|委托商[：:]|进口商[：:]|平台名称")


def parse_entity_cell(raw: str) -> tuple[str, str]:
    """Strip regulatory cell prefixes and split trailing online-store labels into a note."""
    text = clean_str(raw)
    note = ""
    match = SHOP_SPLIT_RE.search(text)
    if match:
        shop = clean_str(match.group(1))
        if shop:
            note = f"被抽样网店名称：{shop}。"
        text = clean_str(text[: match.start()])
    text = ENTITY_PREFIX_RE.sub("", text).strip()
    return text, note


def valid_date(value: str) -> str:
    value = clean_str(value)
    if not re.fullmatch(r"20\d\d-\d\d-\d\d", value):
        return ""
    try:
        date.fromisoformat(value)
        return value
    except ValueError:
        return ""


def infer_category_art(food: str) -> tuple[str, str]:
    for pattern, cat, art in CATEGORY_RULES:
        if pattern.search(food):
            return cat, art
    return "其他食品", "package"


def infer_merchant_kind(name: str) -> str:
    if re.search(r"旗舰店|专卖店|专营店|网店|电子商务|网络科技|拼多多|天猫|淘宝|京东|抖音|小红书|快手", name):
        return "网店"
    if re.search(r"批发市场|农贸市场|农副产品市场|交易市场", name):
        return "批发市场"
    if re.search(r"大润发|沃尔玛|永辉|华润万家|盒马|山姆|物美|家乐福|家家悦|丹尼斯|美宜佳|罗森|全家|7-?11|超市|购物广场|百货|商厦|商场|卖场|便利店|生活馆|仓储", name):
        return "商超零售"
    if re.search(r"餐饮(?:管理|服务)?(?:有限|责任|股份)|酒店管理|饮食集团", name):
        return "餐饮企业"
    if re.search(r"饭店|餐馆|餐厅|酒楼|酒家|火锅|烧烤|烤肉|面馆|粉店|小吃|快餐|饺子|水饺|包子|早餐|大排档|干锅|烤鱼|食堂|茶楼|茶饮|奶茶|咖啡|烘焙|蛋糕房|面包店|熟食|卤味|炸鸡|汉堡|披萨|料理|焖锅|砂锅|粥铺", name):
        return "餐饮门店"
    if re.search(r"蔬菜|水果|果业|鲜果|鲜肉|猪肉|牛肉|羊肉|水产|海鲜|冻品|冷鲜|生鲜|菜行|肉铺|肉店|农副产品", name):
        return "生鲜门店"
    if re.search(r"摊位|摊床|菜摊|肉摊|水果摊|水产摊", name):
        return "市场摊位"
    if re.search(r"商贸|贸易|经贸|供应链|配送|实业|商业运营|商业管理", name):
        return "商贸企业"
    if re.search(r"食品(?:有限|责任|股份|厂|加工)|农业(?:发展|科技|有限)|酒业|茶业|乳业|粮油|制造|加工厂|合作社", name):
        return "食品企业"
    return "零售小店"


class AreaResolver:
    """Resolve Chinese administrative division codes strictly from known atlas-verified areas."""

    def __init__(self, areas: dict[str, list[str]]):
        self.areas = areas
        self.districts: list[tuple[str, str]] = []
        self.cities: list[tuple[str, str]] = []
        self.provinces: list[tuple[str, str]] = []
        seen_dist: dict[str, list[str]] = {}
        seen_city: dict[str, list[str]] = {}

        for code, (prov, city, dist) in areas.items():
            if dist:
                seen_dist.setdefault(dist, []).append(code)
            elif city and city != prov:
                seen_city.setdefault(city, []).append(code)
                if not city.endswith(("市", "州", "盟", "地区")):
                    seen_city.setdefault(city + "市", []).append(code)
            elif prov:
                self.provinces.append((prov, code))

        # Only map unambiguous district/city names unless scoped by province.
        self.unique_dist = {k: v[0] for k, v in seen_dist.items() if len(v) == 1}
        self.all_dist = seen_dist
        self.unique_city = {k: v[0] for k, v in seen_city.items() if len(v) == 1}
        self.all_city = seen_city
        self.dist_keys = sorted(seen_dist.keys(), key=len, reverse=True)
        self.city_keys = sorted(seen_city.keys(), key=len, reverse=True)
        self.prov_keys = sorted(PROVINCE_CODES.keys(), key=len, reverse=True)

    def resolve(self, name: str, fallback_province: str = "") -> tuple[str, str]:
        text = clean_str(name)
        hint_prov = ""
        for p in self.prov_keys:
            if p in text:
                hint_prov = p
                break
        target_prov = hint_prov or fallback_province

        # 1. Exact district match (preferring district inside target_prov if ambiguous)
        for d in self.dist_keys:
            if len(d) < 2 or d not in text:
                continue
            codes = self.all_dist[d]
            if len(codes) == 1:
                return codes[0], "name"
            if target_prov:
                scoped = [c for c in codes if self.areas[c][0] == target_prov]
                if len(scoped) == 1:
                    return scoped[0], "name"

        # 2. Exact city match
        for c_name in self.city_keys:
            if len(c_name) < 2 or c_name not in text:
                continue
            codes = self.all_city[c_name]
            if len(codes) == 1:
                return codes[0], "name"
            if target_prov:
                scoped = [c for c in codes if self.areas[c][0] == target_prov]
                if len(scoped) == 1:
                    return scoped[0], "name"

        # 3. Province match from name itself
        if hint_prov and hint_prov in PROVINCE_CODES:
            pcode = PROVINCE_CODES[hint_prov]
            self.areas.setdefault(
                pcode,
                [hint_prov, hint_prov if hint_prov in {"北京", "上海", "天津", "重庆"} else "", ""],
            )
            return pcode, "name"

        # 4. Fallback to publisher's province if known (never fabricate a city)
        if fallback_province and fallback_province in PROVINCE_CODES:
            pcode = PROVINCE_CODES[fallback_province]
            self.areas.setdefault(
                pcode,
                [fallback_province, fallback_province if fallback_province in {"北京", "上海", "天津", "重庆"} else "", ""],
            )
            return pcode, ""

        return "", ""


def infer_publisher(notice: dict, feeds: dict) -> str:
    title = clean_str(notice.get("title", ""))
    # Try extracting authority prefix from official notice title first
    m = re.match(
        r"^([\u4e00-\u9fff]{2,20}(?:市场监督管理局|市场监督管理委员会|市场监管局|市场监管厅|市场监督管理厅|人民政府))",
        title,
    )
    if m:
        return m.group(1)
    feed = feeds.get(notice.get("feed", ""), {})
    name = feed.get("name", "")
    prov = feed.get("province", "")
    level = feed.get("level", "")
    if level == "国家":
        return "国家市场监督管理总局"
    if level == "省级" and prov:
        if prov in {"北京", "上海", "天津", "重庆"}:
            return f"{prov}市市场监督管理局"
        return f"{prov}省市场监督管理局"
    if name:
        clean = re.sub(r"(?:通知公告|食品抽检|核查处置|抽检公告|综合质量|食品安全|抽查检查|行政处罚)$", "", name)
        return f"{clean}市场监督管理局"
    return "地方市场监督管理部门"


def normalize_assays(raw_assays: list, fallback_finding: str) -> tuple[str, list[list[str]]]:
    """Clean analyte names and attach trailing units consistently for assays.json."""
    cleaned: list[list[str]] = []
    seen: set[str] = set()
    for entry in raw_assays or []:
        if not isinstance(entry, list) or not entry:
            continue
        raw_name = clean_str(entry[0])
        if not raw_name:
            continue
        reading = clean_str(entry[1]) if len(entry) > 1 else ""
        standard = clean_str(entry[2]) if len(entry) > 2 else ""
        claim = clean_str(entry[3]) if len(entry) > 3 else ""

        # Split unit suffix embedded in analyte column (common in Shandong/Linyi tables)
        unit = ""
        m = UNIT_TAIL_RE.search(raw_name)
        if m:
            unit = m.group(1).replace("µ", "μ")
            name = raw_name[: m.start()].strip()
        else:
            name = raw_name
        name = re.sub(r"[，,、；;。.]+$", "", name).strip()
        if not name:
            continue

        # Split multi-analyte strings when no individual readings exist
        if not reading and not standard and not claim and re.search(r"[，,、；;]", name):
            parts = [re.sub(r"[，,、；;。.]+$", "", p).strip() for p in re.split(r"[，,、；;]", name)]
            for part in parts:
                if part and part not in seen:
                    seen.add(part)
                    cleaned.append([part])
            continue

        if unit:
            if reading and re.fullmatch(r"[<>≤≥]?\d+(?:\.\d+)?", reading):
                reading = reading + unit
            if standard and re.fullmatch(r"[<>≤≥]?\d+(?:\.\d+)?", standard):
                standard = standard + unit

        if name in seen:
            continue
        seen.add(name)
        # Do not write ambiguous label claim without explicit basis determination
        if claim:
            cleaned.append([name])
        elif reading and standard:
            cleaned.append([name, reading, standard])
        elif reading:
            cleaned.append([name, reading])
        else:
            cleaned.append([name])

    if not cleaned:
        issue = clean_str(fallback_finding)
        if issue:
            parts = [p.strip() for p in re.split(r"[，,、；;║]", issue) if p.strip()]
            first = parts[0] if parts else issue
            cleaned = [[first]]

    short_issues = [re.sub(r"[（(][^）)]*[）)]", "", a[0]).strip() or a[0] for a in cleaned]
    issue_summary = "、".join(dict.fromkeys(short_issues))[:120]
    return issue_summary, cleaned


def build_locator_and_fragment(cand: dict) -> tuple[str, str]:
    sheet = clean_str(cand.get("sheet", ""))
    row = cand.get("row")
    number = clean_str(cand.get("number", ""))
    seq = re.sub(r"[^\d]", "", number)
    m_page = PDF_PAGE_RE.search(sheet)
    if m_page:
        page_num = m_page.group(1)
        loc = f"第 {page_num} 页 · 序号 {seq or row or 1}"
        return loc, f"#page={page_num}"
    sheet_label = sheet or "Sheet1"
    return f"{sheet_label} 第 {row or 1} 行 · 序号 {seq or row or 1}", ""


def is_clean_entity_name(name: str, *, allow_pdf_soft: bool = False) -> bool:
    name = clean_str(name)
    if len(name) < 4 or len(name) > 120:
        return False
    if PLACEHOLDER_RE.fullmatch(name) or PII_RE.search(name):
        return False
    if "【公式待核】" in name or "\n" in name or "\r" in name:
        return False
    if re.search(r"生产商：|委托商：|进口商：|;网络平台:|网店名称:|拼多多|天猫|淘宝|抖音", name):
        return False
    if allow_pdf_soft and not ENTITY_SUFFIX_RE.search(name):
        return False
    return True


def is_eligible(cand: dict, notice: dict) -> tuple[bool, str]:
    """Return (eligible, reason) under strict deterministic quality gates."""
    if cand.get("reviewed_as"):
        return False, "已有人工复核结论"
    if cand.get("existing"):
        return False, "存在库内可能匹配旧样品"
    if cand.get("revision") == "内容变化":
        return False, "原表内容有变化需人工重核"

    notice_flags = notice.get("flags") or []
    if any(re.search(r"更正|撤回|日期待核", f) for f in notice_flags):
        return False, "公告带更正或日期异常标记"

    flags = set(cand.get("flags") or [])
    hard_flags = flags - SOFT_FLAGS
    if hard_flags:
        return False, "含待核异常标记: " + "、".join(sorted(hard_flags))

    pdf_soft = "PDF 需比对页码、序号及换行" in flags
    merchant, _ = parse_entity_cell(cand.get("merchant", ""))
    food = clean_str(cand.get("food", ""))
    supplier, _ = parse_entity_cell(cand.get("supplier", ""))
    maker, _ = parse_entity_cell(cand.get("maker", ""))
    upstream = supplier or maker

    if not is_clean_entity_name(merchant, allow_pdf_soft=pdf_soft) or DIRTY_ENTITY_RE.search(merchant):
        return False, "受检单位名称不完整或含风险字符"
    if upstream and (not is_clean_entity_name(upstream, allow_pdf_soft=pdf_soft) or DIRTY_ENTITY_RE.search(upstream)):
        return False, "上游名称不完整或含风险字符"
    if len(food) < 2 or len(food) > 80 or NON_FOOD_RE.search(food) or PII_RE.search(food):
        return False, "商品名称无效或为非食品餐具"

    published = valid_date(cand.get("published") or notice.get("published", ""))
    day = valid_date(cand.get("day", ""))
    if not published or not day or day > published:
        return False, "发布日期或批次日期无效"

    url = clean_str(cand.get("url", ""))
    attachment = clean_str(cand.get("attachment", ""))
    for u in (url, attachment):
        if not u:
            return False, "缺少官方出处或附件链接"
        parts = urlsplit(u)
        if parts.scheme != "https" or not (parts.hostname or "").endswith(".gov.cn"):
            return False, "出处非 HTTPS 政府域名"

    finding = clean_str(cand.get("finding", ""))
    if not finding or "【公式待核】" in finding or PII_RE.search(finding):
        return False, "检验项目缺失或含异常字符"

    return True, "ok"


def stable_id(prefix: str, *parts: str) -> str:
    h = hashlib.sha256("|".join(parts).encode("utf-8")).hexdigest()[:12]
    return f"{prefix}-{h}"


def ingest_run(
    run_path: Path,
    *,
    national_path: Path = NATIONAL_JSON,
    assays_path: Path = ASSAYS_JSON,
    meta_path: Path = META_JSON,
    feeds_path: Path = FEEDS_PATH,
    dry_run: bool = False,
    run_url: str = "",
) -> dict:
    report = json.loads(run_path.read_text(encoding="utf-8"))
    national = json.loads(national_path.read_text(encoding="utf-8"))
    assays = json.loads(assays_path.read_text(encoding="utf-8"))
    feeds = json.loads(feeds_path.read_text(encoding="utf-8")) if feeds_path.exists() else {}
    meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.exists() else {}

    notices_by_url = {n["url"]: n for n in report.get("notices", [])}
    attachment_captions = {
        a["url"]: clean_str(a.get("caption", "")) or "抽检不合格产品信息"
        for n in report.get("notices", [])
        for a in n.get("attachments", [])
    }

    areas: dict[str, list[str]] = national["areas"]
    up: dict[str, list] = national["up"]
    down: dict[str, list] = national["down"]
    sources: list[list[str]] = national["sources"]
    rows: list[list] = national["rows"]

    resolver = AreaResolver(areas)
    up_by_name = {norm_key(v[0]): k for k, v in up.items()}
    down_by_name = {norm_key(v[0]): k for k, v in down.items()}
    source_index = {tuple(s): i for i, s in enumerate(sources)}

    existing_row_ids = {r[0] for r in rows}
    existing_samples = {norm_key(r[12]) for r in rows if r[12]}
    existing_identities = {
        (norm_key(down[r[5]][0]), norm_key(r[9]), r[7])
        for r in rows
        if r[5] in down
    }

    added_rows = 0
    skipped_reasons: dict[str, int] = {}
    new_samples_preview: list[dict] = []

    for cand in report.get("candidates", []):
        notice = notices_by_url.get(cand.get("url", ""), {})
        ok, reason = is_eligible(cand, notice)
        if not ok:
            skipped_reasons[reason] = skipped_reasons.get(reason, 0) + 1
            continue

        row_id = stable_id(
            "r",
            cand["url"],
            cand["attachment"],
            str(cand.get("sheet", "")),
            str(cand.get("row", "")),
        )
        sample_id = clean_str(cand.get("sample", ""))
        merchant, merchant_note = parse_entity_cell(cand["merchant"])
        food = clean_str(cand["food"])
        day = valid_date(cand["day"])
        ident = (norm_key(merchant), norm_key(food), day)

        if row_id in existing_row_ids:
            skipped_reasons["已入库(rowId去重)"] = skipped_reasons.get("已入库(rowId去重)", 0) + 1
            continue
        if sample_id and norm_key(sample_id) in existing_samples:
            skipped_reasons["已入库(抽样编号去重)"] = skipped_reasons.get("已入库(抽样编号去重)", 0) + 1
            continue
        if ident in existing_identities:
            skipped_reasons["已入库(同店同品同日去重)"] = skipped_reasons.get("已入库(同店同品同日去重)", 0) + 1
            continue

        supplier_name, supplier_note = parse_entity_cell(cand.get("supplier", ""))
        maker_name, maker_note = parse_entity_cell(cand.get("maker", ""))
        detail_note = "".join(n for n in (merchant_note, supplier_note, maker_note) if n)
        raw_upstream = supplier_name or maker_name
        if raw_upstream and norm_key(raw_upstream) != norm_key(merchant):
            upstream_name = raw_upstream
            origin = "supply" if supplier_name else "label"
            supplier_field = clean_str(cand.get("evidence", "")) if supplier_name else "生产商"
            if origin == "supply" and not supplier_field:
                supplier_field = "供货商"
        elif raw_upstream or SELF_MADE_RE.search(food):
            upstream_name = merchant
            origin = "self"
            supplier_field = "自产或自制"
        else:
            upstream_name = merchant
            origin = "retail"
            supplier_field = "受检直抽"

        feed_info = feeds.get(notice.get("feed", ""), {})
        fallback_prov = feed_info.get("province", "")
        if fallback_prov == "全国":
            fallback_prov = ""

        # Resolve upstream ID (keep retail/self IDs distinct from real upstream producers)
        up_lookup_key = norm_key(upstream_name) if origin in {"supply", "label"} else f"{origin}:{norm_key(upstream_name)}"
        if up_lookup_key in up_by_name:
            up_id = up_by_name[up_lookup_key]
        else:
            id_prefix = "u" if origin in {"supply", "label"} else "us" if origin == "self" else "ur"
            up_id = stable_id(id_prefix, origin, upstream_name)
            while up_id in up:
                up_id = stable_id(id_prefix, origin, upstream_name, str(len(up)))
            u_code, u_basis = resolver.resolve(upstream_name, fallback_prov if origin != "label" else "")
            if not u_code and fallback_prov:
                u_code, u_basis = resolver.resolve(upstream_name, fallback_prov)
            up[up_id] = [upstream_name, u_code, u_basis]
            up_by_name[up_lookup_key] = up_id

        # Resolve merchant ID
        down_key = norm_key(merchant)
        if down_key in down_by_name:
            down_id = down_by_name[down_key]
        else:
            down_id = stable_id("m", merchant)
            while down_id in down:
                down_id = stable_id("m", merchant, str(len(down)))
            m_code, m_basis = resolver.resolve(merchant, fallback_prov)
            down[down_id] = [merchant, m_code, m_basis, infer_merchant_kind(merchant)]
            down_by_name[down_key] = down_id

        # Ensure at least one endpoint has a valid area code for map placement
        if not up[up_id][1] and not down[down_id][1]:
            skipped_reasons["未能识别任何省市区划"] = skipped_reasons.get("未能识别任何省市区划", 0) + 1
            continue

        published = valid_date(cand.get("published") or notice.get("published", ""))
        publisher = infer_publisher(notice, feeds)
        title = clean_str(notice.get("title", "")) or f"{publisher}食品安全监督抽检通告"
        caption = attachment_captions.get(cand["attachment"], "抽检不合格产品信息")
        src_tuple = (publisher, published, title, cand["url"], cand["attachment"], caption)
        if src_tuple in source_index:
            src_idx = source_index[src_tuple]
        else:
            src_idx = len(sources)
            sources.append(list(src_tuple))
            source_index[src_tuple] = src_idx

        locator, fragment = build_locator_and_fragment(cand)
        date_type = cand.get("kind", "批次")
        if date_type not in VALID_DATE_TYPES:
            date_type = "批次"
        issue_summary, cleaned_assays = normalize_assays(cand.get("assays", []), cand.get("finding", ""))
        if not issue_summary:
            skipped_reasons["检验项目标准化后为空"] = skipped_reasons.get("检验项目标准化后为空", 0) + 1
            continue

        category, art = infer_category_art(food)
        mark = clean_str(cand.get("mark", ""))
        if PII_RE.search(mark):
            mark = ""

        # Row tuple with optional 21st element 'auto' marking unverified auto-ingestion
        new_row = [
            row_id,
            src_idx,
            locator,
            fragment,
            up_id,
            down_id,
            origin,
            day,
            date_type,
            food,
            issue_summary,
            mark,
            sample_id,
            category,
            art,
            supplier_field,
            "",
            "",
            detail_note,
            False,
            "auto",
        ]
        rows.append(new_row)
        existing_row_ids.add(row_id)
        if sample_id:
            existing_samples.add(norm_key(sample_id))
        existing_identities.add(ident)

        if cleaned_assays and any(len(a) > 1 for a in cleaned_assays):
            assays[row_id] = cleaned_assays

        added_rows += 1
        new_samples_preview.append(
            {
                "rowId": row_id,
                "published": published,
                "upstream": upstream_name,
                "merchant": merchant,
                "food": food,
                "issue": issue_summary,
                "origin": origin,
            }
        )

    # Sort rows newest published first for consistent diffs, preserving stable order
    now_bj = datetime.now(BEIJING)
    today_bj = now_bj.date().isoformat()
    auto_count = sum(1 for r in rows if len(r) > 20 and r[20] == "auto")
    feed_rows = report.get("feeds", [])
    feeds_read = sum(1 for f in feed_rows if f.get("pages_read"))
    pending_manual = sum(
        1
        for c in report.get("candidates", [])
        if not c.get("reviewed_as") and not c.get("existing")
    ) - added_rows
    pending_manual = max(0, pending_manual)

    next_meta = {
        "reviewedOn": meta.get("reviewedOn", report.get("reviewed_on", today_bj)),
        "autoSyncedOn": today_bj,
        "autoSyncedAt": now_bj.isoformat(timespec="seconds"),
        "autoCount": auto_count,
        "pendingManualCount": pending_manual,
        "feedsRead": feeds_read or meta.get("feedsRead", 0),
        "feedsTotal": len(feeds) or len(feed_rows) or meta.get("feedsTotal", 0),
        "noticesRead": len(report.get("notices", [])),
        "lastAddedCount": added_rows,
        "lastRunUrl": run_url
        or os.environ.get("GITHUB_RUN_URL", "")
        or meta.get("lastRunUrl", "https://github.com/Ynewtime/blackcanteen/actions/workflows/national.yml"),
    }

    if not dry_run:
        if added_rows > 0:
            national_path.write_text(
                json.dumps(national, ensure_ascii=False, separators=(",", ":")) + "\n",
                encoding="utf-8",
            )
            assays_path.write_text(
                json.dumps(assays, ensure_ascii=False, separators=(",", ":")) + "\n",
                encoding="utf-8",
            )
        meta_path.write_text(
            json.dumps(next_meta, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )

    return {
        "added": added_rows,
        "autoTotal": auto_count,
        "pendingManual": pending_manual,
        "skipped": skipped_reasons,
        "preview": new_samples_preview[:15],
        "meta": next_meta,
    }


def verify_auto_rows(
    *,
    national_path: Path = NATIONAL_JSON,
    meta_path: Path = META_JSON,
    row_ids: list[str] | None = None,
    verify_all: bool = False,
    reviewed_on: str = "",
) -> dict:
    """Promote 'auto' rows to 'verified' after manual or AI audit."""
    national = json.loads(national_path.read_text(encoding="utf-8"))
    meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.exists() else {}
    target_ids = set(row_ids or [])
    promoted = 0
    for idx, row in enumerate(national["rows"]):
        if len(row) > 20 and row[20] == "auto":
            if verify_all or row[0] in target_ids:
                national["rows"][idx] = row[:20]
                promoted += 1
    remaining = sum(1 for r in national["rows"] if len(r) > 20 and r[20] == "auto")
    today_bj = reviewed_on or datetime.now(BEIJING).date().isoformat()
    meta["reviewedOn"] = today_bj
    meta["autoCount"] = remaining
    if promoted > 0:
        national_path.write_text(
            json.dumps(national, ensure_ascii=False, separators=(",", ":")) + "\n",
            encoding="utf-8",
        )
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return {"promoted": promoted, "remainingAuto": remaining, "reviewedOn": today_bj}


def latest_run_file(base: Path = NATIONAL_DIR) -> Path:
    runs = sorted((base / "runs").glob("*/run.json"))
    if not runs:
        raise FileNotFoundError(f"未找到采集结果文件：{base / 'runs'}")
    return runs[-1]


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description="高置信度抽检不合格记录自动入库与核对状态管理")
    sub = parser.add_subparsers(dest="cmd")

    p_ingest = sub.add_parser("ingest", help="从 run.json 自动入库高置信度不合格行并标记为 auto")
    p_ingest.add_argument("run", nargs="?", type=Path, help="run.json 路径，省略则取最新一次运行")
    p_ingest.add_argument("--dry-run", action="store_true", help="仅预览将入库条数，不修改文件")
    p_ingest.add_argument("--run-url", default="", help="记录本次 Actions 运行链接")

    p_verify = sub.add_parser("verify", help="将已复核的 auto 记录升级为 verified 人工核实状态")
    p_verify.add_argument("--all", action="store_true", help="将全部 auto 记录标记为已核实")
    p_verify.add_argument("--id", action="append", default=[], help="指定要确认的 rowId")
    p_verify.add_argument("--date", default="", help="更新人工复核日期 YYYY-MM-DD（默认今天）")

    args = parser.parse_args(argv)
    if args.cmd == "verify":
        if not args.all and not args.id:
            parser.error("请指定 --all 或至少一个 --id")
        res = verify_auto_rows(row_ids=args.id, verify_all=args.all, reviewed_on=args.date)
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return 0

    run_file = getattr(args, "run", None) or latest_run_file()
    res = ingest_run(
        run_file,
        dry_run=getattr(args, "dry_run", False),
        run_url=getattr(args, "run_url", ""),
    )
    print(json.dumps(res, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
