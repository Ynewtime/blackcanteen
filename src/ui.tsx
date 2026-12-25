import { useEffect, useRef, useState, type HTMLAttributes, type ReactNode } from 'react'
import {
  Apple,
  Ban,
  CalendarDays,
  Candy,
  Check,
  ChevronDown,
  Copy,
  CupSoda,
  ExternalLink,
  FileText,
  MapPin,
  Package,
  Search,
  SearchX,
  Store,
  Wine,
  X,
  type LucideIcon,
} from 'lucide-react'
import { dotDate } from './catalog.ts'
import type { Art, Source, Subject } from './data/schema.ts'
import { useApp } from './state.ts'
import { ModalDialog, Sheet, Tip } from './sdk.tsx'
import markSvg from '../public/mark.svg'

/* -------------------------------------------------------------------------- */
/* Minimal Monochrome Icon Fallbacks (Zero WebP Clipart!)                     */
/* -------------------------------------------------------------------------- */

const artIcons: Partial<Record<Art, LucideIcon>> = {
  produce: Apple,
  package: Package,
  wine: Wine,
  sweet: Candy,
  drink: CupSoda,
}

export function FoodArt({ art }: { art: Art }) {
  const Icon = artIcons[art] ?? Package
  return (
    <span aria-hidden="true" className="geist-entity-glyph">
      <Icon size={15} strokeWidth={1.75} />
    </span>
  )
}

export function OutletArt() {
  return (
    <span aria-hidden="true" className="geist-entity-glyph">
      <Store size={15} strokeWidth={1.75} />
    </span>
  )
}

/* -------------------------------------------------------------------------- */
/* Geist Primitives                                                           */
/* -------------------------------------------------------------------------- */

export function Wordmark() {
  const { resetFilter } = useApp()
  return (
    <button
      type="button"
      className="wordmark"
      onClick={resetFilter}
      aria-label="黑食堂 · 返回全国视图"
    >
      <img src={markSvg} width="22" height="22" alt="" />
      <span>黑食堂</span>
    </button>
  )
}

export type Tone = 'serious' | 'caution' | 'indicator' | 'unclear' | 'auto' | 'success' | 'neutral'

export function StatusDot({
  tone = 'neutral',
  label,
  variant = 'pill',
  title,
  className = '',
}: {
  tone?: Tone
  label?: string
  variant?: 'dot' | 'pill'
  title?: string
  className?: string
}) {
  if (variant === 'dot' || !label) {
    return (
      <span
        className={['geist-dot', `tone-${tone}`, className].filter(Boolean).join(' ')}
        role={label ? 'img' : undefined}
        title={title ?? label}
        aria-hidden={!label ? 'true' : undefined}
        aria-label={label}
      />
    )
  }
  return (
    <span
      className={['geist-pill', `tone-${tone}`, className].filter(Boolean).join(' ')}
      title={title}
    >
      <span className="geist-dot" aria-hidden="true" />
      <span>{label}</span>
    </span>
  )
}

export function Status({ children }: { children: string }) {
  let tone: Tone = 'neutral'
  if (children === '挂牌督办') tone = 'serious'
  else if (children === '抽检不合格') tone = 'caution'
  else if (children === '已处罚' || children === '已判决' || children.startsWith('已处罚')) tone = 'neutral'
  else if (
    children === '调查中' ||
    children === '通报时在调查' ||
    children === '已通报' ||
    children === '已整改'
  ) {
    tone = 'indicator'
  }
  return <StatusDot tone={tone} label={children} />
}

export function ReviewTag({ status }: { status?: 'verified' | 'auto' }) {
  if (status !== 'auto') return null
  return (
    <span
      className="review-tag auto"
      title="由官方市场监管通告自动采集入库，尚未经人工二次复核，请以官方原文为准"
    >
      待人工复核
    </span>
  )
}

export function BlockButton({
  item,
  wide = false,
  compact = false,
}: {
  item: Subject
  wide?: boolean
  compact?: boolean
}) {
  const { selected, toggle } = useApp()
  const active = selected.has(item.id)
  const label = active ? (wide ? '移出黑名单' : '已拉黑') : wide ? '加入黑名单' : '拉黑'
  return (
    <button
      type="button"
      className={[
        'block-button',
        active ? 'is-blocked' : '',
        wide ? 'wide' : '',
        compact ? 'compact' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={(e) => {
        e.stopPropagation()
        toggle(item)
      }}
      title={(active ? '取消拉黑 ' : '拉黑 ') + item.name}
      aria-label={label + ' ' + item.name + (active && !wide ? '，点击取消拉黑' : '')}
      aria-pressed={active}
    >
      {active ? <Check size={13} aria-hidden="true" /> : <Ban size={13} aria-hidden="true" />}
      {!compact && <span>{label}</span>}
    </button>
  )
}

export function CopyButton({
  text,
  label = '复制',
  copiedLabel = '已复制',
  tooltip,
  icon: Icon = Copy,
  size = 'sm',
  variant = 'secondary',
  iconOnly = false,
  className = '',
  onCopied,
}: {
  text: string | (() => string)
  label?: string
  copiedLabel?: string
  tooltip?: string
  icon?: LucideIcon
  size?: 'xs' | 'sm' | 'md'
  variant?: 'secondary' | 'ghost' | 'mono'
  iconOnly?: boolean
  className?: string
  onCopied?: () => void
}) {
  const { notify } = useApp()
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timerRef.current), [])

  async function handleCopy() {
    const value = typeof text === 'function' ? text() : text
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      onCopied?.()
      window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => setCopied(false), 1800)
    } catch {
      notify('浏览器未授予剪贴板权限，请手动复制')
    }
  }

  const button = (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        void handleCopy()
      }}
      aria-label={copied ? copiedLabel : tooltip ?? label}
      className={[
        'copy-button',
        `copy-${variant}`,
        `copy-${size}`,
        copied ? 'is-copied' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {copied ? (
        <Check size={size === 'xs' ? 12 : 14} className="copy-check-icon" aria-hidden="true" />
      ) : (
        <Icon size={size === 'xs' ? 12 : 14} aria-hidden="true" />
      )}
      {!iconOnly && <span>{copied ? copiedLabel : label}</span>}
    </button>
  )

  return (
    <Tip label={copied ? copiedLabel : tooltip ?? label} closeOnPress={false}>
      {button}
    </Tip>
  )
}

