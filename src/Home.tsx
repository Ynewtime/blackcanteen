import { isAutoLink, isCaseEvent, isSampleLink, noticeRole, type Incident, type Link, type Supplier } from './data/schema.ts'
import traceWebp from '../public/trace.webp'
import { catalogDate } from './data/index.ts'
import { useWindow } from './useWindow.tsx'
import { TraceViews, TraceSwitch } from './TraceViews.tsx'
import { TraceTimeline } from './TraceTimeline.tsx'
import { sampleEdges, timelineData, type TimelineFilters } from './tracing.ts'
import { defaultRegion, placeName, regionLabel, type Region } from './regions.ts'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownWideNarrow, Ban, Download, Link2, MapPinned, Plus, RotateCcw, ShieldAlert,
  ChevronDown, CircleHelp, MapPin, SlidersHorizontal, Waypoints, X,
} from 'lucide-react'
import {
  autoRecordCount, connectedTo, dotDate, entities, incidentFor, incidentStatus, isRetired,
  kinds, matches, namesOf, proofs, recommendedSide, recordScopes, regionFromQuery, reviewFilters,
  searchCatalog, subjectFocus, type Mode, type Outlet, type Side, type Sort,
} from './catalog.ts'
import { mapHash } from './atlas.ts'
import { FilterDialog, initialFilters, preferredFilterSide, RegionPicker, type FilterState } from './Filters.tsx'
import { useApp } from './state.ts'
import { parseView, viewHash } from './viewLink.ts'
import { defaultDirectory, directoryRows } from './downstream.ts'
import { downloadMerchants } from './merchantCsv.ts'
import { Area, BlockButton, DateText, Empty, FoodArt, Modal, OutletArt, ReviewTag, SearchBox, SelectControl, Status } from './ui.tsx'

import { HealthSearch, ImpactButton } from './health/Health.tsx'
import { sampleKey } from './health/assays.ts'
import { grades } from './health/profiles.ts'

const quickSearch = ['哈尔滨福润', '龙岗区', '盒马鲜生', '二氧化硫']
const sortOptions = (side: Side) => [
  { value: 'latest', label: side === 'supplier' ? '最新披露' : '最近记录' },
  { value: 'earliest', label: side === 'supplier' ? '最早披露' : '最早记录' },
  { value: 'links', label: side === 'supplier' ? '关联最多' : '上游最多' },
  { value: 'records', label: '记录最多' },
  { value: 'area', label: '地区拼音' },
  { value: 'name', label: '名称拼音' },
] as const
const tabs = [{ id: 'supplier', label: '供应商清单' }, { id: 'partner', label: '品牌与商户' }] as const

function MoreSamples({name,first,links,side,supplier}:{name:string; first:Link; links:Link[]; side:Side; supplier?:Supplier}) {
  const [show,setShow]=useState(false)
  const { open } = useApp()
  if (links.length<2) return null
  return <>
    <button className="chip more" onClick={()=>setShow(true)} aria-haspopup="dialog"
      aria-label={'另 '+(links.length-1)+' 条，查看'+name+'的全部匹配记录'}>另 {links.length-1} 条</button>
    {show && <Modal className="sample-chooser" title={name} close={()=>setShow(false)}>
      <p className="choice-help">匹配 {links.length} 条记录，点抽检样品可查检验结果与健康影响。</p>
      <ul>{[first,...links.filter(l=>l!==first)].map((l,index)=>{
        const sup = supplier ?? (l as Link & { supplier?: Supplier }).supplier
        const other = side === 'supplier'
          ? (isSampleLink(l) ? '受检单位 · ' : l.evidence + ' · ') + l.target.name
          : sup?.retailOnly ? '受检单位直抽（未列上游）' : (sup ? (noticeRole(sup,l) || '关联上游') + ' · ' + sup.name : '')
        const tested = isSampleLink(l)
        return <li key={sampleKey(l) + '/' + index}>
          <div className="choice-date">{!index && <b>当前记录</b>}{l.period}<ReviewTag status={l.reviewStatus} /></div>
          {other && <p>{other}</p>}
          {tested ? <ImpactButton link={l} variant="card"/> : <button className="case-inline-link" onClick={() => {
            setShow(false)
            if (sup) open({ side: 'supplier', id: sup.id, date: l.eventDate })
          }}><Status>{l.evidence}</Status><span>{l.item} · {l.note.slice(0, 48)}</span></button>}
          {l.sampleId && <small>抽样编号 · {l.sampleId}</small>}
        </li>
      })}</ul>
    </Modal>}
  </>
}

