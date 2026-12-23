import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  Ban, CalendarDays, Check, ChevronDown, ExternalLink, FileText, MapPin, Search,
  SearchX, Store, X, type LucideIcon,
} from 'lucide-react'
import { Apple, Candy, CupSoda, Package, Wine } from 'lucide-react'
import { dotDate } from './catalog.ts'
import type { Art, Source, Subject } from './data/schema.ts'
import { useApp } from './state.ts'
import markSvg from '../public/mark.svg'

// Center of each food spot in the original 1254 × 1254 illustration, plus crop width.
const foodSymbols = { produce:Apple, package:Package, wine:Wine, sweet:Candy, drink:CupSoda }
type Illustrated = Exclude<Art,keyof typeof foodSymbols>
const artCrops: Record<Illustrated, [number, number, number, (true | 'fresh')?]> = {
  pig: [170,195,263], steak: [475,198,273], cabbage: [776,195,258], fish: [1077,202,302],
  chicken: [161,494,263], pickle: [472,497,257], shrimp: [761,501,277], cracker: [1078,502,271],
  cow: [173,787,300], pea: [468,789,278], bread: [762,790,280], ham: [1077,791,305],
  milk: [172,1090,264], oil: [472,1087,269], eggs: [755,1099,254], sheep: [1072,1091,285],
  ginger: [156,188,266,true], chili: [464,181,294,true], mango: [790,183,263,true], cucumber: [1088,190,284,true],
  tea: [159,488,292,true], popsicle: [471,485,286,true], sauce: [779,485,266,true], noodles: [1091,490,293,true],
  orange: [205,211,392,'fresh'], bayberry: [610,210,402,'fresh'], mulberry: [1032,210,404,'fresh'],
  chives: [214,623,408,'fresh'], celery: [625,617,407,'fresh'], sprouts: [1036,625,408,'fresh'],
  seeds: [204,1043,400,'fresh'], spinach: [615,1035,404,'fresh'], corn: [1041,1035,407,'fresh'],
  wing: [154,793,285,true], spices: [463,794,281,true], hotpot: [782,780,291,true], kelp: [1091,795,290,true],
  snowpea: [155,1090,287,true], broccoli: [466,1090,284,true], carrot: [783,1089,293,true], fig: [1090,1092,267,true],
}

export function FoodArt({ art }: { art: Art }) {
  if (art in foodSymbols) {
    const Icon = foodSymbols[art as keyof typeof foodSymbols]
    return <span aria-hidden="true" className="food-art food-symbol"><Icon strokeWidth={1.6}/></span>
  }
  const [cx, cy, size, produce] = artCrops[art as Illustrated]
  const pos = (c: number) => (c - size / 2) * 100 / (1254 - size) + '%'
  return <span aria-hidden="true" className={'food-art' + (produce === 'fresh' ? ' is-fresh' : produce ? ' is-produce' : '')} style={{
    backgroundSize: 125400 / size + '%',
    backgroundPosition: pos(cx) + ' ' + pos(cy),
  }} />
}

export function OutletArt() {
  return <span className="outlet-art"><Store size={24} strokeWidth={1.7} /></span>
}

export function Wordmark() {
  const { go } = useApp()
  return <button className="wordmark" onClick={() => go('home')} aria-label="黑食堂首页">
    <img src={markSvg} width="43" height="42" alt="" />
    <span>黑食堂</span>
  </button>
}

export function BlockButton({ item, wide = false }: { item: Subject; wide?: boolean }) {
  const { selected, toggle } = useApp()
  const active = selected.has(item.id)
  const label = active ? (wide ? '移出黑名单' : '已拉黑') : (wide ? '加入黑名单' : '拉黑')
  return <button
    className={'block-button' + (active ? ' is-blocked' : '') + (wide ? ' wide' : '')}
    onClick={() => toggle(item)}
    title={(active ? '取消拉黑' : '拉黑') + item.name}
    aria-label={label + ' ' + item.name + (active && !wide ? '，点击取消拉黑' : '')}
    aria-pressed={active}
  >
    {active ? <Check size={16} /> : <Ban size={15} />}
    {label}
  </button>
}

export function Status({ children }: { children: string }) {
  let style = 'neutral'
  if (children === '挂牌督办') style = 'urgent'
  else if (children === '抽检不合格') style = 'attention'
  else if (children === '已处罚' || children === '已判决' || children.startsWith('已处罚')) style = 'resolved'
  else if (children === '调查中' || children === '通报时在调查' || children === '已通报' || children === '已整改') style = 'case'
  return <span className={'status ' + style}>{children}</span>
}

