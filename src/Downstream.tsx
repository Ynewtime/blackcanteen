import { useId, useMemo, useState } from 'react'
import {
  ArrowDownWideNarrow, ArrowRight, ArrowUp, BookOpenCheck, ChevronDown, CircleHelp,
  Download, ExternalLink, Factory, FileSearch, Link2, MapPin, RotateCcw, Store, X,
} from 'lucide-react'
import { dotDate, index, matches, namesOf } from './catalog.ts'
import { reviewedOn, suppliers } from './data/index.ts'
import { supplies } from './data/downstream/index.ts'
import type { Review, Supply, SupplyStatus } from './data/downstream/schema.ts'
import {
  activeCount, byUpstream, countBuyers, coverages, covered, defaultDirectory, directoryHash, directoryReviews,
  directoryRows, directoryCsv, kinds, locations, orderings, parseDirectory, reviewsCsv, reviewIndex,
  statusAt, statuses, timeKinds, whenLabel, type DirectoryFilter, type Relation,
} from './downstream.ts'
import { byName } from './regions.ts'
import { csvText, downloadCsv } from './merchantCsv.ts'
import { useApp } from './state.ts'
import { Empty, FoodArt, Modal, SearchBox, SelectControl } from './ui.tsx'

const supplierOptions = [{ label: '全部供应商', value: '' }, ...suppliers.map(s => ({
  label: s.name, value: s.id,
})).sort((a,b) => byName(a.label,b.label))]
const regionOptions = [{ label: '下游地区', value: '' }, ...locations.map(s => ({ label: s, value: s })),
  { label: '地区未列明', value: 'unknown' }]
const kindOptions = [{ label: '全部业态', value: '' }, ...Object.entries(kinds).map(([value, label]) => ({ value, label }))]
const timingOptions = [{ label: '时间依据', value: '' }, ...Object.entries(timeKinds).map(([value, label]) => ({ value, label }))]
const sortOptions = Object.entries(orderings).map(([value, label]) => ({ value, label }))
const statusKeys: (SupplyStatus | '')[] = ['', 'current', 'history', 'ended']
const scopeNote = '未确认不等于停供。供货记录不能证明收到问题批次。'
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

