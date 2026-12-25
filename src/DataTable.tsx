import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Info,
  MapPin,
  RotateCcw,
  ShieldAlert,
  X,
} from 'lucide-react'
import {
  atlasItems,
  inArea,
  mapDefaults,
  mapHash,
  mapYears,
  matchRows,
  parseMap,
  type AtlasFilter,
  type AtlasItem,
} from './atlas.ts'
import {
  categories,
  connectedTo,
  dotDate,
  entities,
  incidentStatus,
  matches,
  namesOf,
  outlets,
  regionFromQuery,
  subjectFocus,
  type Edge,
  type Outlet,
} from './catalog.ts'
import { catalogDate } from './data/index.ts'
import { isSampleLink, type Category, type Subject } from './data/schema.ts'
import { GradeTag, HealthSearch, Project } from './health/Health.tsx'
import { assessment, gradeOptions } from './health/impact.ts'
import type { Grade } from './health/profiles.ts'
import { finding, mapBadge, mapEndpoints, mapCsv } from './mapExport.ts'
import { downloadCsv } from './merchantCsv.ts'
import {
  ModalDialog,
  Segmented,
  SelectMenu,
  TableRowBody,
  TableRowItem,
  Tip,
  type SelectOption,
} from './sdk.tsx'
import { useApp } from './state.ts'
import { Empty, ReviewTag, StatusDot } from './ui.tsx'
import type { DataTableProps } from './workspaceTypes.ts'

const PAGE_SIZE = 20

type PrimaryRange = 'samples' | 'failed' | 'cases'
type AdvancedRange = '' | 'linked' | 'recent' | 'disposal' | 'labels' | 'other' | 'all'

const PRIMARY_RANGES: readonly { value: PrimaryRange; label: string }[] = [
  { value: 'samples', label: '全部风险' },
  { value: 'failed', label: '抽检不合格' },
  { value: 'cases', label: '涉案督办' },
]

const ADVANCED_RANGE_OPTIONS: readonly SelectOption<AdvancedRange>[] = [
  { value: '', label: '更多口径' },
  { value: 'linked', label: '有供货依据', hint: '样品关联交易' },
  { value: 'recent', label: '近期供货', hint: '近半年记录' },
  { value: 'disposal', label: '核查处置', hint: '含处置结果' },
  { value: 'labels', label: '仅标称生产/进口' },
  { value: 'other', label: '普通往来', hint: '未关联批次' },
  { value: 'all', label: '全部（含普通往来）' },
]

const GRADE_DOT: Record<Grade, string> = {
  serious: '#e5484d',
  caution: '#d97706',
  indicator: '#0070f3',
  unclear: '#71717a',
}

const GRADE_SELECT_OPTIONS: readonly SelectOption<Grade | ''>[] = [
  { value: '', label: '健康等级' },
  ...gradeOptions.slice(1).map((o) => ({
    value: o.value,
    label: o.label,
    dot: o.value ? GRADE_DOT[o.value] : undefined,
  })),
]

const CATEGORY_SELECT_OPTIONS: readonly SelectOption<Category | ''>[] = [
  { value: '', label: '食品品类' },
  ...categories.map((c) => ({ value: c, label: c })),
]

const YEAR_SELECT_OPTIONS: readonly SelectOption<string>[] = [
  { value: '', label: '披露年份' },
  { value: '3y', label: '近三年' },
  ...mapYears.map((y) => ({ value: y, label: `${y} 年` })),
]

const REVIEW_SELECT_OPTIONS: readonly SelectOption<AtlasFilter['review']>[] = [
  { value: '', label: '核对状态' },
  { value: 'verified', label: '已人工复核', dot: '#16a34a' },
  { value: 'auto', label: '待人工复核', dot: '#6d28d9' },
]

const SORT_SELECT_OPTIONS: readonly SelectOption<AtlasFilter['sort']>[] = [
  { value: 'across', label: '跨区优先' },
  { value: 'latest', label: '最新披露' },
  { value: 'earliest', label: '最早披露' },
]

