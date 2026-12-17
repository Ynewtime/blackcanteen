/** A business and its historical relationships can have very different evidence. */
export type Source = {
  publisher: string
  title: string
  /** Publication date, or year and month for undated attachments. */
  date: string
  url: string
}

export type Subject = {
  id: string
  name: string
  fullName?: string
  /** Alternate names of this entity, suitable for matching a personal block. */
  aliases?: string[]
  /** Products, places, sample codes and other terms that are not names of the entity. */
  keywords?: string[]
}

export type Partner = Subject & {
  kind: '餐饮品牌' | '食品品牌' | '生鲜门店' | '商超零售' | '食品企业' | '批发市场' | '商贸企业'
}

export type Link = {
  target: Partner
  /** Only set when this record identifies a particular incident, never inferred by date. */
  eventDate?: string
  /** Explicitly reported intermediaries, in order. Never traverse the graph to infer these. */
  via?: string[]
  period: string
  item: string
  evidence: '抽检合格' | '抽检不合格' | '交易记录' | '曾经供货' | '间接供货' | '终止合作' | '委托生产' | '销往市场' | '前期加工' | '购销记录'
  note: string
  sources: Source[]
}

export type Status = '调查中' | '已通报' | '已判决' | '已处罚' | '已整改' | '抽检不合格'

export type Incident = {
  date: string
  title: string
  status: Status
  summary: string
  sources: Source[]
}

export type Category = '肉禽及制品' | '果蔬及制品' | '水产海鲜' | '乳品蛋类' | '饼干糕点' | '调味配料'

export type Art = 'pig' | 'steak' | 'cabbage' | 'fish' | 'chicken' | 'pickle' | 'shrimp' | 'cracker'
  | 'cow' | 'pea' | 'bread' | 'ham' | 'milk' | 'oil' | 'eggs' | 'sheep'

export type Supplier = Subject & {
  fullName: string
  area: string
  category: Category
  food: string
  art: Art
  scope?: string
  /** Newest first. A link need not concern any of these problem batches. */
  events: [Incident, ...Incident[]]
  links: Link[]
}

export function source(publisher: string, date: string, title: string, url: string): Source {
  return { publisher, date, title, url }
}
