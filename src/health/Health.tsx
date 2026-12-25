import { createContext, useContext, useState } from 'react'
import {
  Activity,
  ChevronRight,
  CircleHelp,
  ExternalLink,
  FileText,
  HeartPulse,
  Info,
  MapPinned,
  PhoneCall,
} from 'lucide-react'
import { distinct, dotDate, normalized } from '../catalog.ts'
import { noticeRole, type Link } from '../data/schema.ts'
import { Disclosure, Segmented, SelectMenu, Sheet, type SelectOption } from '../sdk.tsx'
import { useApp } from '../state.ts'
import { CopyButton } from '../ui.tsx'
import { adviceFor } from './advice.ts'
import { basisDescription, comparison } from './assays.ts'
import { assessment, gradeHint, gradeOptions, type Impact } from './impact.ts'
import { PeerReadings } from './PeerReadings.tsx'
import { degrees, gradeKeys, gradeNotes, grades, type Grade } from './profiles.ts'
import { references, type ReferenceId } from './references.ts'
import { healthHash, readCare, sampleMap, sampleOf, type Sample } from './registry.ts'

const gradeDotColor: Record<Grade, string> = {
  serious: '#e5484d',
  caution: '#d97706',
  indicator: '#0070f3',
  unclear: '#71717a',
}

export function GradeTag({ grade }: { grade: Grade }) {
  return (
    <span className={`grade-tag grade-${grade}`}>
      <span className={`geist-dot tone-${grade}`} aria-hidden="true" />
      <span>{grades[grade]}</span>
    </span>
  )
}

const gradeSelectOptions: readonly SelectOption<Grade | ''>[] = [
  { value: '', label: '健康等级' },
  ...gradeOptions.slice(1).map((o) => ({
    value: o.value,
    label: o.label,
    dot: o.value ? gradeDotColor[o.value] : undefined,
  })),
]

export function GradeFilter({
  value = '',
  onChange,
}: {
  value?: Grade | ''
  onChange: (g: Grade | '') => void
}) {
  return (
    <SelectMenu
      label="健康影响等级"
      icon={HeartPulse}
      compact
      value={value}
      options={gradeSelectOptions}
      onChange={onChange}
    />
  )
}

export function GradeKey() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 12.5, lineHeight: 1.55 }}>
      <p style={{ color: 'var(--ink-secondary)' }}>
        {gradeHint} 详情中的「影响程度」说明已知条件下可能出现的后果。
      </p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {gradeKeys.map((grade) => (
          <div
            key={grade}
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: 10,
              padding: '8px 10px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border)',
              background: 'var(--bg-canvas)',
            }}
          >
            <GradeTag grade={grade} />
            <span style={{ color: 'var(--ink-secondary)', flex: 1 }}>{gradeNotes[grade]}</span>
          </div>
        ))}
      </div>
      <p style={{ color: 'var(--ink-muted)', fontSize: 12 }}>
        实测为上限的 1.1 倍，表示高出 10%。同一项目的超限幅度可能不同，等级不会按倍数升降。实际影响还取决于摄入量、频率、体重和个人敏感性。
      </p>
    </div>
  )
}

export function GradeGuide() {
  return (
    <Disclosure
      title={
        <>
          <CircleHelp size={14} aria-hidden="true" />
          <span>影响等级怎么分？</span>
        </>
      }
    >
      <GradeKey />
    </Disclosure>
  )
}

// Point to a matching secondary test without changing a sample's overall grade.
export const HealthSearch = createContext('')

export function useMatchedItem(link?: Link) {
  const query = useContext(HealthSearch)
  if (!link || !query.trim()) return
  const { primary, items } = assessment(link)
  if (items.length < 2) return
  const terms = query.trim().split(/\s+/).map(normalized).filter(Boolean)
  const hit = (i: Impact) => terms.some((q) => normalized(i.name + ' ' + i.assay[0]).includes(q))
  return hit(primary) ? undefined : items.find(hit)
}

export function Project({ link }: { link: Link }) {
  const { primary, items } = assessment(link)
  const match = useMatchedItem(link)
  return (
    <>
      {primary.name}
      {match && (
        <>
          、
          <mark
            className="project-hit"
            style={{
              background: 'var(--amber-bg)',
              color: 'var(--ink)',
              padding: '0 3px',
              borderRadius: 3,
            }}
          >
            {match.name}
          </mark>
        </>
      )}
      {items.length > (match ? 2 : 1) && (
        <span className="project-more" style={{ color: 'var(--ink-muted)', marginLeft: 4 }}>
          等 {items.length} 项
        </span>
      )}
    </>
  )
}