export function ReviewTag({ status }: { status?: 'verified' | 'auto' }) {
  if (status !== 'auto') return null
  return <span className="review-tag auto" title="由官方市场监管通告自动采集入库，尚未经人工二次复核，请以官方原文为准">待人工复核</span>
}

export function Area({ children }: { children: string }) {
  return <span className="with-icon"><MapPin size={14} />{children}</span>
}

export function DateText({ value }: { value: string }) {
  return <time className="with-icon date" dateTime={value}>
    <CalendarDays size={14} />{dotDate(value)}
  </time>
}

export function Sources({ items }: { items: Source[] }) {
  return <ul className="sources">
    {items.map(s => <li key={s.url}>
      <a href={s.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
        <FileText size={18} />
        <span><b>{s.title}</b><small>{s.publisher} · {dotDate(s.date)}</small></span>
        <ExternalLink size={15} />
      </a>
    </li>)}
  </ul>
}

type SelectProps<T extends string> = {
  value: T; onChange: (value: T) => void; label: string; icon?: LucideIcon
  options: readonly { value: T; label: string; count?: number }[]
}

export function SelectControl<T extends string>({ value, onChange, label, icon: Icon, options }: SelectProps<T>) {
  return <label className={'select-control' + (options[0].value !== value ? ' has-value' : '')}>
    {Icon && <Icon size={16} />}
    <span>{options.find(option => option.value === value)?.label}</span>
    <ChevronDown size={15} />
    <select aria-label={label} value={value} onChange={e => onChange(e.currentTarget.value as T)}>
      {options.map(option => <option key={option.value} value={option.value}>{option.label}{option.count !== undefined && '（' + option.count + ' 条）'}</option>)}
    </select>
  </label>
}

export function SearchBox({ query, update, placeholder, onSubmit, large } : {
  query: string; update: (value: string) => void; placeholder: string
  onSubmit?: () => void; large?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  return <form role="search" className={'search-box' + (large ? ' hero-search' : '')}
    onSubmit={e => { e.preventDefault(); ref.current?.blur(); onSubmit?.() }}>
    <Search size={large ? 23 : 19} />
    <input ref={ref} type="search" value={query} onChange={e => update(e.target.value)}
      aria-label={placeholder} placeholder={placeholder} autoComplete="off" spellCheck="false" maxLength={100}
      enterKeyHint="search" />
    {query && <button className="icon-button clear" type="button" aria-label="清空搜索"
      onClick={() => { update(''); ref.current?.focus() }}><X size={17} /></button>}
    {large && <button className="primary search-submit">查询</button>}
  </form>
}

export function Empty({ title, hint, actions, icon: Icon = SearchX }: {
  title: string; hint: string; actions?: ReactNode; icon?: LucideIcon
}) {
  return <div className="empty">
    <Icon size={34} strokeWidth={1.65} />
    <h3>{title}</h3><p>{hint}</p>
    {actions && <div className="empty-actions">{actions}</div>}
  </div>
}

export function Modal({ title, close, children, before, footer, drawer = false, className = '' }: {
  title: string; close: () => void; children: ReactNode; before?: ReactNode
  footer?: ReactNode; drawer?: boolean; className?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const label = useId()
  const startedOutside = useRef(false)
  useLayoutEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return <dialog ref={ref} className={[(drawer ? 'drawer' : 'modal'),className].filter(Boolean).join(' ')} aria-labelledby={label}
    onCancel={e => { e.preventDefault(); close() }}
    onPointerDown={e => { startedOutside.current = e.target === e.currentTarget }}
    onClick={e => { if (startedOutside.current && e.target === e.currentTarget) close() }}>
    <div className="modal-content">
      <header className="modal-head">
        {before}<h2 id={label}>{title}</h2>
        <button className="icon-button" onClick={close} aria-label="关闭"><X size={21} /></button>
      </header>
      <div className="modal-scroll">{children}</div>
      {footer && <footer className="modal-foot">{footer}</footer>}
    </div>
  </dialog>
}

export function Notice() {
  const { notice, overlay, focus } = useApp()
  const [parent, setParent] = useState<Element>(document.body)
  useEffect(() => {
    // After React commits, the previous dialog may have been removed.
    setParent(document.querySelector('dialog.modal[open]') || document.querySelector('dialog[open]') || document.body)
  }, [overlay, focus, notice])
  if (!notice) return null
  return createPortal(<div className="toast" role="status">
    <span>{notice.message}</span>
    {notice.undo && <button onClick={notice.undo}>撤销</button>}
  </div>, parent)
}
