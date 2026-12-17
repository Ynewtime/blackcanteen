import { useRef, useState } from 'react'
import {
  ArrowDownWideNarrow, Ban, FileText, LayoutGrid, Link2, List, Plus, RotateCcw,
  SlidersHorizontal, Waypoints, X,
} from 'lucide-react'
import {
  categories, connectedTo, entities, matches, namesOf, recommendedSide, searchCatalog,
  sourcesOf, subjectFocus, type Mode, type Outlet, type Side, type Sort,
} from './catalog.ts'
import type { Category, Incident, Link, Supplier } from './data/schema.ts'
import { useApp } from './state.ts'
import { Area, BlockButton, DateText, Empty, FoodArt, OutletArt, SearchBox, SelectControl, Status } from './ui.tsx'

const quickSearch = ['哈尔滨福润', '麦当劳', '盒马鲜生', '酸菜']
const sortOptions = [
  { value: 'curated', label: '默认排序' },
  { value: 'latest', label: '最新披露' },
  { value: 'earliest', label: '最早披露' },
  { value: 'links', label: '关联最多' },
] as const
const categoryOptions = [{ value: '' as const, label: '全部品类' }, ...categories.map(k => ({ value: k, label: k }))]
const tabs = [{ id: 'supplier', label: '供应商清单' }, { id: 'partner', label: '品牌与商户' }] as const

function SupplierCard({ item, links, event }: { item: Supplier; links: Link[]; event: Incident }) {
  const { open, selected } = useApp()
  const displayLinks = [...links, ...item.links.filter(l => !links.includes(l))]
  const limit = displayLinks.slice(0, 2).some(l => l.target.name.length > 7) ? 1 : 2
  const remainder = displayLinks.length - limit
  const show = () => open({ side: 'supplier', id: item.id, date: event.date })
  return <article className={'catalog-card supplier-card' + (selected.has(item.id) ? ' marked' : '')}>
    <div className="card-top">
      <FoodArt art={item.art} />
      <div className="identity">
        <h3><button className="card-title" onClick={show}>{item.name}</button></h3>
        <p><Area>{item.area}</Area><i />{item.food}</p>
      </div>
      <BlockButton item={item} />
    </div>
    <div className="issue"><Status>{event.status}</Status><span>{event.title}</span></div>
    <div className="link-row">
      <span className="connection"><Link2 size={16} />历史关联</span>
      {displayLinks.slice(0, limit).map(({ target, period, evidence }) =>
        <button key={target.id} className={'chip' + (selected.has(target.id) ? ' blocked' : '')}
          title={target.name + ' · ' + period + ' · ' + evidence}
          onClick={() => open({ side: 'partner', id: target.id })}>{target.name}</button>)}
      {remainder > 0 && <button className="chip more" onClick={show}
        aria-label={'查看其余 ' + remainder + ' 家关联商户'}>+{remainder}</button>}
      {!displayLinks.length && <span className="muted">暂无已核实下游</span>}
    </div>
    <div className="card-bottom">
      <DateText value={event.date} />
      <span className="with-icon ref-count"><FileText size={14} />{sourcesOf(item).length} 个来源</span>
      <button className="trace-link" onClick={show}><Waypoints size={16} />查看溯源</button>
    </div>
  </article>
}

function PartnerCard({ item }: { item: Outlet }) {
  const { open, selected } = useApp()
  const { supplier, evidence, item: food, period } = item.incoming[0]
  const show = () => open({ side: 'partner', id: item.id })
  return <article className={'catalog-card partner-card' + (selected.has(item.id) ? ' marked' : '')}>
    <div className="card-top">
      <OutletArt />
      <div className="identity">
        <h3><button className="card-title" onClick={show}>{item.name}</button></h3>
        <p>{item.kind}</p>
      </div>
      <BlockButton item={item} />
    </div>
    <div className="issue">{item.incoming.length === 1
      ? <><Status>{evidence}</Status><span>{food}</span></>
      : <><Status>{item.incoming.length + ' 条记录'}</Status>
        <span>{item.incoming.map(edge => edge.supplier.food).join('、')}</span></>}</div>
    <div className="link-row">
      <span className="connection"><Link2 size={16} />供应商</span>
      <button className={'chip' + (selected.has(supplier.id) ? ' blocked' : '')}
        onClick={() => open({ side: 'supplier', id: supplier.id })}>{supplier.name}</button>
      {item.incoming.slice(1, 2).map(edge =>
        <button key={edge.supplier.id} className={'chip' + (selected.has(edge.supplier.id) ? ' blocked' : '')}
          onClick={() => open({ side: 'supplier', id: edge.supplier.id })}>{edge.supplier.name}</button>)}
      {item.incoming.length > 2 && <button className="chip more" onClick={show}>+{item.incoming.length - 2}</button>}
    </div>
    <div className="card-bottom">
      <span>{item.incoming.length > 1 ? item.incoming.map(edge => edge.period.slice(0, 4)).join(' / ') : period}</span>
      <button className="trace-link" onClick={show}><Waypoints size={16} />查看溯源</button>
    </div>
  </article>
}