export function FindingTitle({ link }: { link: Link }) {
  return (
    <span className="finding-title" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
      <span>{link.item.split(' · ')[0]}</span>
      <span className="project-name" style={{ color: 'var(--ink-muted)', fontWeight: 400 }}>
        <Project link={link} />
      </span>
    </span>
  )
}

type TriggerProps = { link: Link; variant?: 'card' | 'inline' | 'compact' }

export function ImpactButton({ link, variant = 'inline' }: TriggerProps) {
  const { showHealth } = useApp()
  const { primary } = assessment(link)
  const match = useMatchedItem(link)
  const full = variant === 'card'
  return (
    <button
      type="button"
      className={`geist-btn geist-btn-sm impact-open impact-${variant} grade-${primary.grade}`}
      aria-haspopup="dialog"
      title={
        full
          ? `${primary.name} · ${primary.effect}。点击查看检验结果与食用建议`
          : '查看健康影响、检验结果与食用建议'
      }
      onClick={(e) => {
        e.stopPropagation()
        showHealth(link, match?.assay[0])
      }}
      style={{ height: 'auto', minHeight: 28, padding: '4px 8px', justifyContent: 'space-between', maxWidth: '100%' }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minWidth: 0, flexWrap: 'wrap' }}>
        <GradeTag grade={primary.grade} />
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {variant === 'compact' ? (
            <Project link={link} />
          ) : (
            <>
              {match && <b className="for-project">{primary.name} · </b>}
              {full ? primary.headline : primary.effect}
            </>
          )}
        </span>
      </span>
      <ChevronRight size={14} aria-hidden="true" />
      <span className="sr-only">
        查看{link.item}的健康影响及实测结果
      </span>
    </button>
  )
}

const external = { target: '_blank', rel: 'noopener noreferrer', referrerPolicy: 'no-referrer' } as const

function Citations({ refs }: { refs: readonly ReferenceId[] }) {
  if (!refs.length) return null
  return (
    <div className="medical-citations">
      <span>科普依据</span>
      {refs.map((id) => (
        <a key={id} {...external} href={references[id].url}>
          <span>{references[id].title}</span>
          <ExternalLink size={11} aria-hidden="true" />
        </a>
      ))}
    </div>
  )
}

function Reading({ text, series }: { text: string; series: boolean }) {
  if (!series) return <>{text}</>
  const parts = text.match(/[^;；,，、]+[;；,，、]?/g)
  if (!parts) return <>{text}</>
  return (
    <>
      {parts.map((part, i) => (
        <span className="assay-part" key={i} style={{ display: 'inline-block', marginRight: 2 }}>
          {part}
        </span>
      ))}
    </>
  )
}

function AssayFindings({ item, sample }: { item: Impact; sample?: Sample }) {
  const [name, reading, standard, label, basis] = item.assay
  const times = comparison(item.assay)
  const displayName = item.name.replace(/与明示不符$/, '')
  const showDetail = !basis || !['claim', 'within'].includes(basis) || ['糖', '酒精度'].includes(name)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {showDetail && (
        <p style={{ fontSize: 13, color: 'var(--ink-secondary)', lineHeight: 1.55 }}>{item.detail}</p>
      )}
      {basis && (
        <div className="assay-basis">
          <Info size={14} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>{basisDescription(item.assay)}</span>
        </div>
      )}
      {item.readingNote && (
        <div className="assay-basis">
          <Info size={14} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>{item.readingNote}</span>
        </div>
      )}

      <dl className="assay-table">
        <div>
          <dt>影响程度</dt>
          <dd>{degrees[item.degree]}</dd>
        </div>
        {name !== displayName && (
          <div>
            <dt>原文项目</dt>
            <dd>{name}</dd>
          </div>
        )}
        <div>
          <dt>{name === '标签' ? '检验结果' : '实测结果'}</dt>
          <dd>
            {reading ? (
              <Reading text={reading} series={!!item.readingNote} />
            ) : (
              <span style={{ color: 'var(--ink-muted)', fontWeight: 400 }}>
                未收录实测值，请以通报原文为准
              </span>
            )}
          </dd>
        </div>
        {standard && (
          <div>
            <dt>标准要求</dt>
            <dd>
              <Reading text={standard} series={!!item.readingNote} />
            </dd>
          </div>
        )}
        {label && (
          <div>
            <dt>明示要求</dt>
            <dd>{label}</dd>
          </div>
        )}
        {times && (
          <div style={{ gridColumn: '1 / -1' }}>
            <dt>超限幅度</dt>
            <dd style={{ color: 'var(--ink)' }}>{times}</dd>
          </div>
        )}
      </dl>

      {times && (
        <p style={{ fontSize: 12, color: 'var(--ink-muted)', lineHeight: 1.5 }}>
          仅比较本次实测和上限，不能由此换算对人的伤害或患病概率。
        </p>
      )}
      {times && sample && <PeerReadings sample={sample} assay={item.assay} />}
      <Citations refs={item.refs} />
    </div>
  )
}

