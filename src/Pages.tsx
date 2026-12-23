import { useWindow } from './useWindow.tsx'
import { useLayoutEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  Ban, BookOpen, Download, ChevronRight, ListFilter, Pencil, Plus, RotateCcw, Upload,
} from 'lucide-react'
import { FindingTitle, GradeFilter, HealthSearch, ImpactButton } from './health/Health.tsx'
import { asGrade, type Grade } from './health/profiles.ts'
import { sampleKey } from './health/assays.ts'
import { byName, placeName } from './regions.ts'
import { byPlace, entities, findReports, incidentStatus, index, isRetired, matches, reports, reviewFilters, searchTerms, statuses, subjectFocus, subjectType, type ReviewFilter } from './catalog.ts'
import { catalogDate } from './data/index.ts'
import { isCaseEvent, isSampleLink } from './data/schema.ts'
import { additions, downloadBackup, maxBytes, readBackup } from './personal.ts'
import { useApp } from './state.ts'
import { DateText, Empty, FoodArt, OutletArt, ReviewTag, SearchBox, SelectControl, Status } from './ui.tsx'

export function Archive() {
  const { open, setOverlay, focus } = useApp()
  const [query, setQuery] = useState<string>(()=>history.state?.archive?.query ?? '')
  const [grade,setGrade]=useState<Grade|''>(()=>asGrade(history.state?.archive?.grade))
  const [status, setStatus] = useState<string>(()=>history.state?.archive?.status ?? '')
  const [review, setReview] = useState<ReviewFilter>(()=>history.state?.archive?.review ?? '')
  const [year, setYear] = useState<string>(()=>history.state?.archive?.year ?? '')
  const [order, setOrder] = useState<string>(()=>history.state?.archive?.order ?? 'latest')
  useLayoutEffect(()=>{
    if (!focus) history.replaceState({...history.state,archive:{query,status,review,year,order,grade}},'')
  },[focus,query,status,review,year,order,grade])
  const years = [{ value: '', label: '全部年份' }, ...[...new Set(reports.map(r => r.event.date.slice(0, 4)))].map(value => ({ value, label: value + ' 年' }))]
  const results = findReports(query, status, year, '', grade, review)
  const {limit,more}=useWindow(JSON.stringify([query,status,review,year,order,grade]),results.length)
  if (order === 'earliest') results.reverse()
  const options = [{ value: '', label: '事件状态' }, { value: '抽检不合格', label: '抽检不合格' }, ...statuses.map(s => ({ value: s, label: s === '已处罚' ? '含处罚信息' : s }))]
  const filtered=!!(query || status || review || year || grade || order!=='latest')
  function reset() { setQuery(''); setStatus(''); setReview(''); setYear(''); setGrade(''); setOrder('latest') }
  return <HealthSearch value={query}><section className="archive-page">
    <header className="page-banner">
      <div className="container sub-page-inner">
        <div className="page-title">
          <div>
            <div className="archive-heading">
              <h1>事件档案<span className="period" /></h1>
              <small role="status">{results.length.toLocaleString('zh-CN')} 条</small>
              {filtered && <button className="subtle clear-archive" onClick={reset}><RotateCcw size={14}/>重置</button>}
            </div>
            <p>按披露日汇集重大食安督办、查处案件与官方不合格抽检通报。</p>
          </div>
          <button className="subtle" onClick={() => setOverlay({ type: 'about' })}><BookOpen size={16} />收录说明</button>
        </div>
        <div className="archive-tools">
          <SearchBox query={query} update={setQuery} placeholder="搜索企业、商户、商品、案情或检验项目" />
          <GradeFilter value={grade} onChange={setGrade}/>
          <SelectControl label="核对状态" value={review} onChange={setReview} options={reviewFilters} />
          <SelectControl label="披露年份" value={year} onChange={setYear} options={years} />
          <SelectControl label="处理状态" icon={ListFilter} value={status} onChange={setStatus} options={options} />
          <SelectControl label="事件排序" value={order} onChange={setOrder}
            options={[{ value: 'latest', label: '最新披露' }, { value: 'earliest', label: '最早披露' }]} />
        </div>
      </div>
    </header>
    <div className="container sub-page archive">
      <div className="timeline">
        {results.slice(0,limit).map(({ event, supplier,matched,total }, i) => {
          const first = matched[0]
          const tested = isSampleLink(first)
          const caseItem = isCaseEvent(event)
          const yr = event.date.slice(0, 4)
          const openTarget = () => supplier.retailOnly && first
            ? open({ side: 'partner', id: first.target.id, sample: tested ? sampleKey(first) : undefined })
            : open({ side: 'supplier', id: supplier.id, date: event.date, sample: tested ? sampleKey(first) : undefined })
          return <div className="timeline-item" key={supplier.id + event.date}>
            {(i === 0 || yr !== results[i - 1].event.date.slice(0, 4)) && <h2>{yr} 年</h2>}
            <article className={'timeline-card' + (caseItem ? ' is-case' : '')}>
              <div className="timeline-top">
                <DateText value={event.date} />
                {caseItem && <Status>{incidentStatus(supplier, event)}</Status>}
                {first && <ReviewTag status={first.reviewStatus} />}
              </div>
              <div className="archive-issue">
                <h3><button className="card-title" onClick={openTarget}>
                  {tested && first ? <FindingTitle link={first}/> : <span>{event.title}</span>}
                  {total>1 && <small>{total===matched.length ? '共 '+total+' 条' : '匹配 '+matched.length+' / '+total+' 条'}</small>}
                </button></h3>
                {tested && first ? <ImpactButton link={first} variant="inline"/>
                  : <p className="archive-case-summary">{event.summary.slice(0, 72)}{event.summary.length > 72 ? '…' : ''}</p>}
              </div>
              <div className="timeline-supplier">
                <FoodArt art={first?.art ?? supplier.art}/>
                <span>{supplier.retailOnly && first ? first.target.name : supplier.name}
                  <small>{supplier.retailOnly ? '受检单位直抽（未列上游）' : first ? (tested ? '受检方 · ' : '关联方 · ') + first.target.name : '涉案主体 · 待查下游'}</small>
                </span>
              </div>
              <ChevronRight className="archive-arrow" size={16}/>
            </article>
          </div>
        })}
      </div>
      {more}
      {!results.length && <Empty title="没有匹配的事件" hint="试试换个关键词或清除筛选条件。"
        actions={<button className="secondary" onClick={reset}><RotateCcw size={15} />重置条件</button>} />}
    </div>
  </section></HealthSearch>
}