function PersonalMatches({ query }: { query: string }) {
  const { entries, open, setOverlay } = useApp()
  if (!query.trim()) return null
  const direct = entries.filter(entry => matches(query, ...namesOf(entities.get(entry.id) ?? entry)))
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
  const { setOverlay } = useApp()
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category | ''>('')
  const [side, setSide] = useState<Side>('supplier')
  const [sort, setSort] = useState<Sort>('curated')
  const [mode, setMode] = useState<Mode>('cards')
  const results = useRef<HTMLElement>(null)
  const { found, partners } = searchCatalog(query, category, sort)
  const total = side === 'supplier' ? found.length : partners.length
  const filtered = query.trim() || category
  const jump = () => {
    if (results.current && results.current.getBoundingClientRect().top + 350 > innerHeight) {
      results.current.scrollIntoView({ block: 'start' })
    }
  }
  function changeSearch(value: string) {
    setQuery(value)
    setSide(recommendedSide(value))
  }
  function reset() {
    changeSearch('')
    setCategory('')
    setSort('curated')
  }
  return <>
    <section className="hero">
      <div className="container hero-inner">
        <div className="hero-copy">
          <h1>食品安全溯源<span className="period" /></h1>
          <p>查供应商，追溯关联品牌，建立<span className="hero-extra">自己的</span>饮食黑名单。</p>
          <SearchBox query={query} update={changeSearch} large
            placeholder="搜索供应商、品牌、门店或食品" onSubmit={jump} />
          <div className="suggestions">
            <span>试试搜</span>
            {quickSearch.map(q => <button key={q}
              onClick={() => { setCategory(''); changeSearch(q); jump() }}>{q}</button>)}
          </div>
        </div>
        <img className="hero-art" src="/trace.webp" alt="" width="1440" height="553" />
      </div>
    </section>
    <section className="container directory" ref={results} aria-label="食品供应链查询结果">
      <div className="toolbar">
        <div className="tabs" aria-label="查询类型" role="group">
          {tabs.map(tab => <button key={tab.id} aria-pressed={side === tab.id}
            className={side === tab.id ? 'active' : ''} onClick={() => setSide(tab.id)}>
            {tab.label}<span>{tab.id === 'supplier' ? found.length : partners.length}</span>
          </button>)}
        </div>
        <div className="tools">
          <SelectControl label="食品品类" icon={SlidersHorizontal} options={categoryOptions} value={category} onChange={setCategory} />
          <SelectControl label="排序方式" icon={ArrowDownWideNarrow} options={sortOptions} value={sort} onChange={setSort} />
          <div className="view-switch" role="group" aria-label="显示方式">
            <button aria-label="卡片视图" aria-pressed={mode === 'cards'} onClick={() => setMode('cards')}><LayoutGrid size={17} /></button>
            <button aria-label="列表视图" aria-pressed={mode === 'list'} onClick={() => setMode('list')}><List size={18} /></button>
          </div>
        </div>
      </div>
      <p className="sr-only" role="status">{'找到 ' + found.length + ' 家供应商、' + partners.length + ' 家品牌与商户'}</p>
      {filtered && <div className="filters">
        <span>筛选结果</span>
        {query.trim() && <button className="filter-chip" onClick={() => changeSearch('')}>{query.trim()}<X size={14} /></button>}
        {category && <button className="filter-chip" onClick={() => setCategory('')}>{category}<X size={14} /></button>}
        <button className="subtle" onClick={reset}><RotateCcw size={14} />重置</button>
      </div>}
      <PersonalMatches query={query} />
      {side === 'partner' && total > 0 && <p className="scope-note">
        这里列出有历史供货或抽检记录的商户，关联本身不代表产品有问题或目前仍在合作。
      </p>}
      {total ? <div className={'catalog ' + mode}>
        {side === 'supplier' ? found.map(({ supplier, links, event }) =>
          <SupplierCard key={supplier.id} item={supplier} links={links} event={event} />) :
          partners.map(partner => <PartnerCard key={partner.id} item={partner} />)}
      </div> : <Empty title={category ? '没有符合筛选条件的记录' : '资料库暂未收录相关记录'}
        hint="可以换用简称、食品名或抽样编号再查。未收录不代表没有风险。"
        actions={<>
          <button className="secondary" onClick={reset}>查看全部</button>
          <button className="primary" onClick={() => setOverlay({ type: 'add', value: query.trim() })}>
            <Plus size={17} />手动拉黑
          </button>
        </>} />}
    </section>
  </>
}