function HealthAssayRow({
  item,
  sample,
  expanded,
  single,
}: {
  item: Impact
  sample?: Sample
  expanded: boolean
  single: boolean
}) {
  const cleanName = item.name.replace(/与明示不符$/, '')
  if (single) {
    return (
      <section className="assay-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <GradeTag grade={item.grade} />
          <strong style={{ fontSize: 14, color: 'var(--ink)' }}>{cleanName}</strong>
        </div>
        <p style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink)' }}>{item.effect}</p>
        <AssayFindings item={item} sample={sample} />
      </section>
    )
  }

  return (
    <Disclosure
      defaultOpen={expanded}
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <GradeTag grade={item.grade} />
          <strong style={{ fontSize: 13.5, color: 'var(--ink)' }}>{cleanName}</strong>
          <span style={{ fontSize: 12.5, color: 'var(--ink-secondary)', fontWeight: 400 }}>
            {item.effect}
          </span>
        </span>
      }
    >
      <AssayFindings item={item} sample={sample} />
    </Disclosure>
  )
}

function Guidance({ items }: { items: Impact[] }) {
  const tips = items.flatMap((item) => {
    const advice = adviceFor(item)
    return advice ? [{ ...advice, name: item.name }] : []
  })
  const refs = new Set<ReferenceId>([
    ...tips.map((t) => t.ref),
    'care',
    'urgent',
    'emergency',
    'proof',
    'traceCare',
  ])

  return (
    <section className="care-guide">
      <div className="care-urgent">
        <PhoneCall size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
        <div>
          <strong style={{ display: 'block', marginBottom: 2 }}>出现呼吸困难、昏迷或抽搐</strong>
          <p>
            请立即呼叫急救。在中国大陆拨打 <a href="tel:120" style={{ fontWeight: 600, color: 'inherit', textDecoration: 'underline' }}>120</a>。
          </p>
        </div>
      </div>

      {tips.map((tip) => (
        <div className="care-specific" key={tip.name}>
          <strong style={{ display: 'block', marginBottom: 3 }}>{tip.name} · 特别提醒</strong>
          <p>{tip.text}</p>
        </div>
      ))}

      <h4>核对产品和批次</h4>
      <p>
        对照商品名、厂家、商标和生产日期或批号。抽样编号用于查通报，通常和包装条码不同。仅凭同品牌、同一家店无法确定买到了这批食品。
      </p>

      <h4>确认同批，停止食用或使用</h4>
      <p>
        不要继续用这批原料做饭或给他人食用。保留包装、剩余样品和购买凭证。批次不清楚时，先向商家核实。可按监管部门的召回或处置通知处理，食品安全问题可向 12315 反映。
      </p>

      <h4>有不适，尽快就医</h4>
      <p>
        若出现呕吐、腹泻等症状，请尽快就医，尤其是便血、反复呕吐喝不进水或明显脱水。告诉医生吃了什么、时间、份量和出现的症状，并出示包装或通报。
      </p>
      <p style={{ color: 'var(--ink-muted)', fontSize: 12.5 }}>
        怀疑中毒时请及时求医。抽检结论和本站等级都不能代替医生判断。
      </p>

      <Citations refs={[...refs]} />
    </section>
  )
}

export type HealthInlineTab = 'results' | 'care'

export type HealthInlineProps = {
  link: Link
  sample?: Sample
  tab?: HealthInlineTab
  project?: string
  showGuide?: boolean
}

