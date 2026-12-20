import { noticeRole } from './data/schema.ts'
import { useWindow } from './useWindow.tsx'
import { TraceViews, TraceSwitch } from './TraceViews.tsx'
import { TraceTimeline } from './TraceTimeline.tsx'
import { sampleEdges, timelineData, type TimelineFilters } from './tracing.ts'
import { defaultRegion, placeName, regionLabel, type Region } from './regions.ts'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDownWideNarrow, Ban, Download, Link2, Plus, RotateCcw,
  ChevronDown, CircleHelp, MapPin, SlidersHorizontal, Waypoints, X,
} from 'lucide-react'
import {
  connectedTo, entities, kinds, matches, isRetired, namesOf, proofs, recommendedSide, regionFromQuery, searchCatalog,
  subjectFocus, type Mode, type Outlet, type Side, type Sort,
} from './catalog.ts'
import type { Incident, Link, Supplier } from './data/schema.ts'
import { FilterDialog, initialFilters, RegionPicker, type FilterState } from './Filters.tsx'
import { useApp } from './state.ts'
import { parseView, viewHash } from './viewLink.ts'
import { defaultDirectory, directoryRows } from './downstream.ts'
import { downloadMerchants } from './merchantCsv.ts'
import { Area, BlockButton, DateText, Empty, FoodArt, Modal, OutletArt, SearchBox, SelectControl } from './ui.tsx'

import { HealthSearch, ImpactButton } from './health/Health.tsx'
import { sampleOf } from './health/registry.ts'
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

function MoreSamples({name,first,links,side}:{name:string; first:Link; links:Link[]; side:Side}) {
  const [show,setShow]=useState(false)
  if (links.length<2) return null
  return <>
    <button className="chip more" onClick={()=>setShow(true)} aria-haspopup="dialog"
      aria-label={'另 '+(links.length-1)+' 份，查看'+name+'的全部匹配样品'}>另 {links.length-1} 份</button>
    {show && <Modal className="sample-chooser" title={name} close={()=>setShow(false)}>
      <p className="choice-help">匹配 {links.length} 份样品，点商品查看检验结果和健康影响。</p>
      <ul>{[first,...links.filter(l=>l!==first)].map((l,index)=>{
        const {supplier}=sampleOf(l)
        const other=side==='supplier'?'受检单位 · '+l.target.name:(noticeRole(supplier,l)||'关联上游')+' · '+supplier.name
        return <li key={sampleKey(l)}>
          <div className="choice-date">{!index && <b>当前样品</b>}{l.period}</div>
          <p>{other}</p>
          <ImpactButton link={l} variant="card"/>
          {l.sampleId && <small>抽样编号 · {l.sampleId}</small>}
        </li>
      })}</ul>
    </Modal>}
  </>
}

function SupplierCard({ item, links, event }: { item: Supplier; links: Link[]; event: Incident }) {
  const { open, selected } = useApp()
  const sample=links[0]
  const target=sample.target
  const show = () => open({ side: 'supplier', id: item.id, date: event.date, sample:sampleKey(sample) })
  return <article className={'catalog-card supplier-card' + (selected.has(item.id) ? ' marked' : '')}>
    <div className="card-top">
      <FoodArt art={sample.art ?? item.art} />
      <div className="identity">
        <h3><button className="card-title" onClick={show}>{item.name}</button></h3>
        <p><Area>{placeName(item.place) || '地区未披露'}</Area><span>{noticeRole(item,sample) || sample.category || item.category}</span></p>
      </div>
      <BlockButton item={item} />
    </div>
    <div className="issue"><ImpactButton link={sample} variant="card"/></div>
    <div className="link-row">
      <span className="connection"><Link2 size={16} />被抽样方</span>
      <button className={'chip' + (selected.has(target.id) ? ' blocked' : '')}
        title={target.name + ' · ' + sample.period + ' · 抽检不合格'}
        onClick={() => open({ side: 'partner', id: target.id, sample:sampleKey(sample) })}>{target.name}</button>
      <MoreSamples name={item.name} first={sample} links={links} side="supplier"/>
    </div>
    <div className="card-bottom">
      <span className="card-disclosure"><DateText value={event.date} /> 披露</span>
      <button className="trace-link" onClick={show}><Waypoints size={16} />查看溯源</button>
    </div>
  </article>
}

