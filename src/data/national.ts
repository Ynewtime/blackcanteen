import { assayVerdict } from '../health/assays.ts'
import release from './national.json' with { type: 'json' }
import type { Art, Category, Incident, Link, Partner, Place, Source, Supplier } from './schema.ts'
import type { Citation, CustomerKind, Review, Supply } from './downstream/schema.ts'

type Upstream = [name: string, area: string, basis: 'name' | 'addr' | '']
type ProductRow = [
  rowId: string, source: number, locator: string, anchor: string, upstream: string, merchant: string,
  origin: 'case' | 'supply' | 'label' | 'self' | 'retail', date: string, dateType: '购进' | '收货' | '销售' | '生产' | '批次' | '抽样',
  product: string, issue: string, mark: string, sampleId: string, category: Category, art: Art,
  supplierField: string, outcome: string, intermediary: string, explanation: string, closed: boolean,
  reviewStatus?: 'auto',
]
type Release = {
  areas: Record<string, [string,string,string]>
  up: Record<string, Upstream>
  down: Record<string, [...Upstream, Partner['kind']]>
  sources: [string,string,string,string,string,string][]
  extras: Record<string, [source: number, locator: string, produced: string]>
  rows: ProductRow[]
}
// One compact release is shared by the sample catalogue, the supply directory,
// the map and the offline build. The raw tables containing passes stay out of it.
const { up, down, areas, rows, sources, extras } = release as unknown as Release
const customers = new Map<string, Partner>()
const producers = new Map<string, Supplier>()
export const additionalSupplies: Supply[] = []
export const additionalIntermediaries: Record<string, { name: string }> = {}
const placeOf = (code: string, basis: Upstream[2]): Place => {
  const [province,city,district] = areas[code] || ['', '', '']
  return { province, city, district, site: '', code, basis: basis || undefined }
}
const customerKind = (kind: Partner['kind']): CustomerKind => {
  if (kind.startsWith('餐饮')) return '餐饮'
  if (kind === '商超零售') return '商超'
  return ['生鲜门店','零售小店','市场摊位'].includes(kind) ? '小店' : '其他'
}
function titleFor(name: string) {
  // Keep the actual store/branch and geography. Legal names remain available for matching.
  const short = name.replace(/[（(]个体工商户[)）]$/, '')
    .replace(/(?:股份有限|有限责任|有限)公司(?=.+(?:店|分公司)$)/, ' ')
    .replace(/(?:股份有限|有限责任|有限)公司$/, '')
  return short.length < 4 ? name : short
}
function references(n: number, fragment: string): [Source, ...Source[]] {
  const [publisher,date,title,url,attachment,caption] = sources[n]
  const list: [Source,...Source[]] = [{publisher,date,title,url}]
  if (attachment) list.push({publisher,date,title:caption,url:attachment+fragment})
  return list
}
function customer(id: string) {
  const prev = customers.get(id)
  if (prev) return prev
  const [fullName, code, basis, kind] = down[id]
  const result: Partner = { id, name: titleFor(fullName), fullName, place:placeOf(code,basis), kind }
  customers.set(id,result)
  return result
}
function unique<T>(values:T[]) { return Array.from(new Set(values)) }