export function HealthInline({
  link,
  sample,
  tab = 'results',
  project,
  showGuide = false,
}: HealthInlineProps) {
  const resolvedSample = sample ?? sampleOf(link)
  const { primary, items } = assessment(link)
  const first = items.find((i) => i.assay[0] === project) ?? primary
  const list = [...new Set([first, primary, ...items])]

  return (
    <div className="health-inline">
      {tab === 'care' ? (
        <Guidance items={list} />
      ) : (
        <>
          {list.length > 1 && (
            <p style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              共 {list.length} 项不合格
              {first !== primary ? (
                <>
                  ，先看「{first.name}」
                  {first.grade !== primary.grade && (
                    <>。本批次另有「{primary.name}」属{grades[primary.grade]}项</>
                  )}
                </>
              ) : (
                '，展开各项查看实测结果'
              )}
            </p>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {list.map((item, i) => (
              <HealthAssayRow
                key={item.assay[0]}
                sample={resolvedSample}
                item={item}
                expanded={i === 0}
                single={list.length === 1}
              />
            ))}
          </div>

          <div className="grade-disclaimer">
            <Activity size={14} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
            <span>
              本站按项目和判定原因提示可能后果，等级不按超限倍数升降。实际影响取决于摄入量、频率和个人情况。
            </span>
          </div>

          {showGuide && <GradeGuide />}
        </>
      )}
    </div>
  )
}

function SampleEvidence({ sample }: { sample: Sample }) {
  const l = sample.link
  return (
    <div className="detail-card">
      <div className="detail-section-title">
        <span className="with-icon">
          <FileText size={13} aria-hidden="true" />
          <span>本批次抽检依据</span>
        </span>
      </div>
      <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
        {noticeRole(sample.supplier, l) || (sample.orders.length ? '供应商' : '通报上游')} ·{' '}
        {sample.supplier.fullName}
      </p>
      {l.origin === 'case' && (
        <p style={{ fontSize: 12.5, color: 'var(--ink-secondary)' }}>
          {l.note.slice(l.note.indexOf('。') + 1)}
        </p>
      )}
      {l.sampleId && (
        <p className="mono" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
          抽样编号 · {l.sampleId}
        </p>
      )}
      {l.locator && <p style={{ fontSize: 12, color: 'var(--ink-muted)' }}>{l.locator}</p>}
      <div className="inline-citations">
        {distinct(l.sources).map((s) => (
          <a key={s.url} {...external} href={s.url}>
            <span>
              {s.publisher} · {dotDate(s.date)}
            </span>
            <ExternalLink size={11} aria-hidden="true" />
          </a>
        ))}
      </div>
    </div>
  )
}

export function HealthDialog({ sample, project }: { sample: Sample; project?: string }) {
  const { closeHealth, showMap } = useApp()
  const [tab, setTab] = useState<HealthInlineTab>(() => (readCare(location.hash) ? 'care' : 'results'))
  const l = sample.link
  const shareUrl =
    location.origin + location.pathname + healthHash(sample, project, tab === 'care')

  const handleTabChange = (next: HealthInlineTab) => {
    setTab(next)
    history.replaceState(history.state, '', healthHash(sample, project, next === 'care'))
  }

  const handleLocate = () => {
    closeHealth()
    showMap(sampleMap(sample), true)
    requestAnimationFrame(() =>
      document.querySelector('.workspace-map-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
    )
  }

  return (
    <Sheet
      open={true}
      onClose={closeHealth}
      title={l.item}
      description={`${l.period} · ${l.target.fullName || l.target.name} 受检`}
      noDrag
      headerExtra={
        <>
          {location.protocol !== 'file:' && (
            <CopyButton
              text={shareUrl}
              label="复制链接"
              copiedLabel="已复制"
              tooltip={tab === 'care' ? '复制食用建议链接' : '复制健康影响链接'}
              size="xs"
            />
          )}
          <button type="button" className="geist-btn geist-btn-sm" onClick={handleLocate}>
            <MapPinned size={13} aria-hidden="true" />
            <span>地图定位</span>
          </button>
        </>
      }
      footer={
        <button type="button" className="geist-btn" onClick={closeHealth}>
          关闭
        </button>
      }
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-muted)' }}>
          {l.mark ? `商标 · ${l.mark}` : '抽检健康影响提示'}
        </span>
        <Segmented<HealthInlineTab>
          label="切换检验结果与食用建议"
          value={tab}
          onChange={handleTabChange}
          options={[
            { value: 'results', label: '检验结果' },
            { value: 'care', label: '吃过怎么办' },
          ]}
        />
      </div>

      <HealthInline link={l} sample={sample} tab={tab} project={project} showGuide />
      <SampleEvidence sample={sample} />
    </Sheet>
  )
}
