import { place, source, type Partner, type Source, type Supplier } from './schema.ts'

const samr = (date: string, size: number, id: string) => source(
  '国家市场监管总局', date, '关于' + size + '批次食品抽检不合格情况的通报',
  'https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/spcjs/art/2026/art_' + id + '.html',
)
const dec = samr('2026-12-04', 67, '72ebc93349174d019025379a91df5c7b')
const jul = samr('2026-07-17', 45, '521adcc06f59439ea02dba9f6909a678')
const jan = samr('2026-01-23', 48, '8b3a41a2c5d940228439667936a19644')
const milk = samr('2026-01-16', 40, 'd2b1a989751a47d488cec5703e9035d8')
const freshProduce = source('国家市场监管总局 · 中国政府网', '2018-10-22', '市场监管总局通告 39 批次食品不合格情况', 'https://app.www.gov.cn/govdata/gov/201810/22/430953/article.html')
const zhejiang = source('浙江省市场监管局', '2026-01-16', '食品安全监督抽检信息通告 2026 年第 1 期 · 第三部分第 1 项', 'https://zjamr.zj.gov.cn/art/2026/1/16/art_1228969898_59050832.html')
const zhejiangTable = source('中国质量新闻网 · 新浪财经', '2026-01-19', '浙江省市场监管局 2026 年第 1 期通告及不合格样品表', 'https://finance.sina.com.cn/jjxw/2026-01-19/doc-inhhvmxv8001412.shtml')

const milkTable = source(milk.publisher, milk.date, '附件 18 · 乳制品监督抽检不合格产品信息',
  'https://www.samr.gov.cn/cms_files/filemanager/1647978232/attach/20261/1c84f58b1aa9448f9c8a8d3ee11246ef.xlsx?fileName=' + encodeURIComponent('附件18 乳制品监督抽检不合格产品信息.xlsx'))
const produceTable = source(freshProduce.publisher, freshProduce.date, '附件 6 · 食用农产品监督抽检不合格产品信息',
  'https://www.gov.cn/fuwu/2018-10/17/5331488/files/68d49db4fbfc4a5a9fcbb3f8b8765604.xlsx')

type Sample = Omit<Supplier, 'events' | 'links'> & {
  outlet: Partner
  title: string
  finding: string
  scope: string
  item: string
  batch: string
  refs: Source[]
  sampleId?: string
  locator?: string
}

// One test report links the labelled producer/importer/supplier to a single sampled outlet.
function sample({ outlet, title, finding, scope, item, batch, refs, sampleId, locator, ...supplier }: Sample): Supplier {
  return {
    ...supplier,
    events: [{ date: refs[0].date, title, status: '抽检不合格', summary: finding, sources: refs }],
    links: [{ target: outlet, eventDate: refs[0].date, item, period: batch, evidence: '抽检不合格',
      locator, sampleId: sampleId ?? finding.match(/抽样编号\s*([A-Za-z0-9]+)/)?.[1], purchase: supplier.id === 'xunxin',
      note: scope, sources: refs }],
  }
}

export const qiming = sample({
  id: 'qiming', labelledProducer: true, name: '福州齐明食品', fullName: '福州齐明食品有限公司',
  place: place('福建', '福州', '闽侯县'), category: '水产海鲜', food: '水产干制品', art: 'fish', keywords: ['闽侯', '巴浪鱼干'],
  title: '巴浪鱼干过氧化值超标',
  finding: '抽检的齐明巴浪鱼干（150 克/包）过氧化值为 2.8 g/100g，标准限值为 0.6 g/100g。标称生产商为福州齐明食品。抽样编号 GJC25000000004532493ZX。',
  outlet: { id: 'pupu', place: place('福建', '福州'), name: '朴朴超市', fullName: '福州朴朴电子商务有限公司', kind: '网店', aliases: ['pupu'] },
  item: '齐明巴浪鱼干', batch: '2026.03.08 生产', scope: '该样品由福州朴朴电子商务有限公司在朴朴超市 App 销售。详见通报第 55 项、附件 10 序号 3。', refs: [dec],
})

