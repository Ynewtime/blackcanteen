import type { Citation, Supply } from './schema.ts'

const interview: Citation = {
  publisher: '蓝鲸新闻 · 东方财富', date: '2026-12-11',
  title: '哈尔滨两家屠宰企业及白条肉在京销售情况调查',
  url: 'https://finance.eastmoney.com/a/202612113953919846.html',
  locator: '北京祥云彩旺负责人采访',
}
const shipments: Citation = {
  publisher: '澎湃新闻（金股讯转载）', date: '2026-12-11', title: '追踪濒死病猪宰销产业链（上）',
  url: 'https://jinguxun.com/article/news/11228156',
  locator: '「深夜运输」段，跟车记录及「智慧龙牧」平台销售明细',
}

function shipment(full: string, when: string, basis: string, note: string): Supply {
  const period = when.includes('/')
  const ledger = { ...interview, locator: '报道援引交易记录，列明山东三家收货方及合计发货区间' }
  return {
    id: 'furun', name: full.replace('有限公司', ''), full, kind: '其他', product: '猪胴体',
    place: full.startsWith('临沂') ? '山东 · 临沂' : '山东 · 日照 · 莒县',
    state: 'history', timing: period ? 'window' : 'trade', basis, when,
    context: period ? undefined : '三家合计发货区间为 2026-08-18 至 2026-12-01',
    note: period ? note : note + '12 月 1 日是三家合计统计截止日，未披露单家末次收货日。',
    refs: period ? [ledger, shipments] : [shipments, ledger],
  }
}

function store(name: string, full: string, district: string, product: string, date: string, note: string, citation: Citation, stopped = false): Supply {
  return {
    id: 'fengshi', name, full, kind: '商超', place: '河南 · 郑州 · ' + district, product,
    state: stopped ? 'ended' : 'history', timing: 'trade', when: date, basis: '购进', note, refs: [citation],
  }
}

export const tracing: Supply[] = [
  {
    id: 'furun', name: '北京祥云彩旺', full: '北京祥云彩旺商贸有限公司', kind: '其他', place: '北京',
    product: '白条肉', state: 'history', timing: 'unknown', when: '', basis: '受访方确认曾购销',
    context: '2026-12-11 采访', via: '未具名批发商',
    note: '商户负责人确认曾销售福润的白条肉，经批发商运到市场后选购。未披露进货日期、批次或具体餐饮客户。', refs: [interview],
  },
  shipment('临沂宏康食品有限公司', '2026-10', '跟车到厂卸货', '报道列明 8 月 18 日开始供货。10 月下旬记者跟车到临沂并目击卸货，按月列示。'),
  shipment('临沂宝利食品有限公司', '2026-09-26', '单笔供货', '报道列明当日供货 41,600 公斤。'),
  shipment('日照福之源食品有限公司', '2026-08-18/2026-12-01', '发货区间内列名', '报道将日照福之源列为这一期间的三家收货方之一，未披露该公司的单笔数量和收货日。'),
  store('丹尼斯新郑玉前路店', '郑州丹尼斯生活广场有限公司新郑玉前路分公司', '新郑市',
    '生姜 · 15 公斤', '2025-07-28',
    '新郑市监管部门查明该店从万邦农产品物流园的冯氏配送购入。门店保存了购进凭证和供货商营业执照。',
    { publisher: '新郑市市场监管局', date: '2025-10-10', title: '不合格食品核查处置通告 2025 年第 9-3 期',
      url: 'https://public.xinzheng.gov.cn/D49Y/10002317.jhtml', locator: '第七项（二）· 新郑玉前路分公司店' }),
  store('全日鲜龙湖泰山店', '郑州市全日鲜生活便利店有限公司龙湖泰山店', '新郑市',
    '黄瓜 · 20 公斤', '2025-06-21',
    '通报分别列出购进日、数量和万邦物流园供货企业。6 月 23 日为抽样日。',
    { publisher: '新郑市市场监管局', date: '2025-10-10', title: '不合格食品核查处置通告 2025 年第 9-1 期',
      url: 'https://public.xinzheng.gov.cn/D49Y/10002237.jhtml', locator: '第六项（二）（四）· 检验报告 F2025062309023' }),
  store('全日鲜第十九大街店', '郑州市全日鲜生活便利店有限公司（经开区门店）', '经开区',
    '水洗生姜 · 5 公斤', '2024-12-03',
    '通告第四项标题写「第十九大街店店」，正文写「第十九店」。同项只记一家。供货商、进货票据和数量均见调查段落。',
    { publisher: '郑州经开区市场监管局', date: '2025-02-17', title: '17 批次不合格食品核查处置通告 2025 年第 1 期',
      url: 'https://public.zzjkq.gov.cn/D49Y/9076648.jhtml', locator: '打开网页所附 Word 文档，第四项（二）' }),
  store('全日鲜长椿路二店', '郑州市全日鲜生活便利店有限公司长椿路二店', '中原区',
    '姜 · 5 公斤', '2024-08-13',
    '通报列明购进日期、供货方与数量，记录门店在整改时停止向该批食品的采购处采买。未披露确切停采日，后续是否恢复采购未知，仅限这家门店。',
    { publisher: '郑州市中原区市场监管局', date: '2024-12-13', title: '食品安全抽检不合格核查处置通告第十六期',
      url: 'https://public.zhongyuan.gov.cn/D49Y/8890828.jhtml', locator: '第十五项（一）至（三）· 购进和停止采买' }, true),
]