function sourceLabel(ref: Supply['refs'][number]) {
  if (ref.publisher === '山东龙盛食品股份有限公司') {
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
      const ref = documents.get(review.id + '/' + href)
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

function ReviewCard({ review, clear }: { review: Review; clear?: () => void }) {
  const { open, go } = useApp()
  const supplier = index.get(review.id)!
  const rows = byUpstream.get(review.id)!
  return <article className={'flow-check' + (clear ? ' focused' : '')}>
    <div className="check-company">
      <FoodArt art={supplier.art} />
      <div><h3>{supplier.name}</h3><small>{supplier.fullName}</small></div>
    </div>
    <div className="check-body"><p>{review.summary}</p><ReviewLinks review={review} /></div>
    <div className="check-actions">
      <button className="subtle" onClick={() => open({ side: 'supplier', id: supplier.id })}>抽检档案</button>
      {clear ? <button className="subtle" onClick={clear}>全部供应商<X size={14} /></button>
        : rows.length ? <button className="trace-link" onClick={() => go('downstream', { supplier: supplier.id })}>
          {rows.length} 条供货关系<ArrowRight size={15} /></button>
          : <span>未确认下游</span>}
    </div>
  </article>
}

function Observation({ item }: { item: Supply }) {
  return <div className="flow-proof">
    <p><b>{whenLabel(item)} · {item.basis}</b>{item.context && <span>{item.context}</span>}</p>
    <p>{item.product}</p>
    <p>{item.note}</p>
    <ul>{item.refs.map(ref => <li key={ref.url + ref.locator}>
      <a href={ref.url} target="_blank" rel="noopener noreferrer">
        {ref.publisher}《{ref.title}》<ExternalLink size={13} />
      </a>
      <span>{ref.date && dotDate(ref.date) + ' · '}{ref.locator}</span>
    </li>)}</ul>
  </div>
}

function RelationRow({ row }: { row: Relation }) {
  const { go, open } = useApp()
  const [expanded, toggle] = useState(false)
  const contentId = useId()
  const { supplier, latest: s, records } = row
  const status = statusAt(s, reviewedOn)
  const ref = s.refs[0]
  const location = s.place || '地区未列明'
  const label = s.timing === 'unknown' ? timeKinds.unknown : whenLabel(s)
  return <li className={'flow-row' + (expanded ? ' expanded' : '')}>
    <div className="flow-columns">
      <div className="flow-customer">
        <button aria-expanded={expanded} aria-controls={contentId} onClick={() => toggle(!expanded)}
          aria-label={s.name + '与' + supplier.name + '的供货依据'}>
          {s.name}
        </button>
        <small>{kinds[s.kind]} · {location}</small>
      </div>
      <div className="flow-producer">
        <FoodArt art={supplier.art} />
        <div><strong>{supplier.name}</strong><small>{s.product}</small></div>
      </div>
      <div className="flow-time">
        <strong>{label}</strong>
        <small>{s.basis}{records.length > 1 && ' · 共 ' + records.length + ' 条'}</small>
      </div>
      <div className="flow-state">
        <span className={'supply-badge ' + status}>{statuses[status]}</span>
        {s.via && <small>经中间商</small>}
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
        <div className="flow-route">
          <span>{supplier.fullName}</span><ArrowRight size={16} />
          {s.via && <><span>经 {s.via}</span><ArrowRight size={16} /></>}
          <span>{s.full}</span>
        </div>
        {records.map((item,i) => <Observation item={item} key={i} />)}
        <div className="flow-jump">
          <button className="subtle" onClick={() => open({ side: 'supplier', id: supplier.id })}>查看上游抽检档案</button>
          <button className="trace-link" onClick={() => go('downstream', { supplier: supplier.id })}>
            该供应商全部下游<ArrowRight size={15} />
          </button>
        </div>
      </>}
    </div>
  </li>
}

function RelationList({ rows }: { rows: Relation[] }) {
  const [limit, setLimit] = useState(18)
  return <>
    <div className="flow-table">
      <div className="flow-columns flow-head" aria-hidden="true">
        <span>下游企业 / 门店</span><span>供应商与商品</span><span>最近可确认时间</span><span>供货状态</span><span>来源与披露日</span>
      </div>
      <ul>{rows.slice(0, limit).map(row => <RelationRow key={row.key} row={row} />)}</ul>
    </div>
    <div className="flow-more">
      {limit < rows.length && <button className="secondary" onClick={() => setLimit(l => l + 24)}>
        查看更多（剩余 {rows.length - limit} 条）<ChevronDown size={15} /></button>}
      {rows.length > 5 && <button className="subtle" onClick={() => window.scrollTo({ top: 0 })}><ArrowUp size={15} />返回顶部</button>}
    </div>
  </>
}

function DirectoryContent({ f }: { f: DirectoryFilter }) {
  const { go, filterDirectory, notify } = useApp()
  const [manualCopy, setManualCopy] = useState('')
  const [rules, setRules] = useState(false)
  const isReview = f.view === 'reviews'
  const { all, filtered } = useMemo(() => directoryRows(f), [f])
  const matchingSuppliers = !isReview && !f.supplier && !all.length && f.q.trim()
    ? suppliers.filter(s => matches(f.q, ...namesOf(s))) : []
  const selected = reviewIndex.get(f.supplier || (matchingSuppliers.length === 1 ? matchingSuppliers[0].id : ''))
  const matchingChecks = useMemo(() => directoryReviews(f.q), [f.q])
  const checks = f.coverage ? directoryReviews(f.q, f.coverage) : matchingChecks
  const named = matchingChecks.filter(c => byUpstream.get(c.id)?.length).length
  const hasFilters = !!(f.q || f.coverage || f.timing || f.kind || f.region || f.status || f.supplier || f.sort !== defaultDirectory.sort)
  const noActive = !activeCount && f.status === 'current'
  const size = isReview ? checks.length : filtered.length
  function change(patch: Partial<DirectoryFilter>) { filterDirectory({ ...f, ...patch }) }
  function copyLink() {
    const link = location.origin + location.pathname + directoryHash(f)
    if (!navigator.clipboard) return setManualCopy(link)
    navigator.clipboard.writeText(link).then(() => notify('已复制下游名单链接，不含个人标记和备注'), () => setManualCopy(link))
  }
  function exportRows() {
    const data = isReview ? reviewsCsv(checks) : directoryCsv(filtered)
    const file = isReview ? '供应商核查' : '下游企业名单'
    downloadCsv(csvText(data), '黑食堂-' + file + '-' + reviewedOn + '.csv')
    notify('已导出 ' + size + ' 条' + (isReview ? '核查记录' : '供货关系') + '，含原文链接')
  }

  return <section className="container flow-page">
    <div className="flow-title">
      <div>
        <h1>{isReview ? '供应商核查' : '下游企业名单'}<span className="period" /></h1>
        <span className="flow-date">核查至 {dotDate(reviewedOn)}</span>
      </div>
      <button className="secondary" onClick={() => go('downstream', { view: isReview ? 'list' : 'reviews' })}>
        {isReview ? <><Store size={17} />下游名单</> : <><BookOpenCheck size={17} />逐家核查 · {suppliers.length}</>}
      </button>
    </div>
    <div className="flow-intro">
      <p>{isReview ? '核查了 ' + suppliers.length + ' 家供应商，其中 ' + covered + ' 家有具名供货记录。未确认下游的也保留来源和原因。' :
        (activeCount ? '有 ' + activeCount + ' 条关系能确认在供。' : '目前没有可确认的持续供货记录。') + scopeNote}</p>
      <button className="subtle" onClick={() => setRules(true)}><CircleHelp size={15} />判定标准</button>
    </div>
    <div className={'flow-tools' + (isReview ? ' audit' : '')}>
      <SearchBox query={f.q} update={q => change({ q })}
        placeholder={isReview ? '搜索供应商或核查说明' : '搜索供应商、品牌、门店或商品'} />
      {!isReview && <>
        <SelectControl label="选择供应商" icon={Factory} value={f.supplier} options={supplierOptions}
          onChange={supplier => change({ supplier })} />
        <SelectControl label="下游业态" icon={Store} value={f.kind} options={kindOptions}
          onChange={kind => change({ kind: kind as DirectoryFilter['kind'] })} />
        <SelectControl label="下游地区" icon={MapPin} value={f.region} options={regionOptions}
          onChange={region => change({ region })} />
        <SelectControl label="下游排序" icon={ArrowDownWideNarrow} value={f.sort} options={sortOptions}
          onChange={sort => change({ sort: sort as DirectoryFilter['sort'] })} />
      </>}
    </div>
    {!isReview && selected && <ReviewCard review={selected}
      clear={() => change(f.supplier ? { supplier: '' } : { q: '' })} />}
    {isReview ? <div className="flow-tabs" role="group" aria-label="核查结果">
      {coverageKeys.map(coverage => <button key={coverage} aria-pressed={f.coverage === coverage} onClick={() => change({ coverage })}>
        {coverage ? coverages[coverage] : '全部'}
        <span>{coverage === 'known' ? named : coverage === 'missing' ? matchingChecks.length - named : matchingChecks.length}</span>
      </button>)}
    </div> : <div className="flow-tabs" role="group" aria-label="供货状态">
      {statusKeys.map(status => <button key={status} aria-pressed={f.status === status} onClick={() => change({ status })}>
        {status ? statuses[status] : '全部'}<span>{status ? all.filter(r => statusAt(r.latest, reviewedOn) === status).length : all.length}</span>
      </button>)}
    </div>}
    <div className="flow-actions">
      <div role="status">{isReview ? size + ' 家供应商' : size + ' 条供货关系 · ' + countBuyers(filtered) + ' 个下游名称'}
        {hasFilters && <button className="subtle" onClick={() => filterDirectory({ view: f.view })}><RotateCcw size={13} />重置</button>}
      </div>
      <div>
        {!isReview && <SelectControl label="时间依据" value={f.timing} options={timingOptions}
          onChange={timing => change({ timing: timing as DirectoryFilter['timing'] })} />}
        {location.protocol !== 'file:' && <button className="subtle" onClick={copyLink}><Link2 size={15} />复制链接</button>}
        <button className="subtle" onClick={exportRows} disabled={!size}><Download size={15} />导出 CSV</button>
      </div>
    </div>
    {!size ? <Empty icon={FileSearch}
      title={noActive ? '尚无可确认的当前供货' : selected && !byUpstream.get(selected.id)!.length
        ? '这家供应商的下游尚未确认' : '没有符合条件的记录'}
      hint={noActive ? '历史交易、品牌合作或单次中标都不能证明仍在供货。未能确认，也不代表已经停供。'
        : selected && !byUpstream.get(selected.id)!.length ? '上方保留了本次查到的公开资料和未列入名单的原因。'
        : '可以改用企业全称、品牌名或商品名搜索，或清除筛选条件。'}
      actions={noActive && all.length ?
        <button className="secondary" onClick={() => change({ status: '' })}>查看已有供货记录</button>
        : <button className="secondary" onClick={() => filterDirectory({ view: f.view })}>查看全部</button>}
    /> : isReview ? <div className="flow-reviews">{checks.map(c => <ReviewCard key={c.id} review={c} />)}</div>
      : <RelationList key={directoryHash(f)} rows={filtered} />}
    {manualCopy && <Modal title="复制名单链接" close={() => setManualCopy('')}>
      <p className="helper">选中并复制链接。链接包含查询条件，不含个人标记。</p>
      <textarea className="copy-field" readOnly aria-label="名单链接" value={manualCopy} onFocus={e => e.currentTarget.select()} />
    </Modal>}
    {rules && <Modal title="怎样确认供货关系？" close={() => setRules(false)}>
      <div className="about-text">
        <h3>当前供货</h3><p>截至 {dotDate(reviewedOn)}，有覆盖该日的实际履约记录或供需方对持续供货的明确确认。仅有合同、入围或最近一次采购都不够。</p>
        <h3>历史供货与曾停采</h3><p>历史供货有购销、经销、委托生产或具名供货披露，是否延续待核。曾停采有明确的停采记录，未必永久停止，仅限所列主体。</p>
        <h3>时间和来源</h3><p>优先显示实际购销时间。报告期只说明期内有销售，在供披露只说明当时的情况。批次、抽样、采访和通报日期不会填作送货日。点击下游名称可查看完整路径和出处。</p>
        <h3>统计范围</h3><p>同一供应商与下游按披露全称合并，分店分开。下游名称按公司、门店或品牌原名去重，不等同于独立法人数量。品牌记录不推及所有门店。地区按披露的下游所在地筛选。默认优先显示餐饮、商超和小店，同组按最近确认时间排序，区间取末期，日期不明排在最后。</p>
        <p>下游资料单独整理，不纳入不合格样品和批量拉黑。公开资料不能覆盖全部订单，未收录不代表没有往来。</p>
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
  return <DirectoryContent f={data} />
}