export const dingyuan = sample({
  id: 'dingyuan', labelledImporter: true, name: '深圳鼎源进出口', fullName: '深圳市鼎源进出口贸易有限公司',
  place: place('广东', '深圳'), category: '粮食及糕点', food: '进口饼干', art: 'cracker', keywords: ['贝特罗', '意大利'],
  title: '进口薄脆饼干过氧化值超标',
  finding: '一批次贝特罗低糖玉米小麦薄脆饼干（200 克/袋）过氧化值为 1.2 g/100g，标准限值为 0.25 g/100g。鼎源是标称进口商，标称原产国为意大利。抽样编号 GJC26000000361330164ZX。',
  outlet: { id: 'vanguard-xm', place: place('福建', '厦门', '湖里区', 'SM 广场店'), name: '华润万家厦门SM广场店', fullName: '福建华润万家生活超市有限公司厦门SM广场店', kind: '商超零售', aliases: ['华润万家', '万家超市'] },
  item: '贝特罗低糖玉米小麦薄脆饼干', batch: '2025.09.18 生产', scope: '仅对应厦门 SM 广场店销售的这批样品。详见通报第 41 项、附件 17 序号 2。', refs: [dec],
})

export const hema = sample({
  id: 'qiaogeng', name: '赣州巧耕人家', fullName: '赣州巧耕人家农业发展有限公司',
  place: place('江西', '赣州'), category: '果蔬及制品', food: '炒酸菜', art: 'pickle', keywords: ['酸菜'],
  title: '炒酸菜检出禁用防腐剂',
  finding: '抽检的炒酸菜（250 克/盒）检出脱氢乙酸及其钠盐 0.369 g/kg（以脱氢乙酸计），该类食品不得使用。标称生产商为赣州巧耕人家。抽样编号 GBJ25000000002630070ZX。',
  outlet: { id: 'hema-gz', place: place('广东', '广州', '天河区'), name: '盒马鲜生广州天河', fullName: '广州盒马鲜生网络科技有限公司天河区第三分公司', kind: '商超零售', aliases: ['盒马', 'hema', 'Freshippo', '广州盒马', '盒马生鲜'], keywords: ['上海盒马物联网有限公司'] },
  item: '炒酸菜', batch: '2025.02.13 生产', scope: '抽检表列明上海盒马物联网有限公司经销，广州盒马鲜生天河区第三分公司销售。仅涉及该样品。详见通报第 25 项、附件 10 序号 1。', refs: [jan],
})

export const siqixiang = sample({
  id: 'siqixiang', labelledProducer: true, name: '西昌思奇香食品', fullName: '西昌思奇香食品有限责任公司',
  place: place('四川', '凉山', '西昌市'), category: '肉禽及制品', food: '风干鸡肉', art: 'chicken', keywords: ['凉山'],
  title: '风干鸡胸肉纳他霉素超标',
  finding: '标称思奇香生产的香辣味风干鸡胸肉（100 克/袋）检出纳他霉素 42 mg/kg，标准要求低于 10 mg/kg。抽样编号 GBJ26000000263330354ZX。',
  outlet: { id: 'walmart-cd', place: place('四川', '成都', '', '成龙大道店'), name: '沃尔玛成都成龙大道店', fullName: '沃尔玛（四川）百货有限公司成都成龙大道分店', kind: '商超零售', aliases: ['沃尔玛', 'Walmart', '成都沃尔玛'] },
  item: '香辣味风干鸡胸肉', batch: '2026.01.09 生产', scope: '仅对应成都成龙大道分店的该份样品。详见通报第 16 项、附件 4 序号 2。', refs: [jul],
})