function isPrimaryRange(range: AtlasFilter['range']): range is PrimaryRange {
  return range === 'samples' || range === 'failed' || range === 'cases'
}

function ShareLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  const [manualOpen, setManualOpen] = useState(false)
  const timerRef = useRef<number | undefined>(undefined)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => () => window.clearTimeout(timerRef.current), [])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setManualOpen(true)
      requestAnimationFrame(() => {
        inputRef.current?.focus()
        inputRef.current?.select()
      })
    }
  }

  return (
    <>
      <Tip label={copied ? '已复制分享链接' : '复制当前筛选结果链接'} closeOnPress={false}>
        <button
          type="button"
          className={`copy-button copy-secondary copy-sm${copied ? ' is-copied' : ''}`}
          onClick={() => void handleCopy()}
          aria-label={copied ? '已复制' : '复制链接'}
        >
          {copied ? (
            <Check size={13} className="copy-check-icon" aria-hidden="true" />
          ) : (
            <Copy size={13} aria-hidden="true" />
          )}
          <span>{copied ? '已复制' : '复制链接'}</span>
        </button>
      </Tip>

      <ModalDialog
        open={manualOpen}
        onClose={() => setManualOpen(false)}
        title="手动复制分享链接"
        description="浏览器未授予剪贴板权限，请选中下方链接按 Ctrl/⌘+C 复制。"
        size="sm"
        footer={
          <button
            type="button"
            className="geist-btn geist-btn-primary"
            onClick={() => setManualOpen(false)}
          >
            知道了
          </button>
        }
      >
        <div className="entry-form">
          <label>
            当前筛选分享链接
            <input
              ref={inputRef}
              readOnly
              value={url}
              className="mono"
              aria-label="当前筛选分享链接"
              onFocus={(e) => e.currentTarget.select()}
            />
          </label>
        </div>
      </ModalDialog>
    </>
  )
}