export function Blacklist() {
  const { entries, setOverlay, remove, open, notify, go } = useApp()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('')
  const [sort, setSort] = useState('latest')
  const inputFile = useRef<HTMLInputElement>(null)
  const filtered = entries.filter(e => {
    const item = entities.get(e.id)
    const type = index.has(e.id) ? 'supplier' : item ? 'partner' : isRetired(e.id) ? 'retired' : 'manual'
    return (!kind || type === kind) && matches(query, ...searchTerms(item ?? e), e.note)
  })
  filtered.sort((a, b) => {
    if (sort === 'name') return byName(a.name, b.name)
    if (sort === 'area') return byPlace(entities.get(a.id) ?? a, entities.get(b.id) ?? b)
    return (sort === 'latest' ? 1 : -1) * b.createdAt.localeCompare(a.createdAt)
  })
  async function importFromFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0]
    e.currentTarget.value = ''
    if (!file) return
    if (file.size > maxBytes) return notify('文件过大，请选择 2 MB 以内的黑食堂备份')
    try {
      const batch = additions(entries, readBackup(await file.text()))
      if (!batch.length) return notify('没有可新增的条目，现有清单保持不变')
      setOverlay({ type: 'import', items: batch })
    } catch {
      notify('无法读取备份，请检查文件格式与内容')
    }
  }
  function exportFile() {
    try {
      downloadBackup(entries)
      notify('已生成 JSON 备份，请保管好含私人备注的文件')
    } catch {
      notify('未能导出，请检查浏览器下载权限')
    }
  }
  const options = [
    { value: '', label: '全部类型' }, { value: 'supplier', label: '供应商' },
    { value: 'partner', label: '品牌与商户' }, { value: 'manual', label: '手动添加' },
  ]
  if (entries.some(e => isRetired(e.id))) options.push({ value: 'retired', label: '旧版个人标记' })
  const reset = () => { setKind(''); setQuery('') }
  const add = () => { setOverlay({ type: 'add', value: query.trim() }); reset() }

  return <section className="blacklist-page">
    <header className="page-banner">
      <div className="container sub-page-inner">
        <div className="page-title">
          <div><h1>我的黑名单<span className="counter">{entries.length}</span></h1>
            <p>仅保存在当前浏览器。清除网站数据前，请导出备份。</p>
          </div>
          <div className="list-actions">
            <input type="file" accept=".json,application/json" hidden ref={inputFile} onChange={importFromFile} />
            <button className="secondary" onClick={() => inputFile.current?.click()}><Upload size={16} />导入</button>
            <button className="secondary" onClick={exportFile} disabled={!entries.length}><Download size={16} />导出</button>
            <button className="primary" onClick={add}><Plus size={17} />手动添加</button>
          </div>
        </div>
      </div>
    </header>
    <div className="container sub-page blacklist">
      {entries.length > 0 ? <>
        <div className="archive-tools">
          <SearchBox query={query} update={setQuery} placeholder="搜索黑名单或私人备注" />
          <SelectControl label="黑名单类型" icon={ListFilter} value={kind} onChange={setKind} options={options} />
          <SelectControl label="黑名单排序" value={sort} onChange={setSort} options={[
            { value: 'latest', label: '最近加入' }, { value: 'earliest', label: '最早加入' },
            { value: 'area', label: '地区拼音' }, { value: 'name', label: '名称拼音' },
          ]} />
          <small role="status">共 {filtered.length} 项</small>
        </div>
        <ul className="personal-list">
          {filtered.map(entry => {
            const supplier = index.get(entry.id)
            const item = entities.get(entry.id)
            const modify = () => setOverlay({ type: 'edit', entry })
            return <li key={entry.id}>
              {supplier ? <FoodArt art={supplier.art} /> : item ? <OutletArt /> : <span className="manual-art"><Ban size={20} /></span>}
              <div className="personal-name">
                <button onClick={() => item ? open(subjectFocus(entry.id)) : modify()}>{entry.name}</button>
                <p>{subjectType(entry.id)}{item?.place && ' · ' + placeName(item.place, true)} · {new Date(entry.createdAt).toLocaleDateString('zh-CN')} 加入</p>
                {entry.note && <p className="user-note">{entry.note}</p>}
              </div>
              <div className="row-actions">
                <button className="subtle" aria-label={'编辑' + entry.name + (item ? '的备注' : '')} onClick={modify}>
                  <Pencil size={15} /><span>{item ? '备注' : '编辑'}</span>
                </button>
                <button className="secondary small" aria-label={'移出' + entry.name} onClick={() => remove(entry)}>移出</button>
              </div>
            </li>
          })}
        </ul>
        {!filtered.length && <Empty title="黑名单里没有匹配的条目" hint="试试其他名字，或手动添加一条记录。"
          actions={<button className="secondary" onClick={reset}>清除筛选</button>} />}
      </> : <Empty icon={Ban} title="还没有拉黑任何商户" hint="查询供应商或品牌后，点「拉黑」即可保存。也可以手动记下一家店。"
        actions={<button className="secondary" onClick={() => go('home')}>去查询</button>} />}
      <p className="personal-footnote">个人标记仅保留在你的清单中，不代表有抽检不合格记录。公开资料更新至 {catalogDate}。</p>
    </div>
  </section>
}