export const wujia = sample({
  id: 'wujia', labelledProducer: true, name: '罗源伍佳食品', fullName: '罗源县伍佳食品有限公司',
  place: place('福建', '福州', '罗源县'), category: '水产海鲜', food: '速冻虾串', art: 'shrimp', keywords: ['罗源', '生鲜'],
  title: '甜虾串二氧化硫残留超标',
  finding: '一批次南美甜虾串（速冻调制水产制品，230 克/袋）二氧化硫残留量为 0.498 g/kg，标准限值为 0.1 g/kg。标称生产商为罗源县伍佳食品。抽样编号 GJC26000000238730489ZX。',
  outlet: { id: 'zhongrun', place: place('福建', '福州', '仓山区', '中骏世界城'), name: '中润联华超市', fullName: '福州市仓山区中润联华超市有限公司', kind: '商超零售', keywords: ['中骏世界城'] },
  item: '南美甜虾串', batch: '2026.02.07 生产', scope: '该样品由福州仓山中润联华超市销售，地址位于中骏世界城。详见通报第 18 项、附件 7 序号 2。', refs: [jul],
})

export const xunxin = sample({
  id: 'xunxin', name: '衢州迅鑫供应链', fullName: '衢州迅鑫供应链管理有限公司',
  place: place('浙江', '衢州'), category: '果蔬及制品', food: '鲜蔬', art: 'pea', keywords: ['生鲜', '蔬菜', '豌豆', '农药'],
  title: '荷兰豆多菌灵残留超标',
  finding: '该批次荷兰豆多菌灵检出值为 0.11 mg/kg，标准限值为 0.02 mg/kg，复检维持不合格结论。通告确认衢州迅鑫为供货方，未指明种植者。',
  outlet: { id: 'juanxuan-anji', place: place('浙江', '湖州', '安吉县', '递铺街道'), name: '杭州涓选安吉递铺店', fullName: '杭州涓选网络科技有限公司安吉递铺分公司', kind: '生鲜门店', keywords: ['湖州'] },
  item: '荷兰豆', batch: '2025.09.10 批次', scope: '通告明确记录安吉递铺分公司从衢州迅鑫采购该批次荷兰豆。详见通告第三部分第 1 项。', refs: [zhejiang, zhejiangTable],
})

export const hongxuan = sample({
  id: 'hongxuan', labelledProducer: true, name: '江苏鸿轩农业', fullName: '江苏鸿轩生态农业有限公司',
  place: place('江苏'), category: '乳品蛋类', food: '鸡蛋', art: 'eggs', keywords: ['生鲜', '禽蛋', '优选鸡蛋'],
  title: '优选鸡蛋检出氧氟沙星',
  finding: '市场监管总局 2018 年通告显示，江苏鸿轩生态农业生产的鸿轩农业优选鸡蛋，氧氟沙星项目不符合食品安全国家标准。',
  outlet: { id: 'yonghui-nj', place: place('江苏', '南京', '', '建康路店'), name: '永辉超市南京建康路店', fullName: '江苏永辉超市有限公司南京建康路分公司', kind: '商超零售', aliases: ['永辉', '南京永辉', 'yonghui'] },
  item: '鸿轩农业优选鸡蛋', batch: '2018.10 通告', scope: '该样品来自南京建康路分公司。通告正文第 23 项记录了当次销售和抽检结果，无法据此判断当前供货。', refs: [freshProduce, produceTable],
  locator: '附件 6 第 11 项', sampleId: 'GC18000000440330572',
})

export const fuluosida = sample({
  id: 'fuluosida', labelledImporter: true, name: '福罗斯达供应链', fullName: '绥芬河福罗斯达供应链管理有限公司',
  place: place('黑龙江', '牡丹江', '绥芬河市'), category: '乳品蛋类', food: '纯牛奶', art: 'milk', keywords: ['俄罗斯', '卡拉克季卡有限责任公司', '进口奶'],
  title: '进口全脂牛奶脂肪含量不合格',
  finding: '拜康蓝杯全脂牛奶（纯牛奶）样品的脂肪含量不符合食品安全国家标准。标称生产商为俄罗斯卡拉克季卡有限责任公司，福罗斯达为标称进口商。',
  outlet: { id: 'songshu-sy', place: place('辽宁', '沈阳', '沈河区'), name: '松鼠爱吃折扣仓储超市', fullName: '沈阳市沈河区松鼠爱吃折扣仓储超市', kind: '商超零售', keywords: ['辽宁'] },
  item: '拜康蓝杯全脂牛奶', batch: '2024.02.29 生产', scope: '该份样品由沈阳沈河区松鼠爱吃折扣仓储超市销售。详见通报第 31 项。', refs: [milk, milkTable],
  locator: '附件 18 第 1 项', sampleId: 'GBJ24000000201735571ZX',
})

