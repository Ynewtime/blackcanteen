import { isSampleLink, noticeRole } from './data/schema.ts'
import { impactFields, impactHeaders } from './health/impact.ts'
import { assayVerdict } from './health/assays.ts'
import { csvText } from './merchantCsv.ts'
import { incidentFor } from './catalog.ts'
import { statusLabel, whenLabel } from './downstream.ts'
import { catalogDate, intermediaries } from './data/index.ts'
import type { AtlasItem, AreaPoint } from './atlas.ts'

const where = (p?: AreaPoint) => p ? (p.path.join(' · ') || '地区未披露') : ''
const basis = (p?: AreaPoint) => !p ? '' : p.basis === 'name' ? '按名称归类' : p.basis === 'addr' ? '按公开地址归类' : p.path.length ? '资料所列地区' : '地区未披露'

// Resolve true upstream and downstream endpoints by role so single-point records
// (retail-only direct samples or 0-link cases) never duplicate one party into both columns.
export function mapEndpoints(row: AtlasItem): { up?: AreaPoint; down?: AreaPoint } {
  const up = row.points.find(p => p.role === 'up')
  const down = row.points.find(p => p.role === 'store') ?? row.points.find(p => p.role === 'buyer')
  return { up, down }
}

export function mapBadge(row: AtlasItem) {
  if (!row.link) return row.incident && !row.orders.length ? row.incident.status : '未证实同批'
  if (!isSampleLink(row.link)) return row.link.evidence
  if (row.supplier.retailOnly) return '受检单位直抽'
  if (row.supplier.selfProduced) return '自产 / 自制'
  if (row.labelled) return noticeRole(row.supplier, row.link).slice(0, -1)
  if (row.link.origin === 'case') return '核查处置'
  if (row.orders.some(o => o.sample?.role === 'handled')) return '有经手记录'
  if (row.orders.length) return '列明供货方'
  return '同批抽检'
}

export function finding(row: AtlasItem) {
  const { link: l, supplier: s, incident } = row
  if (!l) return incident?.title ?? ''
  if (l.issue) return assayVerdict(l.rowId ?? '', l.issue)
  return l.finding ?? incidentFor(s, l)?.title ?? ''
}

// One row per selected sample, case or ordinary transaction. Do not export the
// user's query, location, blacklist, profile state, or URL parameters.
export function mapCsv(rows: AtlasItem[]) {
  const header = ['记录类型', '核对状态', '上游全称', '上游地区', '上游位置依据', '经手方或中间环节', '受检单位或往来客户', '对应地区', '位置依据',
    '商品或记录范围', '食品品类', '商标', '检验项目或结论', '记录时间及口径', '抽样编号', '受检方处置', '供货时间', '供货证据时效',
    '披露日期', '发布机构', '原文标题', '原文定位', '原文链接', '补充原文', '记录说明', '记录编号', '整理日期', ...impactHeaders]
  const values = rows.map(row => {
    const { link: l, orders, incident } = row
    const { up, down } = mapEndpoints(row)
    const order = orders.find(o => o.sample?.role === 'tested') ?? orders[0]
    const sources = l?.sources ?? order?.refs ?? incident?.sources ?? row.supplier.events[0].sources
    const via = l?.via?.map(id => intermediaries[id].fullName || intermediaries[id].name) ??
      orders.filter(o => o.sample?.role === 'handled').map(o => o.full)
    return [
      l || incident ? mapBadge(row) : '普通往来，未证实涉及问题批次',
      l?.reviewStatus === 'auto' ? '待人工复核' : '已人工复核',
      up ? up.fullName : '未另列上游', where(up), basis(up),
      via.join(' → ') || order?.via || '',
      down ? down.fullName : '暂未披露具体下游', where(down), basis(down),
      row.product, row.category, l?.mark ?? '', finding(row), l?.period ?? order?.basis ?? incident?.status ?? '', l?.sampleId ?? '', l?.outcome ?? '',
      order ? whenLabel(order) : '未确认购销', order ? statusLabel(order) : '', row.date, sources[0].publisher, sources[0].title,
      l ? l.locator ?? '' : order?.refs[0].locator ?? '', sources[0].url, sources.slice(1).map(s => s.url).join(' '),
      l?.note ?? order?.note ?? incident?.summary ?? '', row.id, catalogDate, ...impactFields(l && isSampleLink(l) ? [l] : []),
    ]
  })
  return csvText([header, ...values])
}
