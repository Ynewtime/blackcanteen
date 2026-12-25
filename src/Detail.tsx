import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Ban,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Info,
  Link2,
  MapPinned,
  Network,
  Store,
} from 'lucide-react'
import { atlasItems, mapDefaults, mapHash, mapRowId, type AtlasItem } from './atlas.ts'
import {
  byMerchant,
  bySupplier,
  distinct,
  dotDate,
  edgeFields,
  hasTrade,
  incidentFor,
  incidentStatus,
  index,
  matches,
  matchesProof,
  newestRecord,
  outlets,
  proofs,
  sourcesOf,
  type Edge,
  type Focus,
  type Outlet,
  type Proof,
} from './catalog.ts'
import { intermediaries } from './data/index.ts'
import {
  isAutoLink,
  isCaseEvent,
  isSampleLink,
  noticeRole,
  type Link,
  type Source,
  type Subject,
  type Supplier,
} from './data/schema.ts'
import { statusLabel, timingNote, whenLabel } from './downstream.ts'
import { sampleKey } from './health/assays.ts'
import {
  GradeTag,
  HealthInline,
  HealthSearch,
  ImpactButton,
  Project,
  type HealthInlineTab,
} from './health/Health.tsx'
import { assessment } from './health/impact.ts'
import { healthHash, sampleOf } from './health/registry.ts'
import { mapBadge } from './mapExport.ts'
import { placeName } from './regions.ts'
import { Disclosure, Segmented, SelectMenu, Sheet, Tip } from './sdk.tsx'
import { useApp, type DetailTarget } from './state.ts'
import {
  Area,
  BlockButton,
  CopyButton,
  DateText,
  ReviewTag,
  SearchBox,
  Sources,
  Status,
  StatusDot,
} from './ui.tsx'