export function Kbd({
  children,
  className = '',
  ...rest
}: { children: ReactNode; className?: string } & HTMLAttributes<HTMLElement>) {
  return (
    <kbd className={['geist-kbd', className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </kbd>
  )
}

export function Area({ children }: { children: string }) {
  return (
    <span className="with-icon geist-area">
      <MapPin size={13} aria-hidden="true" />
      <span>{children}</span>
    </span>
  )
}

export function DateText({ value }: { value: string }) {
  return (
    <time className="with-icon date tabular-nums" dateTime={value}>
      <CalendarDays size={13} aria-hidden="true" />
      <span>{dotDate(value)}</span>
    </time>
  )
}

export function Sources({ items }: { items: Source[] }) {
  return (
    <ul className="sources">
      {items.map((s) => (
        <li key={s.url}>
          <a href={s.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
            <FileText size={15} aria-hidden="true" />
            <span>
              <b>{s.title}</b>
              <small className="tabular-nums">
                {s.publisher} · {dotDate(s.date)}
              </small>
            </span>
            <ExternalLink size={13} aria-hidden="true" />
          </a>
        </li>
      ))}
    </ul>
  )
}

export function Empty({
  title,
  hint,
  actions,
  icon: Icon = SearchX,
}: {
  title: string
  hint: string
  actions?: ReactNode
  icon?: LucideIcon
}) {
  return (
    <div className="empty">
      <div className="empty-icon" aria-hidden="true">
        <Icon size={22} strokeWidth={1.6} />
      </div>
      <h3>{title}</h3>
      <p>{hint}</p>
      {actions && <div className="empty-actions">{actions}</div>}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Backward-Compatible Wrappers (For Untouched Legacy Modules)                */
/* -------------------------------------------------------------------------- */

type SelectProps<T extends string> = {
  value: T
  onChange: (value: T) => void
  label: string
  icon?: LucideIcon
  options: readonly { value: T; label: string; count?: number }[]
}

export function SelectControl<T extends string>({
  value,
  onChange,
  label,
  icon: Icon,
  options,
}: SelectProps<T>) {
  return (
    <label className={'select-control' + (options[0]?.value !== value ? ' has-value' : '')}>
      {Icon && <Icon size={14} aria-hidden="true" />}
      <span>{options.find((option) => option.value === value)?.label}</span>
      <ChevronDown size={13} aria-hidden="true" />
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value as T)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
            {option.count !== undefined && '（' + option.count + ' 条）'}
          </option>
        ))}
      </select>
    </label>
  )
}

export function SearchBox({
  query,
  update,
  placeholder,
  onSubmit,
  large,
}: {
  query: string
  update: (value: string) => void
  placeholder: string
  onSubmit?: () => void
  large?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <form
      role="search"
      className={'search-box' + (large ? ' hero-search' : '')}
      onSubmit={(e) => {
        e.preventDefault()
        ref.current?.blur()
        onSubmit?.()
      }}
    >
      <Search size={15} aria-hidden="true" />
      <input
        ref={ref}
        type="search"
        value={query}
        onChange={(e) => update(e.target.value)}
        aria-label={placeholder}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck="false"
        maxLength={100}
        enterKeyHint="search"
      />
      {query && (
        <button
          className="geist-icon-btn clear"
          type="button"
          aria-label="清空搜索"
          onClick={() => {
            update('')
            ref.current?.focus()
          }}
        >
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </form>
  )
}

export function Modal({
  title,
  close,
  children,
  before,
  footer,
  drawer = false,
  className = '',
}: {
  title: string
  close: () => void
  children: ReactNode
  before?: ReactNode
  footer?: ReactNode
  drawer?: boolean
  className?: string
}) {
  if (drawer) {
    return (
      <Sheet open={true} onClose={close} title={title} before={before} footer={footer} className={className}>
        {children}
      </Sheet>
    )
  }
  return (
    <ModalDialog open={true} onClose={close} title={title} before={before} footer={footer} className={className}>
      {children}
    </ModalDialog>
  )
}

export function Notice() {
  return null
}
