import { merchant, sampleRow } from './records.ts'
import { place, source, type Art, type Category, type Incident, type Link, type Partner, type Place, type Supplier } from './schema.ts'

// In these particular rows the authority names the supplier in the last column
// and explicitly labels the date as a purchase date. Entries that merely name
// an unspecified third party or show a production date are excluded from buys.
function report(date: string, issue: number, doc: string, failed: string, passed = '') {
  const key = date.replaceAll('-', '')
  const title = date.slice(0, 4) + ' 年第 ' + issue + ' 期食品抽检通告'
  const url = 'https://scjg.jl.gov.cn/jianguan/spcj/' + key.slice(0, 6) + '/'
  const publisher = '吉林省市场监管厅'
  const notice = source(publisher, date, title, url + 't' + key + '_' + doc + '.html')
  function table(bad: boolean, page: number) {
    const file = bad ? failed : passed
    if (!file) throw new Error('Missing attachment for ' + title)
    return source(publisher, date, title + (bad ? ' · 附件 3 不合格信息' : ' · 附件 4 合格信息'),
      url + 'P0' + file + '.pdf#page=' + page)
  }
  return { notice, table }
}

const jl2406 = report('2024-05-14', 6, '8908075', '20240514355963509218')
const jl2411 = report('2024-07-30', 11, '8939874', '20240730310803815505')
const jl2412 = report('2024-08-26', 12, '8967694', '20240826406058461005')
const jl2505 = report('2025-07-30', 5, '9291244', '', '20250730324833331628')
const jl2506 = report('2025-08-20', 6, '9306620', '', '20250820324823434430')
const jl2509 = report('2025-10-30', 9, '9343819', '', '20251030312954313418')
const jl2511 = report('2025-12-16', 11, '9374201', '20251216320249485758', '20251216320249614651')
const jl2512 = report('2025-12-29', 12, '9384497', '20251229318429461196', '20251229318429559911')
const jl2601 = report('2026-02-06', 1, '9416717', '20260209330624162992', '20260209330624290940')

type Result = { link: Link; event?: Incident }
function buy(ref: ReturnType<typeof report>, page: number, serial: number, target: Partner,
  date: string, item: string, issue?: string, findings?: string): Result {
  const failed = !!issue
  const { notice } = ref
  const sources = [notice, ref.table(failed, page)]
  const link: Link = {
    target, sources, period: date.replaceAll('-', '.') + ' 购进', item, purchase: true, evidence: '购销记录',
    locator: '附件 ' + (failed ? 3 : 4) + ' 第 ' + serial + ' 项 · 第 ' + page + ' 页',
    test: failed ? '抽检不合格' : '抽检合格', eventDate: failed ? notice.date : undefined,
    note: (findings ?? '该份样品合格。') + '表中明确列出供应商和购进日期，仅限该份样品。',
  }
  if (!issue) return { link }
  return { link, event: {
    date: notice.date, title: item + issue, status: '抽检不合格', sources,
    summary: target.name + '购进的' + item + '被抽检。' + findings + '监管部门在备注栏列出供货方，未在该行认定责任环节。',
  } }
}

const veg = '果蔬及制品'
const nuts = '坚果及炒货'
function wholesaler(id: string, name: string, fullName: string, area: Place, category: Category, art: Art,
  ...rows: Result[]): Supplier {
  const events = rows.flatMap(row => row.event ? [row.event] : [])
  if (!events.length) throw new Error('Missing incident for ' + fullName)
  const links = rows.map(row => row.link)
  const products = [...new Set(rows.filter(r => r.event).map(r => r.link.item))]
  return {
    id: 'jl-' + id, name, fullName, place: area, category, food: products.join('、'), art, links,
    events: [events[0], ...events.slice(1)],
    scope: '表中备注栏列明供应商，日期栏明确标为购进日期。请逐项核对商品、抽检结果和原文序号。',
  }
}