function SupplierCard({ item, links, event, query }: {
  item: Supplier; links: Link[]; event: Incident; query: string
}) {
  const { open, selected } = useApp()
  const sample = links[0]
  const target = sample?.target
  const hasCase = isCaseEvent(event)
  const tested = isSampleLink(sample)
  const failedCount = item.links.filter(isSampleLink).length
  const selfSame = !!(item.selfProduced && target && links.length === 1 && target.fullName === item.fullName)
  const indirectHit = !!(query.trim() && hasCase &&
    !matches(query, ...namesOf(item)) &&
    !links.some(l => matches(query, ...namesOf(l.target), l.item)))
  const show = () => open({ side: 'supplier', id: item.id, date: event.date, sample: tested ? sampleKey(sample) : undefined })
  return <article className={'catalog-card supplier-card' + (hasCase ? ' is-case' : '') + (selected.has(item.id) ? ' marked' : '')}>
    <div className="card-top">
      <FoodArt art={sample?.art ?? item.art} />
      <div className="identity">
        <h3>
          <button className="card-title" onClick={show}>{item.name}</button>
          {indirectHit && <small className="indirect-match-note">案情提及</small>}
        </h3>
        <p><Area>{placeName(item.place) || '地区未披露'}</Area><span>{selfSame ? '自产自制 · 本单位受检' : (noticeRole(item, sample) || sample?.category || item.category)}</span></p>
      </div>
      <BlockButton item={item} />
    </div>
    {hasCase && !tested ? <div className="issue case-issue">
      <div className="case-callout">
        <div className="case-callout-head">
          <Status>{incidentStatus(item, event)}</Status>
          <span>{item.food}</span>
          {failedCount > 0 && <small className="case-extra-badge">另含 {failedCount} 份不合格抽检</small>}
        </div>
        <p className="case-callout-title">{event.title}</p>
      </div>
    </div> : sample && tested ? <div className="issue"><ImpactButton link={sample} variant="card"/></div>
      : <div className="issue case-issue"><div className="case-callout"><Status>{incidentStatus(item, event)}</Status><p className="case-callout-title">{event.title}</p></div></div>}
    {!selfSame && <div className="link-row">
      {target && sample ? <>
        <span className="connection"><Link2 size={16} />{tested ? '被抽样方' : '往来方'}</span>
        <button className={'chip' + (selected.has(target.id) ? ' blocked' : '')}
          title={target.name + ' · ' + sample.period + ' · ' + (tested ? '抽检不合格' : sample.evidence)}
          onClick={() => open({ side: 'partner', id: target.id, sample: tested ? sampleKey(sample) : undefined })}>{target.name}</button>
        <MoreSamples name={item.name} first={sample} links={links} side="supplier" supplier={item}/>
      </> : <span className="connection muted-connection"><ShieldAlert size={15} />涉案查封 · 官方尚未分列问题流向</span>}
    </div>}
    <div className="card-bottom">
      <span className="card-disclosure"><DateText value={event.date} /> 披露</span>
      <ReviewTag status={sample?.reviewStatus} />
      <button className="trace-link" onClick={show}><Waypoints size={16} />查看溯源</button>
    </div>
  </article>
}

function PartnerCard({ item }: { item: Outlet }) {
  const { open, selected } = useApp()
  const sample = item.incoming[0]
  const { supplier, period } = sample
  const location = placeName(item.place, true)
  const tested = isSampleLink(sample)
  const ev = incidentFor(supplier, sample) ?? supplier.events[0]
  const role = supplier.retailOnly ? '直抽受检' : (noticeRole(supplier, sample) || (sample.purchase ? '供应商' : '关联上游'))
  const show = () => open({ side: 'partner', id: item.id, sample: tested ? sampleKey(sample) : undefined })
  return <article className={'catalog-card partner-card' + (!tested ? ' is-risk-link' : '') + (selected.has(item.id) ? ' marked' : '')}>
    <div className="card-top">
      <OutletArt />
      <div className="identity">
        <h3><button className="card-title" onClick={show}>{item.name}</button></h3>
        <p>{location && <Area>{location}</Area>}<span>{item.kind}</span></p>
      </div>
      <BlockButton item={item} />
    </div>
    {tested ? <div className="issue"><ImpactButton link={sample} variant="card"/></div>
      : <div className="issue case-issue">
        <div className="case-callout risk-callout">
          <div className="case-callout-head">
            <Status>{sample.evidence}</Status>
            <span>{sample.item}</span>
          </div>
          <p className="case-callout-title">{ev.title}</p>
        </div>
      </div>}
    <div className="link-row">
      {supplier.retailOnly ? <>
        <span className="connection muted-connection"><Link2 size={15} />通告未另列标称上游</span>
        <MoreSamples name={item.name} first={sample} links={item.incoming} side="partner"/>
      </> : <>
        <span className="connection"><Link2 size={16} />{role}</span>
        <button className={'chip' + (selected.has(supplier.id) ? ' blocked' : '')}
          onClick={() => open({ side: 'supplier', id: supplier.id, date: sample.eventDate, sample: tested ? sampleKey(sample) : undefined })}>{supplier.name}</button>
        <MoreSamples name={item.name} first={sample} links={item.incoming} side="partner"/>
      </>}
    </div>
    <div className="card-bottom">
      <span className="record-period">{period}</span>
      <ReviewTag status={sample.reviewStatus} />
      <button className="trace-link" onClick={show}><Waypoints size={16} />查看溯源</button>
    </div>
  </article>
}