function sourceLabel(s: Source) {
  if (/\.xlsx?(?:[?#]|$)/i.test(s.url)) return '抽检明细 Excel'
  const publisher = s.publisher.split(' · ')[0]
  return publisher + (/\.pdf(?:[?#]|$)/i.test(s.url) ? ' · PDF' : '')
}

function Citations({ refs, max }: { refs: Source[]; max?: number }) {
  const [all, setAll] = useState(false)
  const shown = max && !all && refs.length > max ? refs.slice(0, max) : refs
  return (
    <div className="inline-citations">
      {shown.map((s) => (
        <a
          key={s.url}
          href={s.url}
          target="_blank"
          rel="noopener noreferrer"
          referrerPolicy="no-referrer"
          title={s.title}
          aria-label={`${sourceLabel(s)} · ${s.title}`}
        >
          <span>{sourceLabel(s)}</span>
          <ExternalLink size={11} aria-hidden="true" />
        </a>
      ))}
      {max && !all && refs.length > max && (
        <button
          type="button"
          className="geist-btn-ghost geist-btn-sm"
          onClick={() => setAll(true)}
        >
          展开其余 {refs.length - max} 个来源
        </button>
      )}
    </div>
  )
}

function recordKey(l: Link) {
  return l.rowId ?? l.sampleId ?? [l.target.id, l.period, l.item, l.locator].join('/')
}

function prioritize<T extends Link>(list: T[], key?: string) {
  const match = key && list.find((l) => sampleKey(l) === key)
  return match ? [match, ...list.filter((l) => l !== match)] : list
}

/**
 * Backward-compatible export for legacy `src/TraceEvidence.tsx`.
 */
export function RecordDetails({
  link,
  supplier,
  upstream = false,
  hideRiskNote = false,
}: {
  link: Link
  supplier: Supplier
  upstream?: boolean
  hideRiskNote?: boolean
}) {
  const { showMap } = useApp()
  const event = incidentFor(supplier, link)
  const tested = isSampleLink(link)
  const auto = isAutoLink(link)
  const text = link.origin ? link.note.slice(link.note.indexOf('。') + 1) : link.note
  return (
    <div className="detail-card">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
        {tested ? upstream && <Status>抽检不合格</Status> : <Status>{link.evidence}</Status>}
        {tested &&
          (link.origin === 'supply' ? (
            <Status>列明供货方</Status>
          ) : (
            hasTrade(link) && <Status>购销记录</Status>
          ))}
        {upstream && noticeRole(supplier, link) && <Status>{noticeRole(supplier, link)}</Status>}
        {link.via?.length ? <Status>间接供货</Status> : null}
        <ReviewTag status={link.reviewStatus} />
        <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{link.period}</span>
      </div>
      {auto && (
        <p className="auto-review-banner">
          <Info size={14} aria-hidden="true" />
          <span>本条由官方市场监管通告自动采集入库，尚未经人工二次复核，请对照下方原文核实。</span>
        </p>
      )}
      <p style={{ fontSize: 13.5, fontWeight: 600 }}>
        {link.item}{' '}
        {tested && (
          <span style={{ fontWeight: 400, color: 'var(--ink-muted)' }}>
            <Project link={link} />
          </span>
        )}
        {link.mark && (
          <small style={{ marginLeft: 6, color: 'var(--ink-muted)', fontWeight: 400 }}>
            商标 · {link.mark}
          </small>
        )}
      </p>
      {tested && <ImpactButton link={link} />}
      {!tested && !hideRiskNote && (
        <p className="risk-boundary-note">
          本条属于涉案往来或关联披露（{link.evidence}），不等同于该商户单独抽检不合格。
        </p>
      )}
      {text && <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>{text}</p>}
      <Citations refs={link.sources} />
      <button
        type="button"
        className="geist-btn geist-btn-sm"
        style={{ alignSelf: 'flex-start' }}
        onClick={() => {
          showMap(mapHash({ row: mapRowId(supplier, link) }), true)
          window.scrollTo({ top: 0, behavior: 'instant' })
        }}
      >
        <MapPinned size={13} aria-hidden="true" />
        <span>{tested ? '在地图查看这份样品' : '在地图查看这条记录'}</span>
      </button>
      {event && upstream && (
        <time style={{ fontSize: 11.5, color: 'var(--ink-muted)' }} dateTime={event.date}>
          通报于 {dotDate(event.date)}
        </time>
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/* Record Inspector Mode (detail.kind === 'row')                              */
/* -------------------------------------------------------------------------- */

function RecordInspectorBody({
  row,
  tab,
  project,
  onTabChange,
}: {
  row: AtlasItem
  tab: HealthInlineTab
  project?: string
  onTabChange: (next: HealthInlineTab) => void
}) {
  const { openDetail } = useApp()
  const { link, supplier, incident, orders } = row
  const tested = isSampleLink(link)
  const auto = isAutoLink(link)
  const primaryOrder = orders.find((o) => o.sample?.role === 'tested') ?? orders[0]
  const sources = distinct(
    link?.sources ??
      primaryOrder?.refs ??
      incident?.sources ??
      supplier.events[0].sources,
  )

  // Gather explicit intermediaries / handlers without duplicates
  const handlerSteps = useMemo(() => {
    const steps: { key: string; name: string; fullName?: string; place?: string; role: string }[] = []
    const seen = new Set<string>()
    for (const id of link?.via ?? []) {
      const m = intermediaries[id]
      if (!m || seen.has(m.name)) continue
      seen.add(m.name)
      steps.push({
        key: 'via:' + id,
        name: m.name,
        fullName: m.fullName,
        role: '中间环节（非被抽样单位）',
      })
    }
    for (const order of orders) {
      if (order.sample?.role !== 'handled') continue
      if (seen.has(order.full) || seen.has(order.name)) continue
      seen.add(order.full)
      steps.push({
        key: 'order:' + order.full,
        name: order.name,
        fullName: order.full !== order.name ? order.full : undefined,
        place: order.place,
        role: '经手方（参与流转）',
      })
    }
    return steps
  }, [link?.via, orders])

  const selfSameStore =
    !!supplier.selfProduced &&
    !!link &&
    handlerSteps.length === 0 &&
    (supplier.id === link.target.id ||
      supplier.fullName === (link.target.fullName || link.target.name) ||
      supplier.name === link.target.name)

  const openSupplier = () =>
    openDetail(
      {
        kind: 'entity',
        side: 'supplier',
        id: supplier.id,
        date: link?.eventDate ?? incident?.date,
        sample: link && tested ? sampleKey(link) : undefined,
      },
      { pushStack: true },
    )

  const openPartner = () => {
    if (!link) return
    openDetail(
      {
        kind: 'entity',
        side: 'partner',
        id: link.target.id,
        sample: tested ? sampleKey(link) : undefined,
      },
      { pushStack: true },
    )
  }

  const fullNote = link?.note || primaryOrder?.note || ''
  const caseSummary = incident?.summary || ''
  const hasLongNotes = !!(fullNote || caseSummary || (primaryOrder && timingNote(primaryOrder)))
  const locator = link?.locator || primaryOrder?.refs[0]?.locator || ''
  const sampleObj = link && tested ? sampleOf(link) : undefined

  return (
    <>
      {/* Status Summary Row */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
        {tested && link ? (
          <GradeTag grade={assessment(link).primary.grade} />
        ) : !link && orders.length > 0 ? (
          <StatusDot tone="neutral" label="普通往来" />
        ) : (
          <Status>{incident ? incidentStatus(supplier, incident) : link?.evidence ?? mapBadge(row)}</Status>
        )}
        <span className="geist-pill mono">{mapBadge(row)}</span>
        <ReviewTag status={link?.reviewStatus} />
        {link?.mark && <span className="geist-pill">商标 · {link.mark}</span>}
        <span className="geist-pill">{row.category}</span>
      </div>

      {auto && (
        <div className="auto-review-banner">
          <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
          <span>本条由官方市场监管通告自动采集入库，尚未经人工二次复核，请对照下方原文核实。</span>
        </div>
      )}

      {!tested && (
        <div className="risk-boundary-note">
          <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
          <span>
            {!link && orders.length > 0
              ? '本条为未关联具体不合格批次的普通往来记录，不等同于收到问题批次或抽检不合格。'
              : incident && !link
                ? `${incident.title} — 官方通报暂未分列具体下游门店流向。`
                : `本条属于涉案往来或关联披露（${link?.evidence ?? mapBadge(row)}），不等同于该商户单独抽检不合格。`}
          </span>
        </div>
      )}

      {/* Embedded Health Impact & Care Panel (Zero Nested Modals) */}
      {tested && link && (
        <section className="detail-section" aria-label="健康影响与检验结果">
          <div className="detail-section-title">
            <span>健康影响与实测</span>
            <Segmented<HealthInlineTab>
              label="切换检验结果与食用建议"
              value={tab}
              onChange={onTabChange}
              options={[
                { value: 'results', label: '检验结果' },
                { value: 'care', label: '吃过怎么办' },
              ]}
            />
          </div>
          <HealthInline
            link={link}
            sample={sampleObj}
            tab={tab}
            project={project}
            showGuide
          />
        </section>
      )}

      {/* Case Headline when non-sample */}
      {!tested && incident && (
        <section className="detail-section">
          <div className="detail-section-title">
            <span>案情与通报概要</span>
            <DateText value={incident.date} />
          </div>
          <div className="detail-card">
            <strong style={{ fontSize: 13.5, color: 'var(--ink)' }}>{incident.title}</strong>
            <p style={{ fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.6 }}>
              {incident.summary}
            </p>
          </div>
        </section>
      )}

      {/* Provenance Chain Vertical Stepper */}
      <section className="detail-section" aria-label="溯源链条">
        <div className="detail-section-title">
          <span>溯源链条</span>
          <span style={{ fontWeight: 400, color: 'var(--ink-muted)' }}>点击主体查看全部档案</span>
        </div>

        <div className="provenance-chain">
          {selfSameStore && link ? (
            <div className="provenance-step role-store">
              <div className="provenance-step-main">
                <span className="provenance-role">自产自制 · 本单位受检</span>
                <button
                  type="button"
                  className="provenance-name-btn"
                  onClick={openSupplier}
                >
                  <span>{link.target.name}</span>
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
                {link.target.fullName && link.target.fullName !== link.target.name && (
                  <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    {link.target.fullName}
                  </span>
                )}
                <div className="outlet-line">
                  <Area>{placeName(link.target.place ?? supplier.place, true) || '地区未披露'}</Area>
                  <span>{link.target.kind}</span>
                </div>
                {link.target.place?.site && (
                  <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                    {link.target.place.site}
                  </span>
                )}
              </div>
              <BlockButton item={link.target} />
            </div>
          ) : (
            <>
              {!supplier.retailOnly && (
                <div className="provenance-step">
                  <div className="provenance-step-main">
                    <span className="provenance-role">
                      {noticeRole(supplier, link) || '上游 / 涉案主体'}
                    </span>
                    <button
                      type="button"
                      className="provenance-name-btn"
                      onClick={openSupplier}
                    >
                      <span>{supplier.name}</span>
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                    {supplier.fullName !== supplier.name && (
                      <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {supplier.fullName}
                      </span>
                    )}
                    <div className="outlet-line">
                      <Area>{placeName(supplier.place, true) || '地区未披露'}</Area>
                    </div>
                  </div>
                  <BlockButton item={supplier} />
                </div>
              )}

              {handlerSteps.map((step) => (
                <div className="provenance-step role-buyer" key={step.key}>
                  <div className="provenance-step-main">
                    <span className="provenance-role">{step.role}</span>
                    <strong style={{ fontSize: 13, color: 'var(--ink)' }}>{step.name}</strong>
                    {step.fullName && (
                      <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {step.fullName}
                      </span>
                    )}
                    {step.place && (
                      <div className="outlet-line">
                        <Area>{step.place}</Area>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {link ? (
                <div className="provenance-step role-store">
                  <div className="provenance-step-main">
                    <span className="provenance-role">
                      {tested
                        ? supplier.retailOnly
                          ? '受检单位（直抽 · 未另列上游）'
                          : '被抽样单位'
                        : '关联下游'}
                    </span>
                    <button
                      type="button"
                      className="provenance-name-btn"
                      onClick={openPartner}
                    >
                      <span>{link.target.name}</span>
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                    {link.target.fullName && link.target.fullName !== link.target.name && (
                      <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {link.target.fullName}
                      </span>
                    )}
                    <div className="outlet-line">
                      <Area>{placeName(link.target.place, true) || '地区未披露'}</Area>
                      <span>{link.target.kind}</span>
                    </div>
                    {link.target.place?.site && (
                      <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {link.target.place.site}
                      </span>
                    )}
                  </div>
                  <BlockButton item={link.target} />
                </div>
              ) : primaryOrder ? (
                <div className="provenance-step role-buyer">
                  <div className="provenance-step-main">
                    <span className="provenance-role">往来客户（未证实涉及问题批次）</span>
                    <strong style={{ fontSize: 13.5, color: 'var(--ink)' }}>
                      {primaryOrder.name}
                    </strong>
                    {primaryOrder.full !== primaryOrder.name && (
                      <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                        {primaryOrder.full}
                      </span>
                    )}
                    <div className="outlet-line">
                      {primaryOrder.place && <Area>{primaryOrder.place}</Area>}
                      <span>{primaryOrder.kind}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="provenance-step role-buyer">
                  <div className="provenance-step-main">
                    <span className="provenance-role">受检单位 / 下游</span>
                    <span style={{ fontSize: 12.5, color: 'var(--ink-muted)' }}>
                      官方通报暂未分列具体下游企业或门店流向
                    </span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Official Evidence Grid */}
      <section className="detail-section" aria-label="官方通报依据">
        <div className="detail-section-title">
          <span>官方通报依据</span>
          <span className="tabular-nums" style={{ fontWeight: 400 }}>
            {dotDate(row.date)} 披露
          </span>
        </div>

        <dl className="evidence-grid">
          {link?.sampleId && (
            <div className="evidence-cell" style={{ gridColumn: '1 / -1' }}>
              <dt>抽样编号（点击复制）</dt>
              <dd style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <CopyButton
                  text={link.sampleId}
                  label={link.sampleId}
                  copiedLabel="已复制编号"
                  tooltip="复制抽样编号"
                  variant="mono"
                  size="xs"
                />
              </dd>
            </div>
          )}

          <div className="evidence-cell">
            <dt>供货 / 记录时间与口径</dt>
            <dd>
              {link?.period ||
                (primaryOrder
                  ? `${whenLabel(primaryOrder)} · ${statusLabel(primaryOrder)}`
                  : incident?.status ?? mapBadge(row))}
            </dd>
          </div>

          {primaryOrder && link && (
            <div className="evidence-cell">
              <dt>供货证据时效</dt>
              <dd>
                {whenLabel(primaryOrder)} · {statusLabel(primaryOrder)}
              </dd>
            </div>
          )}

          {locator && (
            <div className="evidence-cell">
              <dt>原文定位</dt>
              <dd>{locator}</dd>
            </div>
          )}

          {link?.outcome && (
            <div className="evidence-cell" style={{ gridColumn: locator ? undefined : '1 / -1' }}>
              <dt>处置结果</dt>
              <dd>{link.outcome}</dd>
            </div>
          )}
        </dl>

        <Sources items={sources} />

        {hasLongNotes && (
          <Disclosure title="查看通报依据与完整说明">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, lineHeight: 1.6 }}>
              {fullNote && <p>{fullNote}</p>}
              {primaryOrder && timingNote(primaryOrder) && (
                <p style={{ color: 'var(--ink-muted)' }}>{timingNote(primaryOrder)}</p>
              )}
              {caseSummary && caseSummary !== fullNote && (
                <p style={{ color: 'var(--ink-secondary)' }}>{caseSummary}</p>
              )}
            </div>
          </Disclosure>
        )}
      </section>
    </>
  )
}

/* -------------------------------------------------------------------------- */
/* Entity Profile Mode (detail.kind === 'entity')                             */
/* -------------------------------------------------------------------------- */

function SupplierProfileBody({
  item,
  date,
  highlightSample,
}: {
  item: Supplier
  date?: string
  highlightSample?: string
}) {
  const { selected, openDetail } = useApp()
  const event = item.events.find((e) => e.date === date) ?? item.events[0]
  const [expanded, setExpanded] = useState(false)
  const [allDates, setAllDates] = useState(false)
  const [query, setQuery] = useState('')
  const [proof, setProof] = useState<Proof>('')

  const eventLinks = prioritize(
    item.links.filter((l) => l.eventDate === event.date),
    highlightSample,
  )
  const scopedLinks = allDates ? item.links : eventLinks
  const filteredLinks = scopedLinks.filter(
    (l) => matchesProof(l, proof) && matches(query, ...edgeFields(l)),
  )
  const groups = byMerchant(prioritize([...filteredLinks].sort(newestRecord), highlightSample))

  const caseEvent = isCaseEvent(event)
  const hasFailedOnEvent = eventLinks.some(isSampleLink)
  const supplierLabel =
    noticeRole(
      item,
      eventLinks.length && eventLinks.every((l) => l.origin === 'label')
        ? eventLinks[0]
        : undefined,
    ) || '上游主体'
  const incoming = outlets.get(item.id)
  const longSummary = event.summary.length > 110
  const allSources = sourcesOf(item)

  const openRecord = (link: Link) =>
    openDetail(
      { kind: 'row', rowId: mapRowId(item, link), tab: 'overview' },
      { pushStack: true },
    )

  return (
    <>
      <div className="detail-card">
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 15, color: 'var(--ink)' }}>{item.name}</strong>
              {selected.has(item.id) && (
                <span className="flag">
                  <Ban size={11} aria-hidden="true" />
                  <span>已拉黑</span>
                </span>
              )}
            </div>
            {item.fullName !== item.name && (
              <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>{item.fullName}</span>
            )}
            <div className="outlet-line">
              <Area>{placeName(item.place, true) || '地区未披露'}</Area>
              <span>{supplierLabel}</span>
              <span>{item.category}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Multi-event Switcher */}
      <section className="detail-section">
        <div className="detail-section-title">
          <span>涉案与抽检通报</span>
          {item.events.length > 1 && (
            <span className="tabular-nums">共 {item.events.length} 次披露</span>
          )}
        </div>

        {item.events.length > 1 &&
          (item.events.length <= 4 ? (
            <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
              <Segmented
                label="切换通报日期"
                value={event.date}
                onChange={(nextDate) => {
                  setExpanded(false)
                  setAllDates(false)
                  openDetail(
                    { kind: 'entity', side: 'supplier', id: item.id, date: nextDate },
                    { replace: true },
                  )
                }}
                options={item.events.map((e) => ({
                  value: e.date,
                  label: dotDate(e.date),
                  title: e.title,
                }))}
              />
            </div>
          ) : (
            <SelectMenu
              label="切换通报日期"
              value={event.date}
              onChange={(nextDate) => {
                setExpanded(false)
                setAllDates(false)
                openDetail(
                  { kind: 'entity', side: 'supplier', id: item.id, date: nextDate },
                  { replace: true },
                )
              }}
              options={item.events.map((e) => ({
                value: e.date,
                label: `${dotDate(e.date)} · ${e.status}`,
              }))}
            />
          ))}

        <div className="detail-card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              {hasFailedOnEvent && <Status>抽检不合格</Status>}
              {(caseEvent || !hasFailedOnEvent) && <Status>{incidentStatus(item, event)}</Status>}
            </div>
            <DateText value={event.date} />
          </div>

          <strong style={{ fontSize: 13.5, color: 'var(--ink)' }}>{event.title}</strong>

          {event.summary && (
            <div>
              <p
                style={{
                  fontSize: 12.5,
                  color: 'var(--ink-secondary)',
                  lineHeight: 1.6,
                  ...(longSummary && !expanded
                    ? {
                        display: '-webkit-box',
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }
                    : {}),
                }}
              >
                {event.summary}
              </p>
              {longSummary && (
                <button
                  type="button"
                  className="geist-btn-ghost geist-btn-sm"
                  style={{ marginTop: 4, paddingLeft: 0 }}
                  onClick={() => setExpanded((v) => !v)}
                >
                  {expanded ? '收起案情经过' : '展开案情经过'}
                </button>
              )}
            </div>
          )}

          <Citations refs={event.sources} max={3} />
        </div>
      </section>

      {incoming && (
        <button
          type="button"
          className="geist-btn"
          style={{ justifyContent: 'space-between' }}
          onClick={() =>
            openDetail({ kind: 'entity', side: 'partner', id: item.id }, { pushStack: true })
          }
        >
          <span className="with-icon">
            <Network size={14} aria-hidden="true" />
            <span>查看这家企业作为下游的上游供应商（{bySupplier(incoming.incoming).length}）</span>
          </span>
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      )}

      {/* Associated Samples & Links */}
      <section className="detail-section">
        <div className="detail-section-title">
          <span>
            关联样品与受检方（{groups.length} 家 · {filteredLinks.length} 条）
          </span>
          {item.events.length > 1 && (
            <Segmented<'one' | 'all'>
              label="切换关联记录范围"
              value={allDates ? 'all' : 'one'}
              onChange={(v) => {
                setAllDates(v === 'all')
                setQuery('')
                setProof('')
              }}
              options={[
                { value: 'one', label: '本次通报' },
                { value: 'all', label: `全部（${item.links.length}）` },
              ]}
            />
          )}
        </div>

        {scopedLinks.length >= 6 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 160 }}>
              <SearchBox query={query} update={setQuery} placeholder="筛选商户、地区或商品" />
            </div>
            <SelectMenu<Proof>
              label="关联依据"
              compact
              value={proof}
              onChange={setProof}
              options={proofs.map((p) => ({ value: p.value, label: p.label }))}
            />
          </div>
        )}

        <HealthSearch value={query}>
          {groups.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {groups.map((group) => {
                const target = group[0].target
                return (
                  <div className="detail-card" key={target.id} style={{ background: 'var(--bg-surface)' }}>
                    <div className="relation-head">
                      <button
                        type="button"
                        className="provenance-name-btn"
                        onClick={() =>
                          openDetail(
                            {
                              kind: 'entity',
                              side: 'partner',
                              id: target.id,
                              sample: isSampleLink(group[0]) ? sampleKey(group[0]) : undefined,
                            },
                            { pushStack: true },
                          )
                        }
                      >
                        <Store size={14} aria-hidden="true" />
                        <span>{target.name}</span>
                        <ChevronRight size={13} aria-hidden="true" />
                      </button>
                      <BlockButton item={target} />
                    </div>
                    <div className="outlet-line">
                      {target.place && <Area>{placeName(target.place, true)}</Area>}
                      <span>{target.kind}</span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 2 }}>
                      {group.map((link) => {
                        const tested = isSampleLink(link)
                        return (
                          <button
                            key={recordKey(link)}
                            type="button"
                            onClick={() => openRecord(link)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 10,
                              width: '100%',
                              padding: '8px 10px',
                              border: '1px solid var(--border)',
                              borderRadius: 'var(--radius-sm)',
                              background: 'var(--bg-canvas)',
                              textAlign: 'left',
                            }}
                          >
                            <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                {tested ? (
                                  <GradeTag grade={assessment(link).primary.grade} />
                                ) : (
                                  <Status>{link.evidence}</Status>
                                )}
                                <strong style={{ fontSize: 13, color: 'var(--ink)' }}>
                                  {link.item}
                                </strong>
                                <ReviewTag status={link.reviewStatus} />
                              </div>
                              <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                                {tested ? <Project link={link} /> : link.period}
                                {tested && link.period ? ` · ${link.period}` : ''}
                              </span>
                            </div>
                            <ChevronRight size={14} style={{ color: 'var(--ink-subtle)', flexShrink: 0 }} aria-hidden="true" />
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <p className="helper">
              {!scopedLinks.length
                ? caseEvent
                  ? '官方通报尚未分列该企业涉案产品的具体下游流向；历史抽检合格记录未计入风险名单。'
                  : '暂无可展示的关联商户记录。'
                : '当前筛选条件下无匹配记录。'}
            </p>
          )}
        </HealthSearch>
      </section>

      {allSources.length > 0 && (
        <Disclosure
          title={
            <>
              <FileText size={14} aria-hidden="true" />
              <span>全部官方资料来源</span>
            </>
          }
          meta={`${allSources.length} 份`}
        >
          <Sources items={allSources} />
        </Disclosure>
      )}
    </>
  )
}

function PartnerProfileBody({
  item,
  highlightSample,
}: {
  item: Outlet
  highlightSample?: string
}) {
  const { selected, openDetail } = useApp()
  const hasNonSample = item.incoming.some((e) => !isSampleLink(e))
  const supplierGroups = bySupplier(
    prioritize([...item.incoming].sort(newestRecord), highlightSample),
  )
  const allSources = distinct(item.incoming.flatMap((e) => e.sources))

  const openRecord = (edge: Edge) =>
    openDetail(
      { kind: 'row', rowId: mapRowId(edge.supplier, edge), tab: 'overview' },
      { pushStack: true },
    )

  return (
    <>
      <div className="detail-card">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <strong style={{ fontSize: 15, color: 'var(--ink)' }}>{item.name}</strong>
            {selected.has(item.id) && (
              <span className="flag">
                <Ban size={11} aria-hidden="true" />
                <span>已拉黑</span>
              </span>
            )}
          </div>
          {item.fullName && item.fullName !== item.name && (
            <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>{item.fullName}</span>
          )}
          <div className="outlet-line">
            {item.place && <Area>{placeName(item.place)}</Area>}
            <span>{item.kind}</span>
          </div>
          {item.place?.site && (
            <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{item.place.site}</span>
          )}
        </div>
      </div>

      <section className="detail-section">
        <div className="detail-section-title">
          <span>
            {hasNonSample ? '风险记录与上游' : '不合格样品与上游'}（{item.incoming.length} 条）
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {supplierGroups.map((edges) => {
            const { supplier } = edges[0]
            return (
              <div className="detail-card" key={supplier.id} style={{ background: 'var(--bg-surface)' }}>
                <div className="relation-head">
                  {supplier.retailOnly ? (
                    <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ink-secondary)' }}>
                      受检单位直抽（未另列上游）
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="provenance-name-btn"
                      onClick={() =>
                        openDetail(
                          {
                            kind: 'entity',
                            side: 'supplier',
                            id: supplier.id,
                            date: edges.find((e) => e.eventDate)?.eventDate,
                            sample: isSampleLink(edges[0]) ? sampleKey(edges[0]) : undefined,
                          },
                          { pushStack: true },
                        )
                      }
                    >
                      <span>{supplier.name}</span>
                      <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  )}
                  {!supplier.retailOnly && <BlockButton item={supplier} />}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {edges.map((edge) => {
                    const tested = isSampleLink(edge)
                    return (
                      <button
                        key={recordKey(edge)}
                        type="button"
                        onClick={() => openRecord(edge)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          width: '100%',
                          padding: '8px 10px',
                          border: '1px solid var(--border)',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-canvas)',
                          textAlign: 'left',
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            {tested ? (
                              <GradeTag grade={assessment(edge).primary.grade} />
                            ) : (
                              <Status>{edge.evidence}</Status>
                            )}
                            <strong style={{ fontSize: 13, color: 'var(--ink)' }}>
                              {edge.item}
                            </strong>
                            <ReviewTag status={edge.reviewStatus} />
                          </div>
                          <span style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                            {tested ? <Project link={edge} /> : edge.period}
                            {edge.eventDate ? ` · ${dotDate(edge.eventDate)}` : ''}
                          </span>
                        </div>
                        <ChevronRight size={14} style={{ color: 'var(--ink-subtle)', flexShrink: 0 }} aria-hidden="true" />
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {index.has(item.id) && !index.get(item.id)?.retailOnly && (
        <button
          type="button"
          className="geist-btn"
          style={{ justifyContent: 'space-between' }}
          onClick={() =>
            openDetail({ kind: 'entity', side: 'supplier', id: item.id }, { pushStack: true })
          }
        >
          <span className="with-icon">
            <Link2 size={14} aria-hidden="true" />
            <span>查看这家企业作为上游的记录</span>
          </span>
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      )}

      <p className="helper">
        结论只适用于所列样品或案情。被抽样单位、标称生产商、进口商、往来企业或供货方的责任以监管与司法部门认定为准。
      </p>

      {allSources.length > 0 && (
        <Disclosure
          title={
            <>
              <FileText size={14} aria-hidden="true" />
              <span>全部官方资料来源</span>
            </>
          }
          meta={`${allSources.length} 份`}
        >
          <Sources items={allSources} />
        </Disclosure>
      )}
    </>
  )
}

/* -------------------------------------------------------------------------- */
/* Unified Slide-Over Detail Sheet                                            */
/* -------------------------------------------------------------------------- */

export function Detail({ focus }: { focus: Focus }) {
  const {
    detail,
    detailStack,
    openDetail,
    closeDetail,
    popDetail,
    setDetailTab,
    workspaceRows,
    filter,
    updateFilter,
    overlay,
    setOverlay,
  } = useApp()

  const activeTarget: DetailTarget = detail ?? {
    kind: 'entity',
    side: focus.side,
    id: focus.id,
    date: focus.date,
    sample: focus.sample,
  }

  const allItems = atlasItems()
  const activeRow =
    activeTarget.kind === 'row'
      ? workspaceRows.find((r) => r.id === activeTarget.rowId) ??
        allItems.find((r) => r.id === activeTarget.rowId)
      : undefined

  const rowIdx = activeRow ? workspaceRows.findIndex((r) => r.id === activeRow.id) : -1
  const canStepPrev = activeTarget.kind === 'row' && rowIdx > 0
  const canStepNext =
    activeTarget.kind === 'row' && rowIdx >= 0 && rowIdx < workspaceRows.length - 1

  const stepTo = (nextIdx: number) => {
    const nextRow = workspaceRows[nextIdx]
    if (!nextRow) return
    openDetail({ kind: 'row', rowId: nextRow.id, tab: 'overview' }, { replace: true })
  }

  // Bind `[` and `]` keyboard shortcuts to step records when Record Inspector is open
  useEffect(() => {
    if (activeTarget.kind !== 'row' || overlay) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const el = e.target as HTMLElement | null
      if (
        el &&
        (el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          el.tagName === 'SELECT' ||
          el.isContentEditable)
      ) {
        return
      }
      if (e.key === '[' && canStepPrev) {
        e.preventDefault()
        const prevRow = workspaceRows[rowIdx - 1]
        if (prevRow) openDetail({ kind: 'row', rowId: prevRow.id, tab: 'overview' }, { replace: true })
      } else if (e.key === ']' && canStepNext) {
        e.preventDefault()
        const nextRow = workspaceRows[rowIdx + 1]
        if (nextRow) openDetail({ kind: 'row', rowId: nextRow.id, tab: 'overview' }, { replace: true })
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [activeTarget.kind, canStepNext, canStepPrev, openDetail, overlay, rowIdx, workspaceRows])

  const canGoBack = detailStack.length > 1

  if (activeTarget.kind === 'row') {
    if (!activeRow) return null
    const healthTab: HealthInlineTab = activeTarget.tab === 'care' ? 'care' : 'results'
    const tested = isSampleLink(activeRow.link)
    const shareHash =
      tested && activeRow.link && (activeTarget.tab === 'health' || activeTarget.tab === 'care')
        ? healthHash(sampleOf(activeRow.link), activeTarget.project, activeTarget.tab === 'care')
        : mapHash({ ...filter, row: activeRow.id })
    const shareUrl =
      typeof location !== 'undefined' ? location.origin + location.pathname + shareHash : ''

    const primarySubject: Subject =
      activeRow.supplier.retailOnly && activeRow.link
        ? activeRow.link.target
        : activeRow.supplier
    const canBatchSupplier =
      !activeRow.supplier.retailOnly && activeRow.supplier.links.length > 1

    const handleLocate = () => {
      closeDetail()
      updateFilter({ area: mapDefaults.area, pick: [], row: activeRow.id }, true)
      requestAnimationFrame(() =>
        document
          .querySelector('.workspace-map-anchor')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
      )
    }

    return (
      <Sheet
        open={true}
        onClose={closeDetail}
        title={activeRow.product}
        description={`${dotDate(activeRow.date)} · ${mapBadge(activeRow)}`}
        noDrag
        before={
          canGoBack ? (
            <button
              type="button"
              className="geist-icon-btn"
              onClick={popDetail}
              aria-label="返回上一层"
            >
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
          ) : undefined
        }
        headerExtra={
          <>
            {rowIdx >= 0 && workspaceRows.length > 1 && (
              <div className="detail-stepper" role="group" aria-label="切换上下条记录">
                <Tip label="上一条" shortcut="[">
                  <button
                    type="button"
                    className="geist-icon-btn"
                    style={{ width: 24, height: 24 }}
                    disabled={!canStepPrev}
                    aria-label="上一条记录"
                    onClick={() => stepTo(rowIdx - 1)}
                  >
                    <ChevronLeft size={14} aria-hidden="true" />
                  </button>
                </Tip>
                <span className="detail-stepper-count">
                  {rowIdx + 1} / {workspaceRows.length}
                </span>
                <Tip label="下一条" shortcut="]">
                  <button
                    type="button"
                    className="geist-icon-btn"
                    style={{ width: 24, height: 24 }}
                    disabled={!canStepNext}
                    aria-label="下一条记录"
                    onClick={() => stepTo(rowIdx + 1)}
                  >
                    <ChevronRight size={14} aria-hidden="true" />
                  </button>
                </Tip>
              </div>
            )}

            {typeof location !== 'undefined' && location.protocol !== 'file:' && (
              <CopyButton
                text={shareUrl}
                label="复制链接"
                copiedLabel="已复制"
                tooltip="复制本条记录链接"
                size="xs"
                iconOnly
              />
            )}

            <Tip label="在地图定位此记录">
              <button
                type="button"
                className="geist-icon-btn"
                aria-label="在地图定位"
                onClick={handleLocate}
              >
                <MapPinned size={15} aria-hidden="true" />
              </button>
            </Tip>
          </>
        }
        footer={
          <>
            {canBatchSupplier && (
              <button
                type="button"
                className="geist-btn"
                onClick={() => setOverlay({ type: 'batch', supplier: activeRow.supplier })}
              >
                <Network size={14} aria-hidden="true" />
                <span>批量拉黑</span>
              </button>
            )}
            <BlockButton item={primarySubject} wide />
          </>
        }
      >
        <RecordInspectorBody
          row={activeRow}
          tab={healthTab}
          project={activeTarget.project}
          onTabChange={(next) =>
            setDetailTab(next === 'care' ? 'care' : 'health', activeTarget.project)
          }
        />
      </Sheet>
    )
  }

  // Entity Profile Mode (detail.kind === 'entity')
  const supplier = activeTarget.side === 'supplier' ? index.get(activeTarget.id) : undefined
  const partner = outlets.get(activeTarget.id)
  const entity = supplier ?? partner
  if (!entity) return null

  const entityShareUrl = typeof location !== 'undefined' ? location.href : ''

  return (
    <Sheet
      open={true}
      onClose={closeDetail}
      title={entity.name}
      description={supplier ? '供应商与涉案档案' : '品牌与商户档案'}
      noDrag
      before={
        canGoBack ? (
          <button
            type="button"
            className="geist-btn-ghost geist-btn-sm"
            onClick={popDetail}
            aria-label="返回上一层"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>返回</span>
          </button>
        ) : undefined
      }
      headerExtra={
        typeof location !== 'undefined' && location.protocol !== 'file:' ? (
          <CopyButton
            text={entityShareUrl}
            label="复制链接"
            copiedLabel="已复制"
            tooltip="复制主体档案链接"
            size="xs"
            iconOnly
          />
        ) : undefined
      }
      footer={
        <>
          {supplier && supplier.links.length > 0 && (
            <button
              type="button"
              className="geist-btn"
              onClick={() => setOverlay({ type: 'batch', supplier })}
            >
              <Network size={14} aria-hidden="true" />
              <span>批量拉黑</span>
            </button>
          )}
          <BlockButton item={entity} wide />
        </>
      }
    >
      {supplier ? (
        <SupplierProfileBody
          item={supplier}
          date={activeTarget.date}
          highlightSample={activeTarget.sample}
        />
      ) : (
        partner && <PartnerProfileBody item={partner} highlightSample={activeTarget.sample} />
      )}
    </Sheet>
  )
}
