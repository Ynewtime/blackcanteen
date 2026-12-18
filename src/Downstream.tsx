import { grades } from './health/profiles.ts'
import { HealthSearch, ImpactButton } from './health/Health.tsx'
import { sampleKey } from './health/assays.ts'
import { useWindow } from './useWindow.tsx'
import { sampleContext } from './sampleContext.ts'
import { DirectoryFilters } from './DirectoryFilters.tsx'
import { SampleNotice, Connection } from './SampleNotice.tsx'
import { Disclosure } from './Disclosure.tsx'
import { TraceSwitch, TraceViews } from './TraceViews.tsx'
import { TraceTimeline } from './TraceTimeline.tsx'
import { timelineData, tradeEdges } from './tracing.ts'
import { Observation } from './TraceEvidence.tsx'
import { useId, useMemo, useState } from 'react'
import {
  ArrowRight, ArrowUp, BookOpenCheck, ChevronDown, CircleHelp,
  Download, ExternalLink, FileSearch, Link2, RotateCcw, SlidersHorizontal, Store, X,
} from 'lucide-react'
import { dotDate, index, matches, namesOf } from './catalog.ts'
import { reviewedOn, suppliers } from './data/index.ts'
import { supplies } from './data/downstream/index.ts'
import type { Review, Supply, SupplyStatus } from './data/downstream/schema.ts'
import {
  activeCount, recentFrom, byUpstream, countBuyers, coverages, defaultDirectory, directoryHash, directoryReviews,
  directoryRows, directoryCsv, kinds, orderings, parseDirectory, reviewsCsv, reviewIndex,
  defaultScope, scopeLabels, scopedRows, supplierRows, scopedReview, type DirectoryScope,
  statusAt, statusLabel, statuses, timeKinds, whenLabel, type DirectoryFilter, type Relation,
} from './downstream.ts'
import { csvText, downloadCsv } from './merchantCsv.ts'
import { useApp } from './state.ts'
import { Empty, FoodArt, Modal, SearchBox } from './ui.tsx'

const statusKeys: (SupplyStatus | '')[] = ['', 'current', 'recent', 'history', 'uncertain', 'ended']
const scopeNote = '同一供应商和下游只计一条关系。点开名称可查每笔记录和原文。'
const coverageKeys: DirectoryFilter['coverage'][] = ['', 'known', 'missing']

// Show the document publisher or the site actually hosting the material.
// A review can also link to an investigation that did not establish a customer.
const documents = new Map(supplies.flatMap(s => s.refs.map(ref => [s.id + '/' + ref.url, ref] as const)))
const publishers: Record<string, string> = {
  'www.chinanews.com': '中国新闻网', 'www.thepaper.cn': '澎湃新闻', 'www.samr.gov.cn': '市场监管总局',
  'www.ganzhou.gov.cn': '赣州市政府', 'www.luoyuan.gov.cn': '罗源县政府', 'amr.sz.gov.cn': '深圳市市场监管局',
  'www.cqn.com.cn': '中国质量新闻网', 'finance.sina.cn': '新浪财经', 'www.cdht.gov.cn': '成都高新区',
  'finance.sina.com.cn': '新浪财经', 'www.sohu.com': '搜狐', 'www.shsafc.org': '上海市食品化妆品质量安全管理协会',
  'www.worldseafoodshanghai.com': '上海渔博会', 'www.yongyifoods.com': '永益食品',
  'www.zs.gov.cn': '中山市政府', 'www.luoding.gov.cn': '罗定市政府', 'www.gzstv.com': '贵州广播电视台',
  'www.shanwei.gov.cn': '汕尾市政府', 'qms.foodmate.net': '食品伙伴网', 'scjgj.fujian.gov.cn': '福建省市场监管局',
  'www.shijieshipin.com': '世界食品网', 'www.jiangmen.gov.cn': '江门市政府', 'amr.yzcity.gov.cn': '永州市市场监管局',
  'www.dg.gov.cn': '东莞市政府', 'news.cqjjnet.com': '江津网', 'scjgj.cq.gov.cn': '重庆市市场监管局',
  'scjg.jl.gov.cn': '吉林省市场监管厅', 'cg.gt.cn': '通用技术集团',
  'zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn': '浙江政务网附件',
}