export const yanglin = sample({
  id: 'yanglin', name: '武汉杨林蔬菜', fullName: '武汉杨林蔬菜种植有限公司',
  place: place('湖北', '武汉'), category: '果蔬及制品', food: '鲜蔬', art: 'cabbage', keywords: ['生鲜', '小白菜', '青菜', '青江菜', '农药'],
  title: '上海青毒死蜱残留不合格',
  finding: '国家市场监管总局通告第 15 项列明，来自武汉杨林蔬菜种植有限公司的一份上海青（普通白菜）样品，毒死蜱项目不符合食品安全国家标准。',
  outlet: { id: 'rt-jianghan', place: place('湖北', '武汉', '江汉区'), name: '大润发武汉江汉', fullName: '武汉大润发江汉超市发展有限公司', kind: '商超零售', aliases: ['大润发', 'RT-Mart', '武汉大润发'] },
  item: '上海青（普通白菜）', batch: '2018.10 通告', scope: '通告将武汉大润发江汉超市发展有限公司列为销售单位，仅对应本次抽检样品。', refs: [freshProduce, produceTable],
  locator: '附件 6 第 3 项', sampleId: 'GC18000000005130415',
})

export const haitianxia = sample({
  id: 'haitianxia', labelledProducer: true, name: '上海海天下冷冻食品', fullName: '上海海天下冷冻食品有限公司',
  place: place('上海'), category: '水产海鲜', food: '带鱼', art: 'fish', keywords: ['生鲜', '冷冻水产'],
  title: '带鱼段地西泮项目不合格',
  finding: '国家市场监管总局通告第 13 项列明，来自上海海天下冷冻食品有限公司的带鱼段，地西泮项目不符合食品安全国家标准。',
  outlet: { id: 'carrefour-hz', place: place('浙江', '杭州'), name: '杭州家乐福超市', fullName: '杭州家乐福超市有限公司', kind: '商超零售', aliases: ['家乐福', 'Carrefour'] },
  item: '带鱼段', batch: '2018.10 通告', scope: '杭州家乐福超市有限公司为通告所列的销售单位，未披露其他门店采购情况。', refs: [freshProduce, produceTable],
  locator: '附件 6 第 1 项', sampleId: 'GC18000000294931154',
})

export const tianyuan = sample({
  id: 'tianyuan', name: '缙云田园食品', fullName: '浙江省缙云县田园食品有限公司',
  place: place('浙江', '丽水', '缙云县'), category: '乳品蛋类', food: '鸡蛋', art: 'eggs', keywords: ['生鲜', '鲜鸡蛋', '杭州益民禽蛋有限公司', '禽蛋'],
  title: '营养鲜鸡蛋氟苯尼考不合格',
  finding: '国家市场监管总局通告第 20 项列明，缙云县田园食品生产的一份营养鲜鸡蛋样品，氟苯尼考项目不符合食品安全国家标准。',
  outlet: { id: 'auchan-hz', place: place('浙江', '杭州'), name: '杭州欧尚超市', fullName: '杭州欧尚超市有限公司', kind: '商超零售', aliases: ['欧尚', 'Auchan'] },
  item: '营养鲜鸡蛋', batch: '2018.10 通告', scope: '公开记录指明杭州益民禽蛋有限公司经销，由杭州欧尚超市有限公司销售。仅记录当时这份样品。', refs: [freshProduce, produceTable],
  locator: '附件 6 第 8 项', sampleId: 'GC18000000294931069',
})
