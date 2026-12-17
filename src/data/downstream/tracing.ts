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
]