function sourceLabel(ref: Pick<Supply['refs'][number],'publisher'|'title'>) {
  if (ref.publisher === '山东龙盛食品股份有限公司' && /年度报告/.test(ref.title)) {
    return '龙盛 ' + ref.title.match(/\d{4}/)?.[0] + (ref.title.includes('半年度') ? ' 半年报' : ' 年报')
  }
  return ref.publisher.replace(/（.*$/, '').replace('吉林省市场监督管理厅', '吉林省市场监管厅')
}

function ReviewLinks({ review }: { review: Review }) {
  return <div className="check-sources">
    {review.urls.map((href, i) => {
      const url = new URL(href)
      const page = url.hash.match(/page=(\d+)/)?.[1]
      const label = page ? '第 ' + page + ' 页' : url.pathname.match(/\.(pdf|xlsx?)/i)?.[1].toUpperCase()
      const ref = documents.get(review.id + '/' + href) ??
        index.get(review.id)!.events.flatMap(e=>e.sources).find(s=>s.url===href)
      const name = ref ? sourceLabel(ref) : publishers[url.hostname] || url.hostname
      const text = (i + 1) + '. ' + name + (label ? ' · ' + label : '')
      const title = ref?.title || url.hostname
      return <a key={href} href={href} target="_blank" rel="noopener noreferrer"
        title={title} aria-label={text + '，' + index.get(review.id)!.name + '核查来源，' + title}>
        {text}<ExternalLink size={12} />
      </a>
    })}
  </div>
}

function ReviewCard({ review, scope, clear }: { review: Review; scope:DirectoryScope; clear?: () => void }) {
  const { open, go } = useApp()
  const supplier = index.get(review.id)!
  const rows = supplierRows(review.id,scope)
  return <article className={'flow-check' + (clear ? ' focused' : '')}>
    <div className="check-company">
      <FoodArt art={supplier.art} />
      <div><h3>{supplier.name}</h3><small>{supplier.fullName}</small></div>
    </div>
    <div className="check-body"><p>{review.summary}</p><ReviewLinks review={review} /></div>
    <div className="check-actions">
      <button className="subtle" onClick={() => open({ side: 'supplier', id: supplier.id })}>抽检档案</button>
      {clear ? <button className="subtle" onClick={clear}>取消限定<X size={14} /></button>
        : rows.length ? <button className="trace-link" onClick={() => go('downstream', { supplier: supplier.id, scope })}>
          {rows.length} 条供货关系</button>
          : <span>本范围无记录</span>}
    </div>
  </article>
}