export function DataTable({
  filter,
  rows,
  totalCount,
  activeFilterCount,
  pos,
  chosen,
  hoveredArea,
  onHoverRow,
  onSelectRow,
  onOpenRow,
  onChangeFilter,
  onResetFilter,
  onLocateRow,
}: DataTableProps) {
  const { entries, selected, toggle, setOverlay, openDetail, notify } = useApp()

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const [page, setPage] = useState(() => (pos > 0 ? Math.floor(pos / PAGE_SIZE) + 1 : 1))

  // Reset to page 1 whenever filters (other than row selection) change.
  const filterSignature = [
    filter.q,
    filter.range,
    filter.layer,
    filter.grade,
    filter.category,
    filter.year,
    filter.review,
    filter.area,
    filter.sort,
    filter.pick.join(','),
  ].join('\0')

  const prevSigRef = useRef(filterSignature)
  useEffect(() => {
    if (prevSigRef.current !== filterSignature) {
      prevSigRef.current = filterSignature
      setPage(1)
    }
  }, [filterSignature])

  // Follow explicit row selection (e.g. deep link, map click, or Detail stepper).
  const prevRowRef = useRef(filter.row)
  useEffect(() => {
    if (filter.row && filter.row !== prevRowRef.current) {
      const idx = rows.findIndex((r) => r.id === filter.row)
      if (idx >= 0) {
        const targetPage = Math.floor(idx / PAGE_SIZE) + 1
        setPage((cur) => (cur === targetPage ? cur : targetPage))
      }
    }
    prevRowRef.current = filter.row
  }, [filter.row, rows])

  const safePage = Math.min(Math.max(1, page), totalPages)
  const pageStart = (safePage - 1) * PAGE_SIZE
  const pageRows = useMemo(
    () => rows.slice(pageStart, pageStart + PAGE_SIZE),
    [rows, pageStart],
  )

  const primaryRangeValue: string = isPrimaryRange(filter.range) ? filter.range : ''
  const advancedRangeValue: AdvancedRange = isPrimaryRange(filter.range)
    ? ''
    : (filter.range as AdvancedRange)

  const shareUrl = useMemo(() => {
    if (typeof location === 'undefined') return ''
    return (
      location.origin +
      location.pathname +
      mapHash({ ...filter, row: chosen?.id ?? '' })
    )
  }, [filter, chosen?.id])

  // Smart Region Query Bridge
  const regionSuggestion = useMemo(() => {
    const q = filter.q.trim()
    if (!q || filter.area) return undefined
    const matched = regionFromQuery(q)
    if (!matched) return undefined
    const valid = parseMap('#/map?area=' + encodeURIComponent(matched.key))
    if (!valid?.area) return undefined
    const displayName = valid.area.split('/').slice(-2).join(' · ')
    return { key: valid.area, displayName }
  }, [filter.area, filter.q])

  // Blacklist Collision Alert (direct match or connectedTo match)
  const blacklistAlert = useMemo(() => {
    const q = filter.q.trim()
    if (!q || !entries.length) return undefined

    const directEntry = entries.find((e) => {
      const entity = entities.get(e.id)
      return matches(q, ...namesOf(entity ?? e), e.note)
    })
    if (directEntry) {
      const entity = entities.get(directEntry.id)
      return {
        kind: 'direct' as const,
        entryName: directEntry.name,
        entityId: entity ? directEntry.id : undefined,
      }
    }

    const seen = new Set<string>()
    for (const r of rows.slice(0, 120)) {
      const candidates = [r.supplier.id, r.link?.target.id].filter((id): id is string => !!id)
      for (const id of candidates) {
        if (seen.has(id)) continue
        seen.add(id)
        if (selected.has(id)) {
          const hit = entities.get(id)
          if (hit) {
            return {
              kind: 'direct' as const,
              entryName: hit.name,
              entityId: hit.id,
            }
          }
        }
        const hitConnected = connectedTo(id).find((other) => selected.has(other.id))
        if (hitConnected) {
          const source = entities.get(id)
          return {
            kind: 'connected' as const,
            entryName: hitConnected.name,
            entityId: hitConnected.id,
            viaName: source?.name,
          }
        }
      }
    }
    return undefined
  }, [entries, filter.q, rows, selected])

  // Batch block candidates derived from currently filtered rows
  const batchTarget = useMemo(() => {
    if (activeFilterCount === 0 || !rows.length) return undefined
    const partnerEdges = new Map<string, Edge[]>()
    for (const row of rows) {
      if (!row.link) continue
      const tid = row.link.target.id
      const list = partnerEdges.get(tid) ?? []
      list.push({ ...row.link, supplier: row.supplier })
      partnerEdges.set(tid, list)
    }
    const partners: Outlet[] = []
    for (const [id, incoming] of partnerEdges) {
      const base = outlets.get(id)
      if (base) partners.push({ ...base, incoming })
    }
    if (partners.length > 0) {
      return { kind: 'selection' as const, partners }
    }
    const uniqueSuppliers = [...new Set(rows.map((r) => r.supplier))].filter((s) => !s.retailOnly)
    if (uniqueSuppliers.length === 1) {
      return { kind: 'batch' as const, supplier: uniqueSuppliers[0] }
    }
    return undefined
  }, [activeFilterCount, rows])

  // Check if an empty query has hidden ordinary trades when filtered to risk-only scopes
  const hiddenOrdinaryCount = useMemo(() => {
    if (rows.length > 0 || !filter.q.trim()) return 0
    if (filter.range === 'other' || filter.range === 'all') return 0
    return matchRows(atlasItems(), {
      q: filter.q,
      year: filter.year,
      category: filter.category,
      range: 'other',
      grade: '',
      review: filter.review,
    }).length
  }, [filter.category, filter.q, filter.range, filter.review, filter.year, rows.length])

  function handleExportCsv() {
    if (!rows.length) return
    downloadCsv(mapCsv(rows), `黑食堂-风险溯源记录-${catalogDate}.csv`)
    notify(`已导出 ${rows.length.toLocaleString('zh-CN')} 条记录 CSV`)
  }

  function handleOpenBatch() {
    if (!batchTarget) return
    if (batchTarget.kind === 'selection') {
      setOverlay({ type: 'selection', partners: batchTarget.partners })
    } else {
      setOverlay({ type: 'batch', supplier: batchTarget.supplier })
    }
  }

  function renderStatusCell(row: AtlasItem) {
    if (isSampleLink(row.link)) {
      const { primary } = assessment(row.link!)
      return (
        <div className="cell-status">
          <GradeTag grade={primary.grade} />
          <ReviewTag status={row.link?.reviewStatus} />
        </div>
      )
    }
    if (!row.link && row.orders.length > 0) {
      return (
        <div className="cell-status">
          <StatusDot tone="neutral" label="普通往来" />
        </div>
      )
    }
    const label = row.incident
      ? incidentStatus(row.supplier, row.incident)
      : row.link?.evidence ?? mapBadge(row)
    const tone =
      row.incident?.status === '挂牌督办'
        ? 'serious'
        : row.incident?.status === '已处罚' || row.incident?.status === '已判决'
          ? 'neutral'
          : 'indicator'
    return (
      <div className="cell-status">
        <StatusDot tone={tone} label={label} />
        <ReviewTag status={row.link?.reviewStatus} />
      </div>
    )
  }

  return (
    <HealthSearch value={filter.q}>
      <section className="table-card" aria-label="风险记录列表">
        {/* Single Inline Filter & Action Toolbar */}
        <div className="table-toolbar">
          <div className="table-toolbar-row">
            <div className="table-toolbar-group">
              <Segmented
                label="风险记录范围"
                value={primaryRangeValue}
                onChange={(v) => onChangeFilter({ range: v as AtlasFilter['range'] })}
                options={PRIMARY_RANGES}
              />
              <SelectMenu<AdvancedRange>
                label="更多口径"
                compact
                value={advancedRangeValue}
                active={advancedRangeValue !== ''}
                options={ADVANCED_RANGE_OPTIONS}
                onChange={(v) =>
                  onChangeFilter({ range: (v || 'samples') as AtlasFilter['range'] })
                }
              />
            </div>

            <div className="table-toolbar-group">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  className="active-filters-pill"
                  onClick={onResetFilter}
                  title="重置全部筛选条件"
                >
                  <RotateCcw size={12} aria-hidden="true" />
                  <span className="tabular-nums">已筛选 {activeFilterCount} 项 · 重置</span>
                </button>
              )}

              {typeof location !== 'undefined' && location.protocol !== 'file:' && (
                <ShareLinkButton url={shareUrl} />
              )}

              <button
                type="button"
                className="geist-btn geist-btn-sm"
                disabled={rows.length === 0}
                onClick={handleExportCsv}
              >
                <Download size={13} aria-hidden="true" />
                <span>导出 CSV</span>
              </button>

              {batchTarget && (
                <button
                  type="button"
                  className="geist-btn geist-btn-sm"
                  onClick={handleOpenBatch}
                >
                  <Ban size={13} aria-hidden="true" />
                  <span>批量拉黑</span>
                </button>
              )}
            </div>
          </div>

          <div className="table-toolbar-row">
            <div className="table-toolbar-group">
              <SelectMenu<Grade | ''>
                label="健康等级"
                compact
                value={filter.range === 'other' ? '' : filter.grade}
                disabled={filter.range === 'other'}
                options={GRADE_SELECT_OPTIONS}
                onChange={(grade) => onChangeFilter({ grade })}
              />
              <SelectMenu<Category | ''>
                label="食品品类"
                compact
                searchable
                value={filter.category}
                options={CATEGORY_SELECT_OPTIONS}
                onChange={(category) => onChangeFilter({ category })}
              />
              <SelectMenu<string>
                label="披露年份"
                compact
                value={filter.year}
                options={YEAR_SELECT_OPTIONS}
                onChange={(year) => onChangeFilter({ year })}
              />
              <SelectMenu<AtlasFilter['review']>
                label="核对状态"
                compact
                value={filter.review}
                options={REVIEW_SELECT_OPTIONS}
                onChange={(review) => onChangeFilter({ review })}
              />
              <SelectMenu<AtlasFilter['sort']>
                label="排序方式"
                compact
                value={filter.sort}
                active={filter.sort !== mapDefaults.sort}
                options={SORT_SELECT_OPTIONS}
                onChange={(sort) => onChangeFilter({ sort })}
              />
            </div>

            <span className="map-summary tabular-nums" role="status">
              共 <strong>{totalCount.toLocaleString('zh-CN')}</strong> 条
            </span>
          </div>
        </div>

        {/* Conditional Slim Alert Strips */}
        {filter.pick.length > 0 && (
          <div className="table-strip is-info">
            <div className="strip-chips">
              <span className="with-icon" style={{ fontWeight: 500 }}>
                <MapPin size={13} aria-hidden="true" />
                <span>已框选 {filter.pick.length} 个地区：</span>
              </span>
              {filter.pick.map((name) => (
                <button
                  key={name}
                  type="button"
                  className="strip-chip"
                  onClick={() =>
                    onChangeFilter({ pick: filter.pick.filter((item) => item !== name) })
                  }
                  aria-label={`移除框选地区 ${name}`}
                >
                  <span>{name}</span>
                  <X size={11} aria-hidden="true" />
                </button>
              ))}
            </div>
            <button
              type="button"
              className="geist-btn-ghost geist-btn-sm"
              onClick={() => onChangeFilter({ pick: [] })}
            >
              清除全部
            </button>
          </div>
        )}

        {regionSuggestion && (
          <div className="table-strip is-info">
            <span className="with-icon">
              <MapPin size={13} aria-hidden="true" />
              <span>检测到地区检索词「{filter.q.trim()}」</span>
            </span>
            <button
              type="button"
              className="strip-chip"
              onClick={() =>
                onChangeFilter({ area: regionSuggestion.key, q: '', pick: [] }, true)
              }
            >
              <span>在地图下钻至「{regionSuggestion.displayName}」</span>
              <ArrowUpRight size={12} aria-hidden="true" />
            </button>
          </div>
        )}

        {blacklistAlert && (
          <div className="table-strip is-danger" role="status">
            <span className="with-icon">
              <ShieldAlert size={14} aria-hidden="true" />
              <span>
                {blacklistAlert.kind === 'direct'
                  ? `「${blacklistAlert.entryName}」已在你的个人黑名单中`
                  : `当前结果${blacklistAlert.viaName ? `（${blacklistAlert.viaName}）` : ''}关联你已拉黑的「${blacklistAlert.entryName}」`}
              </span>
            </span>
            <div className="strip-chips">
              {blacklistAlert.entityId && (
                <button
                  type="button"
                  className="strip-chip"
                  onClick={() => {
                    const target = subjectFocus(blacklistAlert.entityId!)
                    openDetail({ kind: 'entity', side: target.side, id: target.id })
                  }}
                >
                  查看主体档案
                </button>
              )}
              <button
                type="button"
                className="strip-chip"
                onClick={() => setOverlay({ type: 'blacklist' })}
              >
                查看黑名单
              </button>
            </div>
          </div>
        )}

        {(filter.range === 'other' || filter.range === 'all') && (
          <div className="table-strip is-warning">
            <span className="with-icon">
              <AlertTriangle size={13} aria-hidden="true" />
              <span>
                {filter.range === 'other'
                  ? '当前仅查看未关联批次的普通往来线索，不等同于收到问题批次或抽检不合格。'
                  : '当前结果包含未证实涉及问题批次的普通往来记录，请留意「口径」列区分事实边界。'}
              </span>
            </span>
          </div>
        )}

        {/* High-Density Vercel Table or Empty State */}
        {rows.length === 0 ? (
          <Empty
            title="没有符合条件的记录"
            hint={
              hiddenOrdinaryCount > 0
                ? `当前风险口径下无匹配项，但查到 ${hiddenOrdinaryCount} 条未关联问题批次的普通往来记录。未收录不代表安全。`
                : '试试调整筛选条件、扩大地区范围或清空搜索词。公开资料未收录不代表安全。'
            }
            actions={
              <>
                {hiddenOrdinaryCount > 0 && (
                  <button
                    type="button"
                    className="geist-btn geist-btn-primary"
                    onClick={() => onChangeFilter({ range: 'all', grade: '' })}
                  >
                    查看 {hiddenOrdinaryCount} 条普通往来线索
                  </button>
                )}
                <button
                  type="button"
                  className={hiddenOrdinaryCount > 0 ? 'geist-btn' : 'geist-btn geist-btn-primary'}
                  onClick={onResetFilter}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>重置筛选</span>
                </button>
                {filter.q.trim() && hiddenOrdinaryCount === 0 && (
                  <button
                    type="button"
                    className="geist-btn"
                    onClick={() => setOverlay({ type: 'add', value: filter.q.trim() })}
                  >
                    <Ban size={13} aria-hidden="true" />
                    <span>手动拉黑「{filter.q.trim().slice(0, 18)}」</span>
                  </button>
                )}
              </>
            }
          />
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">状态 / 等级</th>
                    <th scope="col">商品与结论</th>
                    <th scope="col">上游 / 涉案主体</th>
                    <th scope="col">受检单位 / 下游</th>
                    <th scope="col">口径</th>
                    <th scope="col">披露日期</th>
                    <th scope="col">操作</th>
                  </tr>
                </thead>
                <TableRowBody
                  value={chosen && pageRows.some((r) => r.id === chosen.id) ? chosen.id : null}
                  onValueChange={(id) => {
                    if (id) onSelectRow(id)
                  }}
                  onActivate={(id) => {
                    const target =
                      pageRows.find((r) => r.id === id) ?? rows.find((r) => r.id === id)
                    if (target) onOpenRow(target)
                  }}
                >
                  {pageRows.map((row) => {
                    const { up, down } = mapEndpoints(row)
                    const isActive = chosen?.id === row.id
                    const isAreaMatch =
                      !!hoveredArea && row.points.some((p) => inArea(p.path, hoveredArea))
                    const upBlocked = !row.supplier.retailOnly && selected.has(row.supplier.id)
                    const downId = row.link?.target.id
                    const downBlocked = !!downId && selected.has(downId)
                    const selfSameStore =
                      !!row.supplier.selfProduced &&
                      !!up &&
                      !!down &&
                      (up.fullName === down.fullName || up.name === down.name)

                    const quickBlockSubject: Subject = row.link?.target ?? row.supplier
                    const quickBlocked = selected.has(quickBlockSubject.id)

                    const rowClasses = [
                      isActive ? 'is-active' : '',
                      isAreaMatch ? 'is-area-match' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')

                    return (
                      <TableRowItem
                        key={row.id}
                        value={row.id}
                        className={rowClasses || undefined}
                        onMouseEnter={() => onHoverRow(row.id)}
                        onMouseLeave={() => onHoverRow('')}
                        onClick={(e) => {
                          if (
                            (e.target as Element | null)?.closest?.(
                              'button, a, input, select, textarea',
                            )
                          ) {
                            return
                          }
                          onSelectRow(row.id)
                          onOpenRow(row)
                        }}
                      >
                        <td>{renderStatusCell(row)}</td>

                        <td>
                          <div className="cell-primary">{row.product}</div>
                          <div className="cell-secondary">
                            {isSampleLink(row.link) ? (
                              <Project link={row.link!} />
                            ) : (
                              row.incident?.title ?? finding(row) ?? '—'
                            )}
                          </div>
                        </td>

                        <td>
                          {selfSameStore ? (
                            <>
                              <div className="cell-party">
                                {upBlocked && (
                                  <span
                                    className="blacklist-dot"
                                    role="img"
                                    title="已在你的黑名单中"
                                    aria-label="已拉黑"
                                  />
                                )}
                                <span>自产自制</span>
                              </div>
                              <div className="cell-secondary">
                                {up.path.slice(-2).join(' · ') || '本单位受检'}
                              </div>
                            </>
                          ) : up ? (
                            <>
                              <div className="cell-party">
                                {upBlocked && (
                                  <span
                                    className="blacklist-dot"
                                    role="img"
                                    title="已在你的黑名单中"
                                    aria-label="已拉黑"
                                  />
                                )}
                                <span>{up.name}</span>
                              </div>
                              <div className="cell-secondary">
                                {up.path.slice(-2).join(' · ') || '地区未披露'}
                              </div>
                            </>
                          ) : (
                            <span className="cell-secondary">未另列上游</span>
                          )}
                        </td>

                        <td>
                          {down ? (
                            <>
                              <div className="cell-party">
                                {downBlocked && (
                                  <span
                                    className="blacklist-dot"
                                    role="img"
                                    title="已在你的黑名单中"
                                    aria-label="已拉黑"
                                  />
                                )}
                                <span>{down.name}</span>
                              </div>
                              <div className="cell-secondary">
                                {down.path.slice(-2).join(' · ') || '地区未披露'}
                              </div>
                            </>
                          ) : (
                            <span className="cell-secondary">暂未披露下游</span>
                          )}
                        </td>

                        <td>
                          <span className="geist-pill mono">{mapBadge(row)}</span>
                        </td>

                        <td className="tabular-nums" style={{ whiteSpace: 'nowrap', color: 'var(--ink-secondary)' }}>
                          {dotDate(row.date)}
                        </td>

                        <td>
                          {/* Plain buttons only inside <tr> — never mount @ui-sdk top-layer popups here */}
                          <span className={`row-actions${quickBlocked ? ' has-blocked' : ''}`}>
                            <button
                              type="button"
                              className={`block-button compact${quickBlocked ? ' is-blocked' : ''}`}
                              aria-pressed={quickBlocked}
                              aria-label={`${quickBlocked ? '取消拉黑' : '拉黑'} ${quickBlockSubject.name}`}
                              title={`${quickBlocked ? '移出黑名单：' : '快速拉黑：'}${quickBlockSubject.name}`}
                              onClick={(e) => {
                                e.stopPropagation()
                                toggle(quickBlockSubject)
                              }}
                            >
                              {quickBlocked ? (
                                <Check size={13} aria-hidden="true" />
                              ) : (
                                <Ban size={13} aria-hidden="true" />
                              )}
                            </button>
                            <button
                              type="button"
                              className="geist-icon-btn"
                              aria-label={`在地图定位 ${row.product}`}
                              title="在地图定位"
                              onClick={(e) => {
                                e.stopPropagation()
                                onLocateRow(row)
                              }}
                              style={{ width: 26, height: 26 }}
                            >
                              <MapPin size={13} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="geist-icon-btn"
                              aria-label={`查看 ${row.product} 详情`}
                              title="查看详情"
                              onClick={(e) => {
                                e.stopPropagation()
                                onSelectRow(row.id)
                                onOpenRow(row)
                              }}
                              style={{ width: 26, height: 26 }}
                            >
                              <ChevronRight size={15} aria-hidden="true" />
                            </button>
                          </span>
                        </td>
                      </TableRowItem>
                    )
                  })}
                </TableRowBody>
              </table>
            </div>

            {/* Clean Pagination Footer */}
            <footer className="table-footer">
              <span className="tabular-nums">
                第 <strong>{safePage}</strong> / {totalPages} 页 · 共{' '}
                <strong>{totalCount.toLocaleString('zh-CN')}</strong> 条
              </span>

              {totalPages > 1 ? (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className="geist-btn geist-btn-sm"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="上一页"
                  >
                    <ChevronLeft size={14} aria-hidden="true" />
                    <span>上一页</span>
                  </button>

                  <label className="select-control" style={{ height: 28, fontSize: 12 }}>
                    <span className="tabular-nums">第 {safePage} 页</span>
                    <select
                      aria-label="跳转页码"
                      value={safePage}
                      onChange={(e) => setPage(Number(e.currentTarget.value))}
                    >
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          第 {n} 页
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    className="geist-btn geist-btn-sm"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="下一页"
                  >
                    <span>下一页</span>
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <span className="with-icon" style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}>
                  <Info size={12} aria-hidden="true" />
                  <span>↑↓ 键切换行并联动地图 · Enter 查看详情</span>
                </span>
              )}
            </footer>
          </>
        )}
      </section>
    </HealthSearch>
  )
}
