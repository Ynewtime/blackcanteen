import type { Source, Category } from '../schema.ts'

export type Citation = Source & { locator: string }
export type CustomerKind = '餐饮' | '商超' | '小店' | '其他'
type RecordedState = 'current' | 'history' | 'ended'
export type SupplyStatus = RecordedState | 'recent' | 'uncertain'
export type TimeKind = 'trade' | 'report' | 'statement' | 'window' | 'unknown'

/** One dated observation of supply. The public catalogue is grouped by supplier
 * and the disclosed customer (branch if given). No inference from network paths. */
export type Supply = {
  id: string // upstream supplier ID
  name: string
  full: string // legal name where available, otherwise only the brand named
  kind: CustomerKind
  place: string
  product: string
  /** Customer-table disclosure. Brand identification is separate from the sale. */
  sale?: { amount: string; brand?: string }
  /** An explicit cross-reference to one failed sample. A sale never implies a match. */
  sample?: { target: string; date: string; role: 'tested' | 'handled'; rowId?: string }
  category?: Category
  closed?: boolean
  state: RecordedState
  timing: TimeKind
  /** A transaction, bounded shipment window, sales period or confirmation of supply.
   * Use '' for unknown. Never put sample, production or publication dates here. */
  when: string
  basis: string
  via?: string
  context?: string // e.g. a sample or an interview date, not a transaction
  note: string
  refs: [Citation, ...Citation[]]
  /** Reviewer's positive evidence for current delivery as of a specific date.
   * Do not derive from recent sales or add for a contract alone. */
  activeOn?: string
}

export type Review = { id: string; summary: string; urls: string[] }
