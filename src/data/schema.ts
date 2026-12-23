/** A business and its historical relationships can have very different evidence. */
export type Source = {
  publisher: string
  title: string
  /** Publication date, or year and month for undated attachments. */
  date: string
  url: string
}

/** Only documented geographic levels are recorded. For municipalities, city = province. */
export type Place = {
  province: string
  city: string
  district: string
  site: string
  /** Administrative grouping, never the coordinates of a business. */
  basis?: 'name' | 'addr'
  code?: string
}

export function place(province: string, city = '', district = '', site = ''): Place {
  if (!city && ['北京', '上海', '天津', '重庆'].includes(province)) city = province
  return { province, city, district, site }
}

export type Subject = {
  id: string
  name: string
  fullName?: string
  /** Alternate names of this entity, suitable for matching a personal block. */
  aliases?: string[]
  /** Products, places, sample codes and other terms that are not names of the entity. */
  keywords?: string[]
  place?: Place
}

export type Partner = Subject & {
  kind: '餐饮品牌' | '食品品牌' | '生鲜门店' | '商超零售' | '食品企业' | '批发市场' | '商贸企业'
    | '餐饮企业' | '餐饮门店' | '零售小店' | '市场摊位' | '网店'
}

export type Link = {
  target: Partner
  /** Only set when this record identifies a particular incident, never inferred by date. */
  eventDate?: string
  /** Explicitly reported intermediaries, in order. Never traverse the graph to infer these. */
  via?: string[]
  period: string
  /** End of a documented interval, otherwise the displayed date or month in period. */
  through?: string
  item: string
  evidence: '抽检合格' | '抽检不合格' | '交易记录' | '曾经供货' | '间接供货' | '终止合作' | '委托生产' | '销往市场' | '前期加工' | '购销记录'
  note: string
  sources: Source[]
  /** Optional independent evidence of actual purchase or sale beyond a sampling record. */
  purchase?: boolean
  /** When a transaction and an outcome are both documented for the same lot. */
  test?: '抽检合格' | '抽检不合格'
  /** Attachment, row and published identifier. Never show a sample ID as a product barcode. */
  locator?: string
  sampleId?: string
  /** Precise finding when one dated event covers different products or analytes. */
  finding?: string
  mark?: string
  /** Source-row identity for repeat inspections of the same unit on one date. */
  rowId?: string
  category?: Category
  art?: Art
  issue?: string
  outcome?: string
  origin?: 'case' | 'supply' | 'label' | 'self' | 'retail'
  labelRole?: '生产商' | '进口商'
  /** 'verified' = 人工复核确认，'auto' = 每日采集自动入库待人工复核 */
  reviewStatus?: 'verified' | 'auto'
}

export type Status = '挂牌督办' | '调查中' | '已通报' | '已判决' | '已处罚' | '已整改' | '抽检不合格'

export function isSampleLink(l?: Link): boolean {
  return !!l && (l.test === '抽检不合格' || l.evidence === '抽检不合格')
}

export function isCaseEvent(e?: Incident): boolean {
  return !!e && e.status !== '抽检不合格'
}

export function isAutoLink(l?: Link): boolean {
  return l?.reviewStatus === 'auto'
}

export type Incident = {
  date: string
  title: string
  status: Status
  summary: string
  sources: Source[]
}

export type Category = '肉禽及制品' | '果蔬及制品' | '水产海鲜' | '乳品蛋类' | '粮食及糕点' | '调味配料' | '茶饮及冷食' | '坚果及炒货'
  | '饮料及饮用水' | '营养及特殊食品' | '酒类' | '食用油脂' | '豆制品' | '糖果及蜂产品' | '其他食品'

export type Art = 'pig' | 'steak' | 'cabbage' | 'fish' | 'chicken' | 'pickle' | 'shrimp' | 'cracker'
  | 'cow' | 'pea' | 'bread' | 'ham' | 'milk' | 'oil' | 'eggs' | 'sheep'
  | 'ginger' | 'chili' | 'mango' | 'cucumber' | 'tea' | 'popsicle' | 'sauce' | 'noodles'
  | 'orange' | 'bayberry' | 'mulberry' | 'chives' | 'celery' | 'sprouts' | 'seeds' | 'spinach' | 'corn'
  | 'wing' | 'spices' | 'hotpot' | 'kelp' | 'snowpea' | 'broccoli' | 'carrot' | 'fig'
  | 'produce' | 'drink' | 'wine' | 'sweet' | 'package'

export type Supplier = Subject & {
  fullName: string
  place: Place
  category: Category
  food: string
  art: Art
  scope?: string
  /** The published inspection names this entity as the labelled producer. */
  labelledProducer?: boolean
  labelledImporter?: boolean
  /** Sampled directly at a retail/catering outlet with no named upstream manufacturer. */
  retailOnly?: boolean
  /** Factory self-sampled or restaurant self-made food. */
  selfProduced?: boolean
  /** Newest first. A link need not concern any of these problem batches. */
  events: [Incident, ...Incident[]]
  links: Link[]
}

/** Roles printed in the notice imply no direct trade or assignment of blame. */
export function noticeRole(s:Supplier, l?:Link) {
  if (s.retailOnly || l?.origin === 'retail') return '受检单位直抽'
  if (s.selfProduced || l?.origin === 'self') return '自产 / 自制'
  if (l?.labelRole) return '标称'+l.labelRole
  if (s.labelledImporter) return '标称进口商'
  if (s.labelledProducer || l?.origin==='label') return '标称生产商'
  return ''
}

export function source(publisher: string, date: string, title: string, url: string): Source {
  return { publisher, date, title, url }
}
