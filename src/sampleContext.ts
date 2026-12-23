import { isSampleLink, type Link } from './data/schema.ts'
import type { Supply } from './data/downstream/schema.ts'
import type { Relation } from './downstream.ts'
import { incidentFor, index } from './catalog.ts'

export const scopes = {
  linked: '通报可追溯的批次',
  tested: '受检单位',
  handled: '经手或经销该批次',
  unlinked: '未证实关联问题批次',
} as const
export type Scope = keyof typeof scopes
export type Role = Exclude<Scope, 'linked'>

export function sampleRole(row: Relation): Role {
  return row.records.find(r => r.sample)?.sample?.role ?? 'unlinked'
}

export function sampleFor(item:Supply):Link|undefined {
  const ref=item.sample
  if (!ref) return
  const links=index.get(item.id)?.links.filter(l=>l.eventDate===ref.date && l.target.id===ref.target && (!ref.rowId||l.rowId===ref.rowId))
  return links?.length===1?links[0]:undefined
}

// A customer's most recent order and the one the authority tested can differ.
// Keep each observation intact in the timeline. Only an explicit source pointer
// can identify a tested lot. Showing the supplier's history is not a match.
export function sampleContext(row: Relation) {
  const { supplier, latest, records } = row
  const matched = records.filter(s => s.sample)
  const selected = matched[0]?.sample
  const role = sampleRole(row)
  const examples = selected ? matched.map(item => {
    const link=sampleFor(item)
    if (!link) throw Error('抽检资料不能唯一匹配 ' + row.key)
    return link
  }) : (() => {
    const failedLinks = supplier.links.filter(isSampleLink)
    const latestDate = failedLinks[0]?.eventDate ?? supplier.events[0].date
    const byDate = failedLinks.filter(l => l.eventDate === latestDate)
    return byDate.length ? byDate : supplier.links.filter(l => l.eventDate === supplier.events[0].date)
  })()
  const sample = examples[0]
  const incident = (sample && incidentFor(supplier, sample)) ?? supplier.events[0]
  const title = [...new Set(examples.map(l=>l.finding ?? incidentFor(supplier,l)!.title))].join('、')
  const tested = sample.target.fullName || sample.target.name
  const otherShops = examples.some(l => l.target.id !== sample.target.id)
  const unit = otherShops ? [...new Set(examples.map(l => l.target.name))].join('、') : tested
  const shortLabel = role === 'tested' ? matched.length < records.length ? matched.length + ' 笔对应抽检' : '受检单位'
    : role === 'handled' ? '经手方' : latest.sale ? '仅公司交易' : '未证实同批'
  const titleText = role === 'tested' ? records.length > 1 ? '有 ' + matched.length + ' 笔对应不合格样品' : '该单位的受检样品不合格'
    : role === 'handled' ? '通报列明该单位是经手方'
    : latest.sale ? '仅能确认公司间的交易' : '未证实涉及上游的不合格批次'
  const text = describe(latest, role, examples, matched, records.length)
  return { sample, incident, title, unit, shortLabel, titleText, text, role, matched, examples }
}

export function roleLabel(row:Relation, reverse=false) {
  const {shortLabel,role} = sampleContext(row)
  if (reverse && role==='tested') return '下游受检'
  if (reverse && role==='handled') return '下游经手'
  return shortLabel
}

function describe(item: Supply, role: Role, samples: Link[], matched: Supply[], count: number) {
  const sample = samples[0]
  if (role === 'tested') {
    if (count > 1) {
      const items = samples.map(l=>l.period + '的' + l.item.split(' · ')[0] + (l.locator ? '（' + l.locator + '）' : ''))
      return '共 ' + count + ' 笔往来，涉及' + items.join('、') + '。' +
        (matched.length !== count ? '其他记录不能套用此结论。' : '每份结论只适用于所列样品。')
    }
    return sample.note
  }
  if (role === 'handled') return '抽样地点为' + samples.map(l=>l.target.name).join('、') + '。这条记录只说明经手关系，不能据此认定责任。'
  if (item.sale) {
    const recipient = item.sale.brand ? item.name.split('（')[0] + '或' + item.sale.brand + '门店' : '该客户'
    const food = sample.item.split(' · ')[0].replace(/调味料系列$/, '')
    return '财报未列具体品项和批次，不能据此认定' + recipient + '收到了这批' + food + '。'
  }
  if (item.id === 'furun') return '通报涉及 2023 年在北京抽检的猪肉。现有资料没有把这笔供货与当时的样品对应起来。'
  return '公开资料能确认双方有过往来，未能将这笔记录与不合格样品对应。'
}

export function sampleSummary(row: Relation) {
  const { role, title, unit, examples, text } = sampleContext(row)
  const periods = [...new Set(examples.map(l => l.period))].join('、')
  return [scopes[role], text, title, unit, periods, [...new Set(examples.map(l => l.eventDate!))].join('、'),
    examples.map(l=>[l.locator,l.sampleId].filter(Boolean).join(' · ')).join(' / '),
    [...new Set(examples.flatMap(l=>l.sources.map(s=>s.url)))].join(' ')]
}