function RelationRow({ row, scope }: { row: Relation; scope:DirectoryScope }) {
  const { go, open, directory } = useApp()
  const [expanded, toggle] = useState(false)
  const contentId = useId()
  const { supplier, latest: s, records } = row
  const status = statusAt(s, reviewedOn)
  const ref = s.refs[0]
  const context = sampleContext(row)
  const location = s.place || '地区未列明'
  const label = s.timing === 'unknown' ? timeKinds.unknown : whenLabel(s)
  const mixed = context.matched.length>0 && context.matched.length<records.length
  const product = context.role==='unlinked' ? s.product : context.sample.item+(context.examples.length>1 ? ' 等 '+context.examples.length+' 份样品':'')
  const sameSupplier = supplierRows(supplier.id,scope).length
  const current = parseDirectory(directory??'')
  return <li className={'flow-row' + (expanded ? ' expanded' : '')}>
    <div className="flow-columns">
      <div className="flow-customer">
        <button aria-expanded={expanded} aria-controls={contentId} onClick={() => toggle(!expanded)}
          aria-label={s.name + '与' + supplier.name + (s.sale ? '的交易依据' : '的供货依据')}>
          {s.name}
        </button>
        <small>{kinds[s.kind]} · {location}</small>
      </div>
      <div className="flow-producer">
        <FoodArt art={context.role!=='unlinked'?context.sample.art ?? supplier.art:supplier.art} />
        <div><strong>{supplier.name}</strong><small>{s.via ? '经中间商 · ' : s.sale ? '财报客户 · ' : ''}{mixed && '抽检样品 · '}{product}</small>
          {context.role!=='unlinked' && !expanded && <ImpactButton link={context.sample} variant="compact"/>}
        </div>
      </div>
      <div className="flow-time">
        <strong>{label}</strong>
        <small>{mixed ? '最近往来 · '+s.product : s.basis}{records.length > 1 && ' · 共 ' + records.length + ' 条'}</small>
      </div>
      <div className="flow-state">
        <span className={'role-label ' + context.role}>{context.shortLabel}</span>
        <small className={'supply-badge ' + status}>{statusLabel(s, status)}</small>
      </div>
      <div className="flow-publisher">
        <a href={ref.url} target="_blank" rel="noopener noreferrer" title={ref.title + ' · ' + ref.locator}>
          <span>{sourceLabel(ref)}</span><ExternalLink size={13} />
        </a>
        <small>{ref.date ? dotDate(ref.date) + ' 披露' : '披露日未明'}</small>
      </div>
      <ChevronDown className="flow-chevron" size={17} aria-hidden="true" />
    </div>
    <div className="flow-details" id={contentId} hidden={!expanded}>
      {expanded && <>
        <div className="flow-inspection"><SampleNotice row={row}/><Connection row={row}/></div>
        <div className={'flow-route' + (s.sale ? ' reported' : '')}>
          <span>{supplier.fullName}</span>{s.sale ? <Link2 size={16} /> : <ArrowRight size={16} />}
          {s.via && <><span>经 {s.via}</span><ArrowRight size={16} /></>}
          <span>{s.full}</span>
        </div>
        {records.map((item,i) => <Observation item={item} key={i} compact={records.length===1 && item.sample?.role==='tested' && !!item.sample.rowId}/>)}
        <div className="flow-jump">
          <button className="subtle" onClick={() => open({ side: 'supplier', id: supplier.id, date:context.incident.date, sample:sampleKey(context.sample) })}>查看上游抽检档案</button>
          {sameSupplier>1 && (current?.supplier!==supplier.id || current.incident) &&
            <button className="trace-link" onClick={() => go('downstream', { supplier: supplier.id, scope })}>
              查看该供应商的 {sameSupplier} 条关系
            </button>}
        </div>
      </>}
    </div>
  </li>
}

function RelationList({ rows, scope }: { rows: Relation[]; scope:DirectoryScope }) {
  const [limit, setLimit] = useState(18)
  return <>
    <div className="flow-table">
      <div className="flow-columns flow-head" aria-hidden="true">
        <span>下游企业 / 门店</span><span>{scope==='linked'||scope==='tested'||scope==='handled' ? '供应商与抽检样品' : '供应商与商品'}</span><span>记录时间</span><span>抽检关联</span><span>来源与披露日</span>
      </div>
      <ul>{rows.slice(0, limit).map(row => <RelationRow key={row.key} row={row} scope={scope} />)}</ul>
    </div>
    <div className="flow-more">
      {limit < rows.length && <button className="secondary" onClick={() => setLimit(l => l + 24)}>
        查看更多（剩余 {rows.length - limit} 条）<ChevronDown size={15} /></button>}
      {rows.length > 5 && <button className="subtle" onClick={() => window.scrollTo({ top: 0 })}><ArrowUp size={15} />返回顶部</button>}
    </div>
  </>
}

function SupplyStates({ rows, status, select }: {
  rows:Relation[]
  status:DirectoryFilter['status']
  select:(status:DirectoryFilter['status'])=>void
}) {
  const hints = {
    current:'核查日有明确的在供凭据',
    recent:dotDate(recentFrom)+' 至 '+dotDate(reviewedOn),
    history:'最近可确认的记录早于 '+dotDate(recentFrom),
    uncertain:'供货日未披露，或记录跨过半年分界日',
    ended:'曾明确停止采购，后续待核实',
  }
  return <Disclosure className="state-picker" label={'供货状态，' + (status ? statuses[status] : '全部状态')} active={!!status} trigger={<>
    {status ? statuses[status] : '全部状态'}<ChevronDown size={15}/>
  </>}>
    {statusKeys.map(value => <button key={value} data-status={value} aria-pressed={status === value}
      onClick={() => select(value)}>
      <div>{value ? statuses[value] : '全部状态'}{value && <small>{hints[value]}</small>}</div>
      <span>{value ? rows.filter(r => statusAt(r.latest) === value).length : rows.length}</span>
    </button>)}
  </Disclosure>
}