function PartnerCard({ item }: { item: Outlet }) {
  const { open, selected } = useApp()
  const sample=item.incoming[0]
  const {supplier,period}=sample
  const location = placeName(item.place, true)
  const role=noticeRole(supplier,sample) || (sample.purchase ? '供应商' : '关联上游')
  const show = () => open({ side: 'partner', id: item.id, sample:sampleKey(sample) })
  return <article className={'catalog-card partner-card' + (selected.has(item.id) ? ' marked' : '')}>
    <div className="card-top">
      <OutletArt />
      <div className="identity">
        <h3><button className="card-title" onClick={show}>{item.name}</button></h3>
        <p>{location && <Area>{location}</Area>}<span>{item.kind}</span></p>
      </div>
      <BlockButton item={item} />
    </div>
    <div className="issue"><ImpactButton link={sample} variant="card"/></div>
    <div className="link-row">
      <span className="connection"><Link2 size={16} />{role}</span>
      <button className={'chip' + (selected.has(supplier.id) ? ' blocked' : '')}
        onClick={() => open({ side: 'supplier', id: supplier.id, date: sample.eventDate, sample:sampleKey(sample) })}>{supplier.name}</button>
      <MoreSamples name={item.name} first={sample} links={item.incoming} side="partner"/>
    </div>
    <div className="card-bottom">
      <span className="record-period">{period}</span>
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
  const { setOverlay, notify, go, focus } = useApp()
  const [initial] = useState(() => parseView(history.state?.homeView || location.hash))
  const [query, setQuery] = useState(initial.query)
  const [filters, setFilters] = useState(initial.filters)
  const [manualCopy, setManualCopy] = useState('')
  const { category, kind, proof, grade } = filters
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
  // Keep the user's place on Back without exposing typed searches in the URL.
  useLayoutEffect(() => {
    if (focus) return
    const homeView = viewHash({ filters, side, sort, mode, query, focus:cursor, year:dates.year, direction:dates.direction })
    if (history.state?.homeView !== homeView || history.state?.manualTab !== userTab.current) {
      history.replaceState({...history.state,homeView,manualTab:userTab.current},'')
    }
  },[focus,filters,side,sort,mode,query,cursor,dates])
  const directoryMatch = useMemo(() => {
    if (!query.trim() || filters.region.key || kind || proof || grade) return
    const filter = { ...defaultDirectory, q:query, category }
    // A search may match a different order from a customer with a tested lot.
    // Show the count, and open that wider scope only if explicitly requested.
    for (const scope of ['linked','unlinked','all'] as const) {
      const count = directoryRows({...filter,scope}).all.length
      if (count) return {scope,count}
    }
  },[query,category,filters.region.key,kind,proof,grade])
  const { found, partners } = useMemo(() =>
    searchCatalog(query, category, sort, filters), [query, category, sort, filters])
  const beforeRegion = useMemo(() => popup === 'region' ?
    searchCatalog(nonLocationText, category, 'curated', { kind, proof, grade, region: defaultRegion }) : undefined,
    [popup, nonLocationText, category, kind, proof, grade])
  const edges = useMemo(() => visual ? sampleEdges({ found, partners }, side) : [], [found, partners, side, visual])
  const timeline = mode === 'timeline' && edges.length ? timelineData(edges, dates) : undefined
  const visiblePartners = timeline && dates.year ? partners.flatMap(p => {
    const incoming = p.incoming.filter(link => (link.eventDate ?? link.sources[0].date).startsWith(dates.year))
    return incoming.length ? [{ ...p, incoming }] : []
  }) : partners
  const total = side === 'supplier' ? found.length : partners.length
  const {limit,more}=useWindow(JSON.stringify([side,query,filters,sort,mode]),total)
  const extraCount = Number(!!category) + Number(!!kind) + Number(!!proof) + Number(!!grade)
  const filtered = !!(query.trim() || category || region.key || extraCount)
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
    if (next.kind || next.proof) selectTab('partner')
    show(undefined)
  }
  function applyRegion(next: Region) {
    if (inferred) setQuery('')
    setFilters({ ...filters, region: next })
    if (next.key) selectTab(next.scope)
    show(undefined)
  }
  function chip(label: string, clear: () => void) {
    return <button className="filter-chip" aria-label={'清除' + label} onClick={clear}>{label}<X size={14} /></button>
  }
  return <HealthSearch value={query}>
    <section className={'hero' + (visual ? ' trace-hero' : '')}>
      <div className="container hero-inner">
        <div className="hero-copy">
          <h1>食品安全溯源<span className="period" /></h1>
          <p>查抽检不合格的食品、健康影响与供货来源。</p>
          <SearchBox query={query} update={changeSearch} large
            placeholder="搜商户、供应商、食品或检验项目" onSubmit={() => { if (inferred) applyRegion(inferred); jump() }} />
          <div className="suggestions">
            <span>试试搜</span>
            {quickSearch.map(q => <button key={q}
              onClick={() => { userTab.current = false; setFilters(initialFilters); changeSearch(q); jump() }}>{q}</button>)}
          </div>
        </div>
        <img className="hero-art" src={import.meta.env.BASE_URL + 'trace.webp'} alt="" width="1440" height="553" />
      </div>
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
      {filtered && <div className="filters">
        {nonLocationText.trim() && chip(nonLocationText.trim(), () => changeSearch(''))}
        {region.key && chip(regionLabel(region), () => applyRegion(defaultRegion))}
        {grade && chip(grades[grade], () => setFilters({ ...filters, grade: '' }))}
        {category && chip(category, () => setFilters({ ...filters, category: '' }))}
        {kind && chip(kinds.find(k => k.value === kind)!.label, () => setFilters({ ...filters, kind: '' }))}
        {proof && chip(proofs.find(p => p.value === proof)!.label, () => setFilters({ ...filters, proof: '' }))}
        {filtered && <button className="subtle" onClick={reset}><RotateCcw size={14} />重置</button>}
      </div>}
      {directoryMatch && <button className="flow-match" onClick={() => go('downstream',
        { q:query, category, scope:directoryMatch.scope, view:mode === 'cards' ? 'list' : mode })}>
        <Waypoints size={16} />
        {directoryMatch.scope==='linked' ? directoryMatch.count+' 条关系对应问题批次' :
          directoryMatch.count+' 条往来未证实关联问题批次'}
        <span>{directoryMatch.scope==='linked' ? '查看下游名单' : '筛选查看'}</span>
      </button>}
      <PersonalMatches query={query} />
      {total > 0 && <div className="merchant-intro">
        <p className="scope-note">
          <button className="scope-help" aria-haspopup="dialog" title="查看数据与等级说明" onClick={() => setOverlay({type:'about',grades:true})}>
            {visiblePartners.reduce((n,p) => n + p.incoming.length, 0).toLocaleString('zh-CN')} 份不合格样品<CircleHelp size={14} aria-label="查看数据与等级说明"/>
          </button>
          <span>点等级查看实测结果和食用建议</span>
        </p>
        <div className="result-actions">
          {location.protocol !== 'file:' && <button className="subtle share-view" aria-label="复制筛选链接" onClick={copyResults}
            title="仅复制当前查询词、筛选和排序，不含个人标记与备注">
            <Link2 size={15}/>复制筛选链接</button>}
          <button className="subtle" disabled={!visiblePartners.length} onClick={exportResults} title="按筛选结果导出样品明细、健康影响与来源">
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
          <SupplierCard key={supplier.id} item={supplier} links={links} event={event} />) :
          partners.slice(0,limit).map(partner => <PartnerCard key={partner.id} item={partner} />)}
      </div>{more}</> : <Empty title={(category || region.key || kind || proof || grade) ? '没有符合条件的不合格记录' : '未查到对应的抽检不合格记录'}
        hint="可换用商户全称、食品名或抽样编号。资料为公开记录选编，未收录不代表安全。"
        actions={<>
          <button className="secondary" onClick={reset}>查看全部</button>
          {query.trim() && !category && !region.key && !kind && !proof && !grade && !directoryMatch &&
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
