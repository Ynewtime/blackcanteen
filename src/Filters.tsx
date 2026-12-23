import { useMemo, useState } from 'react'
import { Check, ChevronRight, RotateCcw } from 'lucide-react'
import {
  categories, kinds, matches, proofs, recordScopes, reviewFilters, searchCatalog, type Refinements, type Side,
} from './catalog.ts'
import type { Category, Subject } from './data/schema.ts'
import { defaultRegion, regionTree, type Region, type RegionNode, type Scope } from './regions.ts'
import { gradeOptions } from './health/impact.ts'
import { GradeGuide } from './health/Health.tsx'
import { Modal, SearchBox } from './ui.tsx'

export type FilterState = Refinements & { category: Category | '' }
export const initialFilters: FilterState = { category: '', kind: '', proof: '', grade: '', record: '', review: '', region: defaultRegion }
export function preferredFilterSide(next: FilterState, current: Side): Side {
  if (next.kind || next.proof || next.review === 'auto') return 'partner'
  if (next.record === 'cases') return 'supplier'
  return current
}
export const categoryOptions = [{ value: '' as const, label: '全部品类' }, ...categories.map(k => ({ value: k, label: k }))]
const scopes = [
  { value: 'partner', label: '商户所在地' },
  { value: 'supplier', label: '供应商所在地' },
] as const

function Choices<T extends string>({ label, options, value, onChange }: {
  label: string; options: readonly { value: T; label: string }[]; value: T; onChange: (value: T) => void
}) {
  return <div className="choices" role="group" aria-label={label}>
    <h3>{label}</h3>
    <div>
      {options.map(o => <button key={o.value} aria-pressed={value === o.value}
        onClick={() => onChange(o.value)}>{o.label}</button>)}
    </div>
  </div>
}

type Props = {
  filters: FilterState; apply: (filters: FilterState) => void; close: () => void
  query: string; side: Side
}

export function FilterDialog({ filters, query, side, apply, close }: Props) {
  const [draft, set] = useState(filters)
  const { found, partners } = useMemo(() => searchCatalog(query, draft.category, 'curated', draft), [draft, query])
  const who = preferredFilterSide(draft, side)
  return <Modal title="筛选条件" close={close} footer={<>
    <button className="subtle filter-reset" onClick={() => set({ ...initialFilters, region: draft.region })}>
      <RotateCcw size={15} />重置条件
    </button>
    <button className="primary apply" onClick={() => apply(draft)}>
      查看 {who === 'partner' ? partners.length + ' 家商户' : found.length + ' 家供应商'}
    </button>
  </>}>
    <Choices label="记录口径" options={recordScopes} value={draft.record ?? ''}
      onChange={record => set({ ...draft, record, grade: record === 'suspected' ? '' : draft.grade })} />
    <Choices label="核对状态" options={reviewFilters} value={draft.review ?? ''}
      onChange={review => set({ ...draft, review })} />
    <div className="filter-health">
      <Choices label="健康影响等级（仅抽检不合格样品）" options={gradeOptions} value={draft.grade ?? ''}
        onChange={grade => set({ ...draft, grade })} />
      <GradeGuide/>
    </div>
    <Choices label="食品品类" options={categoryOptions} value={draft.category}
      onChange={category => set({ ...draft, category })} />
    <Choices label="商户类型" options={kinds} value={draft.kind}
      onChange={kind => set({ ...draft, kind })} />
    <Choices label="供货依据" options={proofs} value={draft.proof}
      onChange={proof => set({ ...draft, proof })} />
    <p className="helper">
      {draft.kind === 'shops' && '含生鲜门店、零售小店及市场摊位。'}
      {draft.kind === 'fresh' && '含生鲜门店和市场摊位。'}
      {draft.kind === 'stores' && '含小店、摊位、餐饮门店和商超。'}
      同时涵盖抽检不合格样品、官方挂牌督办/查处案件及已披露的风险往来线索；「待人工复核」为每日从监管官网自动采集入库、尚未经人工二次复核的记录。
    </p>
    <p className="sr-only" role="status">符合条件的有 {found.length} 家供应商和 {partners.length} 家商户</p>
  </Modal>
}