function DirectoryContent({ f }: { f: DirectoryFilter }) {
  const { go, filterDirectory, notify } = useApp()
  const [manualCopy, setManualCopy] = useState('')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [rules, setRules] = useState(false)
  const isReview = f.view === 'reviews'
  const { all, filtered:matchesFilter } = useMemo(() => directoryRows(f), [f])
  // Don't silently replace an old deep link to a hidden customer with the first
  // different company. Let the visitor opt in to that scope or drop the focus.
  const hiddenFocus = !!f.focus && !matchesFilter.some(r=>r.key===f.focus)
  const filtered = hiddenFocus ? [] : matchesFilter
  const edges = useMemo(() => tradeEdges(filtered), [filtered])
  const timeline = f.view === 'timeline' ? timelineData(edges, f) : undefined
  const matchingSuppliers = !isReview && !f.supplier && !all.length && f.q.trim()
    ? suppliers.filter(s => matches(f.q, ...namesOf(s))) : []
  const selected = !isReview && !all.length && reviewIndex.get(f.supplier || (matchingSuppliers.length === 1 ? matchingSuppliers[0].id : ''))
  const matchingChecks = useMemo(() => isReview ? directoryReviews(f.q,'',f.scope) : [], [isReview,f.q,f.scope])
  const checks = f.coverage ? directoryReviews(f.q, f.coverage, f.scope) : matchingChecks
  const reviewWindow=useWindow(JSON.stringify([f.q,f.coverage,f.scope]),checks.length)
  const named = matchingChecks.filter(c => supplierRows(c.id,f.scope).length).length
  const nearby = all.filter(r => statusAt(r.latest) === 'recent').length
  const noActive = !activeCount && f.status === 'current'
  const size = isReview ? checks.length : filtered.length
  const alternate = !size && f.scope !== 'all' && !isReview
    ? directoryRows({...f, scope:'all'}).filtered : []
  const otherTrades = hiddenFocus ? Number(alternate.some(row=>row.key===f.focus)) : alternate.length
  const scopeCount = scopedRows(f.scope)
  const noBuyers = selected && !byUpstream.get(selected.id)?.length
  const canWiden = !hiddenFocus && f.scope==='linked' && !!otherTrades
  const rangeTitle = scopeLabels[f.scope]
  const exportSize = timeline?.shown.length ?? size
  const visual = !isReview && f.view !== 'list'
  function change(patch: Partial<DirectoryFilter>) { filterDirectory({ ...f, focus: '', ...patch }) }
  function copyLink() {
    const link = location.origin + location.pathname + directoryHash(f)
    if (!navigator.clipboard) return setManualCopy(link)
    navigator.clipboard.writeText(link).then(() => notify('已复制下游名单链接，不含个人标记和备注'), () => setManualCopy(link))
  }
  function exportRows() {
    const data = isReview ? reviewsCsv(checks, f.scope) : timeline
      ? directoryCsv(timeline.shown.map(edge => edge.trade!)) : directoryCsv(filtered)
    if (timeline) data[0][6] = '本条记录时间'
    const file = isReview ? '供应商核查' : timeline ? '供货时间线' : '下游企业名单'
    downloadCsv(csvText(data), '黑食堂-' + file + '-' + rangeTitle + '-' + reviewedOn + '.csv')
    notify('已导出 ' + exportSize + ' 条' + (isReview ? '核查记录' : timeline ? '供货记录' : '供货关系') + '，含原文链接')
  }

  const chips: [string, Partial<DirectoryFilter>][] = []
  if (!isReview && f.scope !== defaultScope) chips.push([rangeTitle, { scope:defaultScope }])
  if (f.supplier) chips.push([index.get(f.supplier)!.name, { supplier:'',incident:'' }])
  if (f.incident) chips.push(['通报 '+dotDate(f.incident),{incident:''}])
  if (f.grade) chips.push([grades[f.grade], {grade:''}])
  if (f.category) chips.push([f.category, { category:'' }])
  if (f.kind) chips.push([kinds[f.kind], { kind:'' }])
  if (f.region) chips.push([f.region === 'unknown' ? '地区未披露' : f.region, { region:'' }])
  if (f.timing) chips.push([timeKinds[f.timing], { timing:'' }])
  if (f.sort !== defaultDirectory.sort && f.view !== 'timeline') chips.push([orderings[f.sort], { sort:defaultDirectory.sort }])
  const onlySales = filtered.length > 0 && filtered.every(r => r.latest.sale)
  const total = isReview ? size + ' 家供应商' : timeline
    ? new Set(timeline.shown.map(e => e.key)).size + ' 条供货关系 · ' + exportSize + ' 条记录'
    : onlySales ? countBuyers(filtered) + ' 家财报客户'
    : size + ' 条关系 · ' + countBuyers(filtered) + ' 个下游主体'

  return <section className={'flow-page workbench' + (visual ? ' is-visual' : '')}>
    <header className="lookup">
      <div className="trace-wide lookup-inner">
        <div className="lookup-heading">
          <div className="lookup-title">
            <h1>{isReview ? '供应商核查' : '下游企业名单'}<span className="period" /></h1>
            {!isReview && <button className="subtle audit-link" onClick={() => go('downstream', { view:'reviews', scope:f.scope })}>
              <BookOpenCheck size={16}/>逐家核查</button>}
          </div>
          <p className="flow-actions">
            <button className={'scope-caption '+f.scope} aria-haspopup="dialog" onClick={()=>setFiltersOpen(true)}
              aria-label={'切换关联范围，'+rangeTitle}>{rangeTitle}<ChevronDown size={13}/></button>
            <span role="status">{total}</span>
            <span className="as-of">核查至 {dotDate(reviewedOn)}</span></p>
        </div>
        <div className="lookup-controls">
          <SearchBox query={f.q} update={q => change({ q, year:'' })}
            placeholder={isReview ? '搜索供应商或核查说明' : '搜索供应商、品牌、门店或商品'} />
          {isReview ? <button className="secondary" onClick={() => history.state?.returnToList ? history.back() : go('downstream',{scope:f.scope})}>
            <Store size={16} />下游名单</button> :
            <button type="button" className={'secondary flow-filter-toggle' + (chips.length ? ' active' : '')}
              aria-haspopup="dialog" aria-label={'筛选' + (chips.length || '') + '供货关系'} onClick={() => setFiltersOpen(true)}>
              <SlidersHorizontal size={17}/>筛选{!!chips.length && <b>{chips.length}</b>}
            </button>}
        </div>
      </div>
    </header>
    <div className="trace-wide workspace-body">
      <div className="workspace-nav">
        {f.view === 'reviews' ? <div className="trace-switch audit-switch" role="group" aria-label="核查结果">
          {coverageKeys.map(coverage => <button key={coverage} aria-pressed={f.coverage === coverage} onClick={() => change({ coverage })}>
            {coverage ? (f.scope==='all' ? coverages[coverage] : coverage==='known' ? '有记录' : '无记录') : '全部'}
            <span>{coverage === 'known' ? named : coverage === 'missing' ? matchingChecks.length - named : matchingChecks.length}</span>
          </button>)}
        </div> : <TraceSwitch value={f.view} trade onChange={view => {
          if (view !== 'cards') filterDirectory({ ...f, view, axis:'trade', year:'', direction:'newest' })
        }}/>}
        <div className="workspace-options">
          {!isReview && <SupplyStates rows={all} status={f.status} select={status => change({ status, year:'' })}/>}
          <div className="direct-actions">
            <button className="subtle" onClick={() => setRules(true)}><CircleHelp size={16}/>判定标准</button>
            {location.protocol!=='file:' && <button className="subtle" onClick={copyLink}><Link2 size={15}/>复制链接</button>}
            <button className="subtle" onClick={exportRows} disabled={!exportSize}><Download size={15}/>导出 CSV</button>
          </div>
          <Disclosure label="更多操作" className="record-actions" trigger={<><span>更多</span><ChevronDown size={15}/></>}>
            <button onClick={() => setRules(true)}><CircleHelp size={16}/>判定标准</button>
            {location.protocol !== 'file:' && <button className="menu-file" onClick={copyLink}><Link2 size={16}/>复制链接</button>}
            <button className="menu-file" onClick={exportRows} disabled={!exportSize}><Download size={16}/>导出 CSV</button>
          </Disclosure>
        </div>
      </div>
      {(chips.length > 0 || f.status || (f.view === 'timeline' && (f.year || f.direction !== 'newest' || f.axis !== 'trade'))) && <div className="query-chips">
        {chips.map(([name,patch]) => <button key={name} className="filter-chip" onClick={() => change(patch)}>
          {name}<X size={13}/></button>)}
        {f.status && <button className="filter-chip" aria-label={'清除'+statuses[f.status]} onClick={()=>change({status:'',year:''})}>{statuses[f.status]}<X size={13}/></button>}
        {f.view==='timeline' && f.year && <button className="filter-chip" aria-label="清除年份" onClick={()=>change({year:''})}>{f.year==='unknown'?'日期未披露':f.year+' 年'}<X size={13}/></button>}
        <button className="subtle reset-all" onClick={() => filterDirectory({ view: f.view })}><RotateCcw size={14}/>重置</button>
      </div>}
      {noBuyers && selected && <ReviewCard review={scopedReview(selected,f.scope)} scope={f.scope}
        clear={() => change(f.supplier ? {supplier:'',incident:''} : {q:''})}/>}
      {!size ? <Empty icon={FileSearch}
        title={canWiden ? '未查到能对应不合格样品的记录' : hiddenFocus ? '链接中的关系不在当前范围内'
          : noActive ? '尚无可确认的当前供货' : noBuyers ? '这家供应商的下游尚未确认'
          : isReview ? '没有匹配的供应商' : '当前筛选范围内没有记录'}
        hint={hiddenFocus && f.scope===defaultScope && otherTrades ? '这条往来未证实关联问题批次，默认已隐藏。'
          : canWiden ? '另有往来记录，未证实涉及不合格样品。切换范围后可查看。'
          : noActive ? '历史交易或单次采购无法证明核查日仍在供货，也不能推定已停供。'
          : noBuyers ? '可在上方核查说明中查阅已公开的资料。'
          : '可更换关键词或调整筛选条件。未收录不代表没有往来。'}
        actions={<>
          {!!otherTrades && <button className="secondary" onClick={() => change({scope:'all',focus:f.focus,year:''})}>
            {hiddenFocus ? '切换到全部往来并查看该关系' : '筛选全部往来（'+otherTrades+' 条）'}
          </button>}
          {noActive && !!nearby && <button className="primary" onClick={() => change({status:'recent',year:''})}>查看近期供货（{nearby}）</button>}
          {f.status && !!all.length && <button className="secondary" onClick={()=>change({status:'',year:''})}>查看已有供货记录</button>}
          {hiddenFocus && !!matchesFilter.length && <button className="secondary" onClick={()=>change({focus:''})}>返回当前范围</button>}
          <button className="secondary" onClick={() => filterDirectory({ view: f.view })}>{isReview ? '查看全部供应商' : '返回默认名单'}</button>
        </>}
      /> : f.view === 'reviews' ? <><div className="flow-reviews">{checks.slice(0,reviewWindow.limit).map(c => <ReviewCard key={c.id} review={c} scope={f.scope} />)}</div>{reviewWindow.more}</>
        : f.view === 'list' ? <RelationList key={directoryHash(f)} rows={filtered} scope={f.scope} />
        : f.view === 'timeline' ? <TraceTimeline data={timeline!} value={f} change={change}
            select={e => change({focus:e.key})}/>
        : <TraceViews mode={f.view} scope={f.scope} rows={edges} pivot={f.pivot} focus={f.focus}
            onSelect={(focus,pivot) => change({ focus,pivot })} />}
      <div className="scope-strip">
        <span>{isReview ? '共核查 ' + suppliers.length + ' 家供应商，其中 ' + new Set(scopeCount.map(r=>r.supplier.id)).size + ' 家在本范围内有记录。' : !size ? '可查看每家供应商的核查结果。' : timeline ? '每条记录按原文标注时间。统计期末不代表交货日。' : scopeNote}</span>

      </div>
    </div>
    {filtersOpen && <DirectoryFilters f={f} close={() => setFiltersOpen(false)}
      apply={draft => {
        if (directoryHash(f)!==directoryHash(draft)) {
          const focus = draft.focus && directoryRows(draft).filtered.some(r=>r.key===draft.focus) ? draft.focus : ''
          change({...draft,focus})
        }
        setFiltersOpen(false)
      }}/>}
    {manualCopy && <Modal title="复制名单链接" close={() => setManualCopy('')}>
      <p className="helper">选中并复制链接。链接包含查询条件，不含个人标记。</p>
      <textarea className="copy-field" readOnly aria-label="名单链接" value={manualCopy} onFocus={e => e.currentTarget.select()} />
    </Modal>}
    {rules && <Modal title="怎样确认供货关系？" close={() => setRules(false)}>
      <div className="about-text">
        <h3>交易与抽检分开看</h3><p>在「筛选」中可按抽检关联查询。受检单位以通报中列出的被抽样单位为准。经手方由同一批次的通报或追溯材料明确列出。纯销售关系不能证明买家收到该批产品，品牌和其他分店也不能套用检验结论。</p>
        <p>默认「问题批次」只保留有明确样品依据的记录，时间和次数按匹配的交易计算。「未证实关联」只列所有记录都未匹配的上下游组合。选择「全部往来」可查看完整资料，包括同一家下游的其他交易。图中虚线连接的财报客户只表示公司销售往来。历史交易按时间归入「历史供货」，不能据此确认具体交货。</p>
        <h3>当前供货</h3><p>截至 {dotDate(reviewedOn)}，有覆盖该日的实际履约记录或供需方对持续供货的明确确认。仅有合同、入围或最近一次采购都不够。</p>
        <h3>近期供货</h3><p>以核查日为准，往前推六个月，含 {dotDate(recentFrom)} 和 {dotDate(reviewedOn)}。购销、配送或当时明确在供的记录落在期间内即可。只给出范围时，整个可确认区间须落在近半年内。不能据此认定今天仍在供货。</p>
        <h3>历史供货与时间待核</h3><p>能确认最近一次记录早于 {dotDate(recentFrom)}，标为历史供货。仅确认曾供货，日期缺失或统计期跨过分界日，标为时间待核。半年报不按报告发布日计入近期。</p>
        <h3>停采或闭店</h3><p>资料明确记载当时已停止采购或门店已关闭。仅限所列主体，之后是否恢复需另行核实。</p>
        <h3>时间和来源</h3><p>优先显示实际购销时间。报告期只说明期内有销售，在供披露只说明当时的情况。批次、抽样、采访和通报日期不会填作送货日。点击下游名称可查看完整路径和出处。</p>
        <h3>统计范围</h3><p>同一供应商与下游按披露全称合并，分店分开。下游名称按公司、门店或品牌原名去重，不等同于独立法人数量。品牌记录不推及所有门店。地区按披露的下游所在地筛选。默认先看当前和近期供货，再按业态、可确认时间排列。上游品类以抽检档案为准。时间线逐条展示所选关系的资料，按年份筛选和导出单条记录。精确到年或月时保留原精度，区间按截止日排序，不能视作送货日。</p>
        <p>供货关系本身不计入不合格样品，也不参与批量拉黑。公开资料不能覆盖全部订单，未收录不代表没有往来。</p>
      </div>
    </Modal>}
  </section>
}

export function Downstream() {
  const { directory, go } = useApp()
  const data = useMemo(() => parseDirectory(directory ?? '#/downstream'), [directory])
  if (!data) return <section className="container sub-page">
    <Empty title="名单链接的条件已失效" hint="请重新选择供应商或筛选条件。"
      actions={<button className="primary" onClick={() => go('downstream')}>查看下游名单</button>} />
  </section>
  return <HealthSearch value={data.q}><DirectoryContent f={data} /></HealthSearch>
}