function PersonalMatches({ query }: { query: string }) {
  const { entries, open, setOverlay } = useApp()
  if (!query.trim()) return null
  const direct = entries.filter(entry => !isRetired(entry.id) && matches(query, ...namesOf(entities.get(entry.id) ?? entry)))
  const directIds = new Set(direct.map(item => item.id))
  const related = entries.filter(entry => {
    if (directIds.has(entry.id)) return false
    return connectedTo(entry.id).some(item => matches(query, ...namesOf(item)))
  })
  if (!direct.length && !related.length) return null
  return <div className="personal-match">
    <Ban size={18} />
    <div>
      {[direct, related].map((group, i) => group.length ? <p key={i}>
        <strong>{i ? '关联方在你的黑名单中' : '已在你的黑名单中'}</strong>
        {group.map(entry => <button key={entry.id}
          onClick={() => entities.has(entry.id) ? open(subjectFocus(entry.id)) : setOverlay({ type: 'edit', entry })}>
          {entry.name}
        </button>)}
      </p> : null)}
    </div>
  </div>
}

export function Home() {
  const { setOverlay, notify, go, showMap, focus } = useApp()
  const [initial] = useState(() => parseView(history.state?.homeView || location.hash))
  const [query, setQuery] = useState(initial.query)
  const [filters, setFilters] = useState(initial.filters)
  const [manualCopy, setManualCopy] = useState('')
  const { category, kind, proof, grade, record, review } = filters
  const inferred = !filters.region.key && regionFromQuery(query)
  const region = inferred || filters.region
  const nonLocationText = inferred ? '' : query
  const [side, setSide] = useState<Side>(initial.side)
  const [sort, setSort] = useState<Exclude<Sort, 'curated'>>(initial.sort)
  const [mode, setMode] = useState<Mode>(initial.mode)
  const [cursor, setCursor] = useState(initial.focus ?? '')
  const [dates, setDates] = useState<TimelineFilters>({ axis:'published', year:initial.year || '', direction:initial.direction ?? 'newest' })
  const visual = mode !== 'list' && mode !== 'cards'
  const [popup, show] = useState<'region' | 'filters'>()
  const results = useRef<HTMLElement>(null)
  const userTab = useRef<boolean>(history.state?.manualTab ?? location.hash.startsWith('#/home?'))
  useLayoutEffect(() => {
    if (focus) return
    const homeView = viewHash({ filters, side, sort, mode, query, focus:cursor, year:dates.year, direction:dates.direction })
    if (history.state?.homeView !== homeView || history.state?.manualTab !== userTab.current) {
      history.replaceState({...history.state,homeView,manualTab:userTab.current},'')
    }
  },[focus,filters,side,sort,mode,query,cursor,dates])
  const directoryMatch = useMemo(() => {
    if (!query.trim() || filters.region.key || kind || proof || grade || record || review) return
    const filter = { ...defaultDirectory, q:query, category }
    for (const scope of ['linked','unlinked','all'] as const) {
      const count = directoryRows({...filter,scope}).all.length
      if (count) return {scope,count}
    }
  },[query,category,filters.region.key,kind,proof,grade,record,review])
  const { found, partners } = useMemo(() =>
    searchCatalog(query, category, sort, filters), [query, category, sort, filters])
  const beforeRegion = useMemo(() => popup === 'region' ?
    searchCatalog(nonLocationText, category, 'curated', { kind, proof, grade, record, review, region: defaultRegion }) : undefined,
    [popup, nonLocationText, category, kind, proof, grade, record, review])
  const edges = useMemo(() => visual ? sampleEdges({ found, partners }, side) : [], [found, partners, side, visual])
  const timeline = mode === 'timeline' && edges.length ? timelineData(edges, dates) : undefined
  const visiblePartners = timeline && dates.year ? partners.flatMap(p => {
    const incoming = p.incoming.filter(link => (link.eventDate ?? link.sources[0].date).startsWith(dates.year))
    return incoming.length ? [{ ...p, incoming }] : []
  }) : partners
  const visibleSampleCount = visiblePartners.reduce((n, p) => n + p.incoming.filter(isSampleLink).length, 0)
  const visibleCaseCount = found.filter(r => isCaseEvent(r.event)).length
  const visibleAutoCount = visiblePartners.reduce((n, p) => n + p.incoming.filter(isAutoLink).length, 0)
  const total = side === 'supplier' ? found.length : partners.length
  const otherTotal = side === 'supplier' ? partners.length : found.length
  const {limit,more}=useWindow(JSON.stringify([side,query,filters,sort,mode]),total)
  const extraCount = Number(!!category) + Number(!!kind) + Number(!!proof) + Number(!!grade) + Number(!!record) + Number(!!review)
  const hasChips = !!(category || region.key || extraCount)
  const filtered = !!(query.trim() || hasChips)
  const searching = !!query.trim()
  const jump = () => {
    if (results.current && results.current.getBoundingClientRect().top + 350 > innerHeight) {
      results.current.scrollIntoView({ block: 'start' })
    }
  }
  async function copyResults() {
    const hash = viewHash({ filters: { ...filters, region }, query: nonLocationText, side, sort, mode,
      focus: edges.some(e => e.key === cursor) ? cursor : '', year: dates.year, direction: dates.direction })
    const url = location.origin + location.pathname + hash
    try {
      await navigator.clipboard.writeText(url)
      notify('已复制筛选链接，包含本次查询条件，不含个人黑名单')
    } catch {
      setManualCopy(url)
    }
  }
  function exportResults() {
    try {
      downloadMerchants(visiblePartners)
      notify('已生成 ' + visiblePartners.length + ' 家商户的 CSV 明细，不含个人标记与备注')
    } catch {
      notify('无法导出明细，请检查浏览器的下载权限')
    }
  }
  function changeSearch(value: string) {
    setQuery(value)
    if (!userTab.current) setSide(recommendedSide(value))
  }
  function reset() {
    setQuery('')
    setDates({axis:'published', year:'', direction:'newest'})
    setCursor('')
    userTab.current = false
    setFilters(initialFilters)
    setSide('supplier')
    setSort('latest')
  }
  function selectTab(next: Side) {
    userTab.current = true
    setSide(next)
  }
  function apply(next: FilterState) {
    setFilters(next)
    const targetSide = preferredFilterSide(next, side)
    if (targetSide !== side) selectTab(targetSide)
    show(undefined)
  }
  function applyRegion(next: Region) {
    if (inferred) setQuery('')
    setFilters({ ...filters, region: next })
    if (next.key) selectTab(next.scope)
    show(undefined)
  }
  function quickScope(patch: Partial<FilterState>, preferSide?: Side) {
    setFilters(prev => ({ ...prev, record: '', review: '', ...patch }))
    if (preferSide) selectTab(preferSide)
  }
  function chip(label: string, clear: () => void) {
    return <button className="filter-chip" aria-label={'清除' + label} onClick={clear}>{label}<X size={14} /></button>
  }
  return <HealthSearch value={query}>
    <section className={'hero' + (visual ? ' trace-hero' : '') + (searching && !visual ? ' is-searching' : '')}>
      <div className="container hero-inner">
        <div className="hero-copy">
          <h1>食品安全溯源</h1>
          <p>查询食品抽检不合格、重大涉案通报与供货来源。</p>
          <SearchBox query={query} update={changeSearch} large
            placeholder="搜商户、品牌、食品或地区" onSubmit={() => { if (inferred) applyRegion(inferred); jump() }} />
          {!searching && <div className="suggestions">
            <span>试试搜</span>
            {quickSearch.map(q => <button key={q}
              onClick={() => { userTab.current = false; setFilters(initialFilters); changeSearch(q); jump() }}>{q}</button>)}
          </div>}
        </div>
        <img className="hero-art" src={traceWebp} alt="" width="1440" height="553" />
      </div>
      {!visual && <div className="freshness-strip">
        <div className="container freshness-inner">
          <div className="freshness-pills" role="group" aria-label="快捷筛选口径">
            <button aria-pressed={!record && !review} onClick={() => quickScope({ record: '', review: '' })}>
              全部风险
            </button>
            <button aria-pressed={record === 'sampling' && !review} onClick={() => quickScope({ record: 'sampling' })}>
              抽检不合格
            </button>
            <button aria-pressed={record === 'cases'} onClick={() => quickScope({ record: 'cases', grade: '' }, 'supplier')}>
              督办与涉案
            </button>
            {autoRecordCount > 0 && <button className="auto-pill" aria-pressed={review === 'auto'}
              onClick={() => quickScope({ review: 'auto' }, 'partner')}>
              待人工复核
            </button>}
          </div>
          <button className="freshness-status" onClick={() => setOverlay({ type: 'about' })}>
            <span className="live-dot" aria-hidden="true" />
            <span>数据更新至 <b>{dotDate(catalogDate)}</b></span>
          </button>
        </div>
      </div>}
    </section>
    <section className={'container directory library' + (visual ? ' trace-wide' : '')} ref={results} aria-label="食品供应链查询结果">
      <div className="toolbar">
        <div className="tabs" aria-label="查询类型" role="group">
          {tabs.map(tab => <button key={tab.id} aria-pressed={side === tab.id}
            className={side === tab.id ? 'active' : ''} onClick={() => selectTab(tab.id)}>
            {tab.label}<span>{tab.id === 'supplier' ? found.length : partners.length}</span>
          </button>)}
        </div>
        <div className="tools">
          <button className={'select-control region-trigger' + (region.key ? ' has-value' : '')}
            aria-label={(region.key.split('/').at(-1) || '全部地区') + '，地区与城市'} aria-haspopup="dialog" onClick={() => show('region')}>
            <MapPin size={16} /><span>{region.key.split('/').at(-1) || <><span className="region-prefix">全部</span>地区</>}</span><ChevronDown size={15} />
          </button>
          <button className={'select-control filter-trigger' + (extraCount ? ' has-value' : '')}
            onClick={() => show('filters')} aria-label={extraCount ? '筛选' + extraCount + '项，筛选条件' : '筛选条件'} aria-haspopup="dialog">
            <SlidersHorizontal size={16} /><span>筛选</span>{extraCount > 0 && <b>{extraCount}</b>}
          </button>
          {mode !== 'timeline' && <SelectControl label="排序方式" icon={ArrowDownWideNarrow} options={sortOptions(side)} value={sort} onChange={setSort} />}
          <TraceSwitch value={mode} onChange={next => {
            if (next !== 'timeline') setDates({ axis:'published', year:'', direction:'newest' })
            setMode(next)
          }}/>
        </div>
      </div>
      <p className="sr-only" role="status">{'找到 ' + found.length + ' 家供应商、' + partners.length + ' 家品牌与商户'}</p>
      {hasChips && <div className="filters">
        {region.key && chip(regionLabel(region), () => applyRegion(defaultRegion))}
        {record && chip(recordScopes.find(r => r.value === record)!.label, () => setFilters({ ...filters, record: '' }))}
        {review && chip(reviewFilters.find(r => r.value === review)!.label, () => setFilters({ ...filters, review: '' }))}
        {grade && chip(grades[grade], () => setFilters({ ...filters, grade: '' }))}
        {category && chip(category, () => setFilters({ ...filters, category: '' }))}
        {kind && chip(kinds.find(k => k.value === kind)!.label, () => setFilters({ ...filters, kind: '' }))}
        {proof && chip(proofs.find(p => p.value === proof)!.label, () => setFilters({ ...filters, proof: '' }))}
        <button className="subtle" onClick={reset}><RotateCcw size={14} />重置</button>
      </div>}
      {directoryMatch && <button className="flow-match" onClick={() => go('downstream',
        { q:query, category, scope:directoryMatch.scope, view:mode === 'cards' ? 'list' : mode })}>
        <Waypoints size={16} />
        {directoryMatch.scope==='linked' ? directoryMatch.count+' 条关系对应问题批次' :
          '另有 '+directoryMatch.count+' 条往来记录，未证实关联问题批次'}
        <span>{directoryMatch.scope==='linked' ? '查看下游名单' : '查看往来'}</span>
      </button>}
      <PersonalMatches query={query} />
      {total > 0 && <div className="merchant-intro">
        <p className="scope-note">
          <button className="scope-help" aria-haspopup="dialog" title="查看数据口径与核对说明" onClick={() => setOverlay({type:'about',grades:true})}>
            <span className="scope-stat">{visibleSampleCount.toLocaleString('zh-CN')} 份不合格样品</span>
            {visibleCaseCount > 0 && <span className="scope-stat">· {visibleCaseCount} 家涉案督办</span>}
            {visibleAutoCount > 0 && <span className="scope-stat">· {visibleAutoCount} 条待人工复核</span>}
            <CircleHelp size={14} aria-label="查看数据与等级说明"/>
          </button>
        </p>
        <div className="result-actions">
          {region.key && !nonLocationText.trim() && <button className="subtle" onClick={() =>
            showMap(mapHash({ area: region.key, layer: region.scope === 'partner' ? 'store' : 'up' }), true)}>
            <MapPinned size={15} />地图查看
          </button>}
          {location.protocol !== 'file:' && <button className="subtle share-view" aria-label="复制筛选链接" onClick={copyResults}
            title="仅复制当前查询词、筛选和排序，不含个人标记与备注">
            <Link2 size={15}/>复制筛选链接</button>}
          <button className="subtle" disabled={!visiblePartners.length} onClick={exportResults} title="按筛选结果导出明细、健康影响与来源">
            <Download size={15} />导出 CSV
          </button>
          {side==='partner' && filtered && !!visiblePartners.length && <button className="trace-link" onClick={() => setOverlay({ type: 'selection', partners:visiblePartners })}>
            <Ban size={15} />批量拉黑结果
          </button>}
        </div>
      </div>}
      {timeline ? <TraceTimeline data={timeline} value={dates} change={patch => setDates(prev => ({ ...prev,...patch }))}
        select={edge => setCursor(edge.key)}/>
        : edges.length && (mode === 'graph' || mode === 'columns') ? <TraceViews mode={mode}
        rows={edges} pivot={side === 'supplier' ? 'up' : 'down'} focus={cursor}
        onSelect={(key,pivot) => { setCursor(key); selectTab(pivot === 'up' ? 'supplier' : 'partner') }}/>
        : total ? <><div className={'catalog ' + (visual ? 'cards' : mode)}>
        {side === 'supplier' ? found.slice(0,limit).map(({ supplier, links, event }) =>
          <SupplierCard key={supplier.id} item={supplier} links={links} event={event} query={nonLocationText} />) :
          partners.slice(0,limit).map(partner => <PartnerCard key={partner.id} item={partner} />)}
      </div>{more}</> : <Empty
        title={otherTotal > 0 ? (side === 'supplier' ? '供应商中无匹配记录，在品牌与商户找到 ' + otherTotal + ' 家' : '品牌与商户中无匹配记录，在供应商找到 ' + otherTotal + ' 家')
          : (category || region.key || kind || proof || grade || record || review) ? '没有符合条件的风险记录' : '未查到对应的风险或抽检记录'}
        hint={otherTotal > 0 ? '点下方按钮即可切换查看另一侧结果。' : '可换用商户全称、食品名、地区或抽样编号。未收录不代表安全。'}
        actions={<>
          {otherTotal > 0 && <button className="primary" onClick={() => selectTab(side === 'supplier' ? 'partner' : 'supplier')}>
            查看这 {otherTotal} 家{side === 'supplier' ? '商户' : '供应商'}
          </button>}
          <button className="secondary" onClick={reset}>查看全部</button>
          {query.trim() && !otherTotal && !category && !region.key && !kind && !proof && !grade && !record && !review && !directoryMatch &&
          <button className="secondary" onClick={() => setOverlay({ type: 'add', value: query.trim() })}>
            <Plus size={17} />手动拉黑
          </button>}
        </>} />}
    </section>
    {manualCopy && <Modal title="复制筛选链接" close={() => setManualCopy('')}>
      <p className="helper">链接包含查询词和筛选条件，不含个人标记与备注。请选中并复制下方链接。</p>
      <textarea className="copy-field" aria-label="筛选链接" readOnly value={manualCopy} onFocus={e => e.currentTarget.select()} />
    </Modal>}
    {popup === 'filters' && <FilterDialog filters={filters} query={query} side={side} apply={apply} close={() => show(undefined)} />}
    {beforeRegion && <RegionPicker value={region} close={() => show(undefined)} apply={applyRegion}
      partners={beforeRegion.partners} suppliers={beforeRegion.found.map(r => r.supplier)} />}
  </HealthSearch>
}