const ruijiang = merchant('cc-ruijiang', '瑞江水果摊床', '长春市瑞江水果摊床', '市场摊位',
  '吉林', '长春', '高新开发区', '林园路市场 B 区 066 号')
const haiqin = merchant('cc-haiqin', '海琴水果摊床', '高新园区林园路市场海琴水果摊床', '市场摊位',
  '吉林', '长春', '高新开发区', '林园路市场水果类柜台')
const jiangyoufu = merchant('ps-jiangyoufu', '江有富食品超市', '磐石市东宁街江有富食品超市', '零售小店',
  '吉林', '吉林市', '磐石市', '东宁街商贸城北方购物广场二楼')
const wan = merchant('jl-wankelong', '永鑫万客隆昌邑分公司', '吉林市永鑫万客隆商贸集团有限公司昌邑区分公司', '商超零售',
  '吉林', '吉林市', '昌邑区', '吉林大街 518 号吉林万达广场 2F-A')
const hai = merchant('jl-haizhiyuan', '海之源海鲜批发店', '吉林市昌邑区海之源海鲜批发店', '生鲜门店',
  '吉林', '吉林市', '昌邑区')
const sanjia = merchant('yt-sanjia', '伊通三佳超市', '伊通满族自治县伊通镇三佳超市', '零售小店',
  '吉林', '四平', '伊通满族自治县', '伊通镇中华东路北侧综合市场')
const songjia = merchant('cc-songjia', '宋家大福源生鲜超市', '宽城区宋家大福源生鲜超市', '生鲜门店',
  '吉林', '长春', '宽城区')
const caogen = merchant('tn-caogen', '草根儿便利店玫瑰园分店', '洮南市草根儿便利店玫瑰园分店', '零售小店',
  '吉林', '白城', '洮南市', '繁荣西路玫瑰园小区 15 号楼东数第 5 至 7 户')