function matchesLocation(node: RegionNode, query: string) {
  const short = query.replace(/[省市]/g, '')
  const name = node.key.replaceAll('/', '')
  return matches(query, name) || (!!short.trim() && matches(short, name.replace(/[省市]/g, '')))
}

function regionMatch(node: RegionNode, query: string): boolean {
  return matchesLocation(node, query) || node.children.some(child => regionMatch(child, query))
}

export function RegionPicker({ value, close, apply, suppliers, partners }: {
  value: Region; close: () => void; apply: (region: Region) => void
  suppliers: Subject[]; partners: Subject[]
}) {
  const [scope, setScope] = useState<Scope>(value.scope)
  const [key, choose] = useState(value.key)
  const [query, setQuery] = useState('')
  const [province, select] = useState(value.key.split('/')[0])
  const tree = useMemo(() => regionTree(scope === 'partner' ? partners : suppliers), [scope, partners, suppliers])
  const visible = tree.children.filter(node => regionMatch(node, query))
  const active = visible.find(n => n.name === province) ?? visible[0]
  function changeQuery(text: string) {
    setQuery(text)
    select('')
    function candidates(node: RegionNode): string[] {
      if (node.key && matchesLocation(node, text)) return [node.key]
      return node.children.flatMap(candidates)
    }
    const found = text.trim() ? candidates(tree) : []
    choose(found.length === 1 ? found[0] : '')
  }
  function changeScope(next: Scope) {
    if (next === scope) return
    setScope(next)
    choose('')
    select('')
    setQuery('')
  }
  function selectButton(node: RegionNode, name = node.name) {
    return <button key={node.key} onClick={() => choose(node.key)} aria-pressed={key === node.key}
      aria-label={'选择' + name + node.count + (scope === 'partner' ? '家商户' : '家供应商')} className="geo-pick">{name}
      <span>{key === node.key && <Check size={14} />}{node.count}</span>
    </button>
  }
  const name = key.split('/').at(-1)
  return <Modal title="选择地区" close={close} footer={<>
    <button className="subtle filter-reset" onClick={() => apply(defaultRegion)}>
      <RotateCcw size={15} />全部地区
    </button>
    <button className="primary apply" disabled={!key} onClick={() => apply({ scope, key })}>{key ? '查看' + name : '请选择地区'}</button>
  </>}>
    <div className="region-picker">
      <div className="scope-switch" role="group" aria-label="按什么地区筛选">
        {scopes.map(s => <button key={s.value} aria-pressed={scope === s.value}
          onClick={() => changeScope(s.value)}>{s.label}</button>)}
      </div>
      <p className="helper">{scope === 'partner' ? '按被抽样单位所在地筛选。各分店分开统计。' :
        '按上游企业所在地筛选，被抽样商户可能在其他城市。'}</p>
      <SearchBox query={query} update={changeQuery} placeholder="搜索省份、城市或区县" />
      {active ? <div className="geo-columns">
        <div className="geo-provinces" role="group" aria-label="省份和直辖市">
          {visible.map(n => <button key={n.key} aria-pressed={active === n} onClick={() => {
            select(n.key)
            choose(n.key)
          }}>{n.name}<ChevronRight size={14} /></button>)}
        </div>
        <div key={active.key} className="geo-cities" role="group" aria-label="城市和区县">
          {selectButton(active, active.name + '全域')}
          {active.children.filter(n => regionMatch(n, query)).map(n =>
            <div key={n.key} className="city-group">
              {selectButton(n)}
              {!!n.children.length && <div className="districts">
                {n.children.filter(c => regionMatch(c, query)).map(c => selectButton(c))}
              </div>}
            </div>)}
        </div>
      </div> : <p className="geo-empty">当前结果中没有符合的地区。请换个地名或清除其他筛选。</p>}
      <p className="helper geo-foot">数字为当前条件下已收录的{scope === 'partner' ? '商户' : '供应商'}数。只展示资料可确认的层级。</p>
    </div>
  </Modal>
}