for (const [rowId, source, primaryLocator, fragment, id, targetId, origin, when, dateType, item, issue,
  mark, sampleId, category, art, supplierField, outcome, via, detail, closed, reviewStatus] of rows) {
  const target = customer(targetId)
  const [fullName,code,basis] = up[id]
  const refs = references(source,fragment)
  const extra = extras[rowId]
  const supplemental = extra && (extra[2] ? '补充抽检表 ' + extra[1] : extra[1])
  const locator = supplemental ? primaryLocator + ' · ' + supplemental : primaryLocator
  if (extra) refs.push(...references(extra[0], ''))
  const eventDate = refs[0].date
  const trade = origin === 'case' || origin === 'supply'
  const directOutlet = origin === 'retail' || origin === 'self'
  const labelRole = origin === 'label' ? (supplierField==='进口商' ? '进口商' : '生产商') : undefined
  const dayKnown = dateType === '购进' || dateType === '收货'
  const assessment = assayVerdict(rowId,issue)
  const finding = item + ' · ' + assessment
  const period = when.replaceAll('-', '.') + ' ' + dateType
  const buying = dayKnown ? '' : '未单列供货日期。'
  const explanation = origin === 'retail'
    ? '官方抽检通告列明该受检单位的不合格样品，未另列标称上游生产或供货企业。' + detail
    : origin === 'self'
    ? '通告列明为受检单位自产、自制或厂内抽检样品。' + detail
    : origin === 'label'
    ? '通报列明标称'+labelRole+'和受检单位。未据此确认双方有直接购销关系。'+detail
    : origin === 'supply'
    ? '抽检表在同一行列明' + supplierField + '和受检单位。' + buying + detail
    : (detail || '监管部门在核查处置公告中确认了这批商品的进货来源。')
  const result = !outcome ? '' : outcome==='立案调查' ? '通告披露时已立案调查。' : '受检方处置结果为' + outcome + '。'
  const note = assessment + '。' + explanation + result
  const viaId = via === '福州朴朴电子商务有限公司' ? 'via-pupu' : 'step-' + rowId
  if (via) additionalIntermediaries[viaId] = {name: via}
  const link: Link = {
    rowId, target, origin, ...(labelRole && {labelRole}), period, eventDate, item, note, finding, issue, art, category,
    evidence: trade ? '购销记录' : '抽检不合格', ...(trade && {test: '抽检不合格' as const, purchase:true}),
    sources: refs, locator, ...(via && {via: [viaId]}), ...(mark && {mark}), ...(sampleId && {sampleId}),
    ...(outcome && {outcome}), ...(reviewStatus === 'auto' && {reviewStatus: 'auto' as const}),
  }
  const incident: Incident = {
    date:eventDate, title:finding, status:'抽检不合格', summary:note, sources:[refs[0]],
  }
  let s = producers.get(id)
  if (!s) {
    s = { id, name:titleFor(fullName), fullName, place:placeOf(code,basis), category, art,
      food:item, ...(origin === 'retail' && {retailOnly: true}), ...(origin === 'self' && {selfProduced: true}),
      events:[incident], links:[] }
    producers.set(id,s)
  } else if (!s.events.some(e=>e.date===eventDate)) s.events.push(incident)
  s.links.push(link)
  // A named label or direct outlet sample does not establish an upstream trade.
  if (!trade || directOutlet) continue
  const place = target.place!
  const citations = refs.map((ref, i) => ({...ref, locator:extra && i > 0 ? extra[1] + (extra[2] ? ' · 生产日期 ' + extra[2] : '') : primaryLocator})) as [Citation,...Citation[]]
  const supply: Supply = {
    id, full:target.fullName!, name:target.name, kind:customerKind(target.kind), category,
    place:unique([place.province,place.city,place.district]).filter(Boolean).join(' · '), product:item,
    state: closed ? 'ended' : 'history', ...(closed && {closed:true}), timing:dayKnown ? 'trade' : 'unknown',
    when:dayKnown ? when : '', basis: dayKnown ? dateType + '日期' : origin==='case' ? '核查确认来源' : '抽检表列明供货方',
    ...(!dayKnown && {context:period}), ...(via && {via}),
    note:explanation + result,
    sample:{target:target.id, date:eventDate, role:'tested',rowId}, refs:citations,
  }
  additionalSupplies.push(supply)
  // This notice expressly identifies the purchasing legal entity and an onward allocation.
  // A generic reference to a head office is not a separate named enterprise.
  if (viaId === 'via-pupu') additionalSupplies.push({
    ...supply, full:via, name:'朴朴超市', kind:'商超', place:'福建 · 福州', via:undefined,
    note:detail, sample:{target:target.id,date:eventDate,role:'handled',rowId},
  })
}

export const additionalSuppliers = [...producers.values()]
export const additionalReviews: Review[] = []
for (const s of additionalSuppliers) {
  const tradeCount = s.links.filter(l=>l.origin==='case' || l.origin==='supply').length
  s.labelledImporter = !s.retailOnly && !s.selfProduced && !tradeCount && s.links.every(l=>l.labelRole==='进口商')
  s.labelledProducer = !s.retailOnly && !s.selfProduced && !tradeCount && s.links.every(l=>l.labelRole==='生产商')
  s.events.sort((a,b)=>b.date.localeCompare(a.date))
  for (const event of s.events) {
    const group = s.links.filter(l=>l.eventDate===event.date)
    if (group.every(l=>l.outcome && /没收违法所得|罚款|给予处罚|减轻处罚|警告/.test(l.outcome) && !/免予|免于|不予/.test(l.outcome))) event.status='已处罚'
    if (group.every(l=>l.outcome==='立案调查')) event.status='调查中'
    if (group.length === 1) continue
    event.title = unique(group.map(l=>l.item)).slice(0,2).join('、') + '等 ' + group.length + ' 条抽检记录'
    event.summary = '同日披露多条记录，请分别核对各样品的抽检项目、受检单位和处置结果。'
    event.sources = [...new Map(group.map(l=>[l.sources[0].url, l.sources[0]])).values()]
  }
  const products = unique(s.links.map(l=>l.item))
  s.food = products[0] + (products.length > 1 ? '等 ' + products.length + ' 种商品' : '')
  if (s.retailOnly) continue
  additionalReviews.push({
    id:s.id, urls:unique(s.links.flatMap(l=>l.sources.map(r=>r.url))),
    summary:s.selfProduced
      ? '通告列明为受检单位自产、自制或厂内抽检样品，未另披露外部下游供货关系。'
      : !tradeCount
      ? '仅记录通报中的标称'+(s.labelledImporter?'进口':s.labelledProducer?'生产':'生产或进口')+'关系，未确认向受检单位直接供货。'
      : '收录 ' + tradeCount + ' 条有明确进货来源的抽检记录。实际购销日期以逐笔披露为准。',
  })
}