// This row lists a labelled producer, not a verified purchase.
export const yongyiSample = sampleRow(
  merchant('ys-xinming', '鑫铭调料烟酒杂菜商店', '榆树市鑫铭调料烟酒杂菜商店', '零售小店', '吉林', '长春', '榆树市'),
  '2025-01-17', '芝麻调味油 · 450 毫升/瓶', jl2506.table(false, 562), '附件 4 第 2805 项 · 第 562 页',
)
yongyiSample.sources.unshift(jl2506.notice)
export const jilin: Supplier[] = [
  wholesaler('daiying', '长春代赢果业', '长春市代赢果业有限公司', place('吉林', '长春'), veg, 'orange',
    buy(jl2601, 1, 1, ruijiang, '2026-01-05', '橙子', '苯醚甲环唑不合格', '苯醚甲环唑为 0.33 mg/kg，限值 0.2 mg/kg。'),
    buy(jl2601, 318, 635, ruijiang, '2026-01-12', '草莓'),
    buy(jl2601, 319, 636, ruijiang, '2026-01-10', '蓝莓'),
    buy(jl2601, 319, 637, ruijiang, '2026-01-10', '香蕉'),
    buy(jl2601, 325, 649, ruijiang, '2026-01-09', '丑橘')),
  wholesaler('guojunwang', '长春果郡王食品部', '长春市宽城区果郡王食品部', place('吉林', '长春', '宽城区'), veg, 'orange',
    buy(jl2601, 1, 2, haiqin, '2026-01-10', '橙子', '苯醚甲环唑不合格', '苯醚甲环唑为 0.33 mg/kg，限值 0.2 mg/kg。'),
    buy(jl2601, 321, 640, haiqin, '2026-01-08', '沃柑')),
  wholesaler('chunli', '磐石春丽蔬菜', '磐石市春丽蔬菜销售有限公司', place('吉林', '吉林市', '磐石市'), veg, 'ginger',
    buy(jl2512, 1, 3, jiangyoufu, '2025-10-29', '姜', '两项农药残留超标', '吡虫啉为 2.14 mg/kg，噻虫胺为 0.48 mg/kg，两项均超标。另一期表内的“鲜姜”为另一条抽样记录。'),
    buy(jl2512, 84, 606, jiangyoufu, '2025-10-29', '土韭菜'),
    buy(jl2512, 84, 608, jiangyoufu, '2025-10-29', '山东韭菜'),
    buy(jl2511, 9, 121, jiangyoufu, '2025-10-29', '油麦菜'),
    buy(jl2511, 9, 122, jiangyoufu, '2025-10-29', '尖椒'),
    buy(jl2511, 11, 143, jiangyoufu, '2025-10-29', '鲜姜'),
    buy(jl2511, 11, 151, jiangyoufu, '2025-10-29', '土豆'),
    buy(jl2511, 161, 2363, jiangyoufu, '2025-10-29', '大白菜')),
  wholesaler('sunshi', '松原孙氏姜蒜批发', '松原市经济技术开发区孙氏姜蒜批发商店', place('吉林', '松原', '经济技术开发区'), veg, 'ginger',
    buy(jl2511, 2, 4, merchant('sy-xincheng', '松原新诚草根商贸', '松原市新诚草根商贸有限公司', '商贸企业',
      '吉林', '松原', '宁江区', '新城西路 138 号'), '2025-09-22', '姜', '毒死蜱和噻虫胺不合格',
      '毒死蜱为 0.20 mg/kg，噻虫胺为 0.90 mg/kg，均高于限值。'),
    buy(jl2509, 77, 661, merchant('da-jinhua', '草根儿锦华商贸', '大安市草根儿锦华商贸有限公司', '商贸企业',
      '吉林', '白城', '大安市'), '2025-08-29', '姜'),
    buy(jl2509, 294, 2595, merchant('sy-niyao', '倪窑草根商贸', '松原市倪窑草根商贸有限公司', '商贸企业',
      '吉林', '松原'), '2025-08-19', '姜'),
    buy(jl2509, 295, 2598, merchant('sy-fanhua', '中东新天地繁华超市', '松原市中东新天地购物公园繁华超市', '商超零售',
      '吉林', '松原'), '2025-08-20', '姜')),
  wholesaler('fengshun', '宽城沣顺海鲜行', '宽城区沣顺海鲜行', place('吉林', '长春', '宽城区'), '水产海鲜', 'fish',
    buy(jl2511, 2, 5, merchant('fy-hongyang', '红洋海鲜商店', '扶余市三岔河镇红洋海鲜商店', '生鲜门店',
      '吉林', '松原', '扶余市', '三岔河镇振瀛大路志远尚城 A 栋西数 2 号底商'),
      '2025-09-29', '鲈鱼', '恩诺沙星超标', '恩诺沙星为 150 μg/kg，限值 100 μg/kg。')),
  wholesaler('zhengguo', '盖州政国水产', '盖州市政国水产品有限公司', place('辽宁', '营口', '盖州市'), '水产海鲜', 'shrimp',
    buy(jl2511, 2, 7, merchant('hd-ningmeng', '金叁角开心生鲜柠檬店', '桦甸金叁角开心生鲜有限公司柠檬店', '生鲜门店',
      '吉林', '吉林市', '桦甸市', '明桦街道阳光嘉园宏森木业 11、12 门'),
      '2025-10-08', '20/30 大虾', '二氧化硫残留超标', '二氧化硫残留量为 0.175 g/kg，限值 0.1 g/kg。')),
  wholesaler('tongxinda', '昌邑通鑫达水果批发', '吉林市昌邑区通鑫达水果批发行', place('吉林', '吉林市', '昌邑区'), veg, 'bayberry',
    buy(jl2412, 2, 11, merchant('jl-shengheyuan', '盛合源水果副食商店', '吉林市昌邑区盛合源水果副食商店', '零售小店',
      '吉林', '吉林市', '昌邑区', '四川街果窖旁 112 号'),
      '2024-05-09', '杨梅', '两项添加剂不合格', '检出该产品不得使用的脱氢乙酸及其钠盐、糖精钠。'),
    buy(jl2509, 49, 439, hai, '2025-08-24', '叶桔'),
    buy(jl2509, 50, 442, hai, '2025-08-24', '澳桔')),
  wholesaler('bairan', '吉林市百然商贸', '吉林市百然商贸有限公司', place('吉林', '吉林市'), veg, 'celery',
    buy(jl2412, 2, 5, wan, '2024-05-10', '芹菜', '噻虫胺超标', '噻虫胺为 0.094 mg/kg，限值 0.04 mg/kg。')),
  wholesaler('ronghe', '蒙阴荣合果蔬合作社', '蒙阴县荣合果蔬专业合作社', place('山东', '临沂', '蒙阴县'), veg, 'mulberry',
    buy(jl2412, 2, 12, merchant('bs-guoshi', '郭氏小山冬生鲜超市', '白山市浑江区郭氏小山冬生鲜超市（个体工商户）',
      '生鲜门店', '吉林', '白山', '浑江区', '红旗贸易城一楼右侧 104 门市'),
      '2024-05-09', '桑葚', '脱氢乙酸及其钠盐不合格', '检出脱氢乙酸及其钠盐 0.0172 g/kg，该产品不得使用。')),
  wholesaler('zhangjianling', '绿园张建玲蔬菜', '绿园区张建玲蔬菜经销处', place('吉林', '长春', '绿园区'), veg, 'chives',
    buy(jl2412, 3, 13, sanjia, '2024-05-16', '韭菜', '乐果超标', '乐果为 0.034 mg/kg，限值 0.01 mg/kg。'),
    buy(jl2505, 314, 1878, songjia, '2025-06-08', '油菜'),
    buy(jl2505, 314, 1879, songjia, '2025-06-08', '菠菜'),
    buy(jl2505, 363, 2174, songjia, '2025-06-08', '小白菜')),
  wholesaler('doulai', '绿园都来农副产品', '绿园区都来农副产品经销处', place('吉林', '长春', '绿园区'), veg, 'ginger',
    buy(jl2412, 3, 14, sanjia, '2024-05-16', '姜', '毒死蜱超标', '毒死蜱为 0.16 mg/kg，限值 0.02 mg/kg。供应商栏另列“王志刚姜蒜蒜米批发”。')),
  wholesaler('xiaochun', '梅河口小春蔬菜批发店', '梅河口市小春蔬菜批发店', place('吉林', '通化', '梅河口市'), veg, 'celery',
    buy(jl2412, 3, 15, merchant('lh-dongmei', '冬梅水果蔬菜店', '柳河县五道沟镇冬梅水果蔬菜店', '生鲜门店',
      '吉林', '通化', '柳河县', '五道沟镇本街'),
      '2024-05-30', '芹菜', '毒死蜱超标', '毒死蜱为 0.12 mg/kg，限值 0.05 mg/kg。')),
wholesaler('zhangchuang', '辽源张闯小菜批发', '辽源市西安区张闯小菜批发', place('吉林', '辽源', '西安区'), veg, 'spinach',
    buy(jl2411, 1, 1, merchant('dl-xiongdi', '兄弟生鲜生活购物超市', '东辽县白泉镇兄弟生鲜生活购物超市',
      '生鲜门店', '吉林', '辽源', '东辽县', '白泉镇鑫辉商贸城一楼'),
      '2024-05-13', '菠菜', '氧乐果超标', '氧乐果为 0.17 mg/kg，限值 0.02 mg/kg。')),
  wholesaler('fengdong', '洮南凤东豆芽加工部', '洮南市凤东豆芽加工部', place('吉林', '白城', '洮南市'), veg, 'sprouts',
    buy(jl2411, 1, 2, caogen, '2024-03-18', '黄豆芽', '检出 4-氯苯氧乙酸钠', '检出 4-氯苯氧乙酸钠 0.0468 mg/kg，标准要求不得检出。'),
    buy(jl2406, 3, 8, caogen, '2024-03-18', '绿豆芽', '检出 4-氯苯氧乙酸钠', '检出 4-氯苯氧乙酸钠 0.189 mg/kg，标准要求不得检出。')),
  wholesaler('guohui', '沈阳果汇联采', '沈阳果汇联采科技有限公司', place('辽宁', '沈阳'), veg, 'bayberry',
    buy(jl2411, 1, 3, merchant('gz-fujude', '福聚德超市购物中心', '公主岭市福聚德超市购物中心', '商超零售',
      '吉林', '长春', '公主岭市', '岭东市场农贸大厅'),
      '2024-05-06', '杨梅', '两项添加剂不合格', '检出该产品不得使用的脱氢乙酸及其钠盐、糖精钠。')),
  wholesaler('yanjun', '昌邑艳军水果批发', '吉林市昌邑区艳军水果批发行', place('吉林', '吉林市', '昌邑区'), veg, 'mulberry',
    buy(jl2411, 1, 4, wan, '2024-05-09', '桑葚', '脱氢乙酸及其钠盐不合格', '检出脱氢乙酸及其钠盐 0.0300 g/kg，该产品不得使用。')),
  wholesaler('laohuang', '四平老黄水果批发', '四平市铁东区老黄水果批发行', place('吉林', '四平', '铁东区'), veg, 'bayberry',
    buy(jl2411, 2, 5, merchant('gz-tianshi', '天时生鲜生活超市', '公主岭市怀德镇天时生鲜生活超市',
      '生鲜门店', '吉林', '长春', '公主岭市', '怀德镇中街'),
      '2024-05-21', '杨梅', '糖精钠不合格', '检出糖精钠 0.0256 g/kg，该产品不得使用。')),
  wholesaler('liuwu', '宽城刘五果业店', '宽城区刘五果业店', place('吉林', '长春', '宽城区'), veg, 'mulberry',
    buy(jl2411, 2, 7, merchant('cc-dongdeshun', '东得顺生鲜超市', '经济技术开发区东得顺生鲜超市',
      '生鲜门店', '吉林', '长春', '经济技术开发区', '合肥路南彩虹风景东皇园 1 幢 101 号'),
      '2024-05-08', '桑葚', '两项添加剂不合格', '检出该产品不得使用的脱氢乙酸及其钠盐、糖精钠。')),
  wholesaler('xiangzi', '洮南祥子蔬菜批发店', '洮南市祥子蔬菜批发店', place('吉林', '白城', '洮南市'), veg, 'sprouts',
    buy(jl2406, 2, 7, merchant('tn-jiduoduo', '吉多多多生鲜超市', '洮南市吉多多多生鲜超市', '生鲜门店',
      '吉林', '白城', '洮南市', '松辽南街 273 号'),
      '2024-03-18', '绿豆芽', '检出 4-氯苯氧乙酸钠', '检出 4-氯苯氧乙酸钠 0.0350 mg/kg，标准要求不得检出。')),
  wholesaler('zhangjia', '哈尔滨张家炒货批发部', '哈尔滨市道外区张家炒货批发部', place('黑龙江', '哈尔滨', '道外区'), nuts, 'seeds',
    buy(jl2406, 3, 11, merchant('da-mankelong', '大安满客隆超市', '大安市满客隆超市有限公司', '商超零售',
      '吉林', '白城', '大安市', '新世纪广场 D 厅'),
      '2024-03-06', '瓜子（炒货）', '过氧化值不合格', '过氧化值为 1.2 g/100g，限值 0.80 g/100g。')),
  wholesaler('benben', '南关笨笨瓜子经销处', '南关区笨笨瓜子经销处', place('吉林', '长春', '南关区'), nuts, 'seeds',
    buy(jl2406, 3, 12, merchant('cc-xingchen', '星辰干果店', '宽城区星辰干果店', '市场摊位',
      '吉林', '长春', '宽城区', '新光复路市场 S602 栋 1114 号铺位'),
      '2024-03-18', '原味瓜子（炒货）', '过氧化值不合格', '过氧化值为 2.1 g/100g，限值 0.80 g/100g。')),
]
