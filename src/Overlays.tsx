import { useId, useMemo, useState, type FormEvent } from 'react'
import { AlertCircle, Ban, Check, ChevronDown, Database, Download, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react'
import { autoRecordCount, byMerchant, caseEventCount, dotDate, entities, matches, namesOf, newestRecord, normalized, outlets, sampleRecordCount, subjectType, upstreamSuppliers, type Outlet } from './catalog.ts'
import { placeName } from './regions.ts'
import { autoSyncedOn, catalogDate, reviewedOn, syncMeta } from './data/index.ts'
import { isSampleLink, type Link, type Subject, type Supplier } from './data/schema.ts'
import { newEntry, type Entry } from './personal.ts'
import { useApp, type Overlay } from './state.ts'
import { atlasItems } from './atlas.ts'
import { BASE_URL, IS_PROD } from './env.ts'
import { csvText, downloadCsv } from './merchantCsv.ts'
import { projectRows } from './health/exports.ts'
import { assaysFor } from './health/assays.ts'
import { GradeKey, HealthDialog } from './health/Health.tsx'
import { Modal, Status } from './ui.tsx'

function About({grades}:{grades?:boolean}) {
  const { setOverlay } = useApp()
  const close = () => setOverlay(undefined)
  const rows = atlasItems()
  const {count, measured} = useMemo(()=>{
    let count=0, measured=0
    for (const r of rows) if (r.link && isSampleLink(r.link)) {
      const tests=assaysFor(r.link)
      count+=tests.length
      if (tests.some(t=>t[1])) measured++
    }
    return {count,measured}
  },[rows])
  const download=()=>downloadCsv(csvText(projectRows(rows)), '黑食堂-逐项检验结果与健康影响-'+catalogDate+'.csv')
  return <Modal className="data-notes" title="数据说明与同步状态" close={close} footer={<>
    {IS_PROD && location.protocol !== 'file:' &&
      <a className="secondary offline-button" href={BASE_URL + 'blackcanteen.html'} download="黑食堂.html"><Download size={16} />下载离线版</a>}
    <button className="secondary" onClick={close}>知道了</button>
  </>}>
    <div className="about-intro">
      <Database size={20} />
      <div className="about-intro-body">
        <div className="about-sync-dates">
          <b>自动同步 {dotDate(autoSyncedOn)}</b>
          <span>人工核查 {dotDate(reviewedOn)}</span>
        </div>
        <div className="about-kpi-grid">
          <div><strong>{sampleRecordCount.toLocaleString('zh-CN')}</strong><span>抽检不合格样品</span></div>
          <div><strong>{caseEventCount.toLocaleString('zh-CN')}</strong><span>督办与涉案通报</span></div>
          <div><strong>{upstreamSuppliers.length.toLocaleString('zh-CN')}</strong><span>上游与涉案主体</span></div>
          <div><strong>{outlets.size.toLocaleString('zh-CN')}</strong><span>受检及关联商户</span></div>
        </div>
        <div className="about-sync-bar">
          <RefreshCw size={14} />
          <span>
            最近全国巡检连通 <b>{syncMeta.feedsRead}/{syncMeta.feedsTotal}</b> 个监管栏目，
            当前含 <b>{autoRecordCount}</b> 条「待人工复核」记录
            {syncMeta.pendingManualCount > 0 ? `、${syncMeta.pendingManualCount} 条异常/缺项待人工排查` : ''}。
          </span>
          <a href={syncMeta.lastRunUrl} target="_blank" rel="noopener noreferrer">巡检记录 <ExternalLink size={12} /></a>
        </div>
        <button className="download-projects" onClick={download} title="导出逐项检验结果与健康影响，含通报和科普来源">
          <Download size={15}/>导出全部 {count.toLocaleString('zh-CN')} 项检验与影响 CSV
        </button>
      </div>
    </div>
    <div className="about-text">
      <details className="topic" open={grades}>
        <summary>健康影响怎么看？<ChevronDown size={16}/></summary>
        <div className="grade-guide"><GradeKey/></div>
        <p>点样品旁的等级，逐项查看检验结果、可能影响、适用条件和依据。{measured.toLocaleString('zh-CN')} 份样品已收录具体结果，其他样品保留可核实的项目或结论。</p>
      </details>
      <details className="topic" open={!grades}>
        <summary>收录了哪些风险信息？口径如何区分？<ChevronDown size={16}/></summary>
        <p>本站采用分层风险口径，严格区分三类公开记录，避免隐瞒重大食安风险，同时绝不混淆事实边界：</p>
        <p><b>1. 抽检不合格样品</b>：来自国家及地方市场监管部门公开发布的不合格抽检通告与核查处置原文，提供完整检验项目与健康影响提示。</p>
        <p><b>2. 重大督办与涉案通报</b>：来自联合调查组、国务院食安办挂牌督办、行政处罚或法院判决的重大食安案件（如濒死病猪案、双氧水漂白、土坑酸菜、过期肉判决等），直接展示权威进展与原文链接。</p>
        <p><b>3. 风险往来线索</b>：与涉案企业存在交易记录、受访确认、委托生产或曾合作关系的下游名单，明确标注证据类型，不等同于已证实收到问题批次。纯「抽检合格」记录不进入风险列表。</p>
        <p>抽检表格经程序提取、去重和抽查；公开资料没有覆盖全部公告，未收录不代表安全。</p>
      </details>
      <details className="topic">
        <summary>每日自动同步与「待人工复核」是什么？<ChevronDown size={16}/></summary>
        <p>GitHub Actions 每天北京时间 06:23 自动巡检全国 {syncMeta.feedsTotal} 个官方政府监管栏目。满足高确定性门槛（官方 .gov.cn 原文、无更正撤回、无异议/公式冲突、无个人隐私字段）的新增不合格记录会自动入库，并标记为<b>「待人工复核」</b>。</p>
        <p>含扫描件、正文表缺失、复检争议或主体歧义的记录不会自动入库，继续保留在待核队列等待人工核查。人工或 AI 复核确认后，记录会转为「已人工复核」并更新人工核查日期。</p>
      </details>
      <details className="topic">
        <summary>为什么有些商户查不到？<ChevronDown size={16}/></summary>
        <p>未收录不代表安全。公开资料覆盖不均，不能据此对地区或企业做安全排名。检验结论仅适用于所列样品，连锁品牌按受检门店分别统计；生产商、进口商、供货方、经手方和被抽样单位的责任以监管部门认定为准。</p>
      </details>
      <details className="topic">
        <summary>供过货，能证明收到问题批次吗？<ChevronDown size={16}/></summary>
        <p>下游名单默认只显示有问题批次依据的关系。受检单位是抽样所在的企业或门店。经手方参与过这批食品的流转，仅凭经手记录不能认定责任。</p>
        <p>在筛选中选「未证实关联」看只有往来证据的上下游，「全部往来」还包含同一客户的其他交易。财报不能证明某家门店收到问题批次。</p>
        <p>当前供货须有能覆盖核查日的履约证据或明确在供确认。近六个月有明确记录的归为近期供货，更早的归为历史供货。日期缺失或横跨分界日时标记为时间待核。停采或闭店指资料记载的当时情况。</p>
      </details>
      <details className="topic">
        <summary>如何查购销记录和所在地区？<ChevronDown size={16}/></summary>
        <p>在查询页的筛选中选「小店与摊位」和「购销记录」。如需同时查看商超和餐饮，可改选「门店与摊位」。购销依据包括核查票据、交易披露和同时列明供应商与购进日期的表格。经过中间商时，可展开供货路径。</p>
        <p>查询页可分别筛选商户或供应商所在地，下游名单按下游所在地筛选。选省后可选城市和区县，直辖市直接选区县。只披露到省的记录不计入具体城市。</p>
        <p>地图可点选地区下钻，或选择「框选」拖动。按行政区中心点聚合，不代表门店精确位置。同一条记录在同一地区只计一次。虚线表示抽检列名或公司层面交易。</p>
      </details>
      <details className="topic">
        <summary>日期、排序和导出怎么读？<ChevronDown size={16}/></summary>
        <p>供应商按披露日期排序，商户按购销、批次或通报日期排序，区间取末期。「批次」沿用抽检表的生产、加工、购进日期或批号。排序与风险高低无关。</p>
        <p>查询页按样品导出，下游名单按供应商与下游的组合导出，时间线逐笔列出记录。筛选链接含查询词、筛选条件和排序。公开数据导出和分享均不含个人标记或备注。</p>
      </details>
      <details className="topic">
        <summary>黑名单保存在哪里？能离线查吗？<ChevronDown size={16}/></summary>
        <p>个人标记和备注保存在当前浏览器，跨设备可导出和导入。手动添加或旧版保留的条目可能没有不合格记录。批量拉黑只加入勾选项，不会自动添加新商户。</p>
        <p>用浏览器打开下载的 HTML 文件即可离线查阅，查看外部原文需要联网。离线版不含个人数据，与在线版的黑名单相互独立。</p>
      </details>
    </div>
  </Modal>
}

function choice(item: Subject, records: Link[]) {
  const [latest] = records
  const location = placeName(item.place, true)
  const info = latest ? latest.period + ' · ' + latest.item + (records.length > 1 ? ' 等 ' + records.length + ' 条' : '') : '上游主体'
  const failed = records.some(isSampleLink)
  const evidence = !records.length ? '' : failed ? '抽检不合格' : latest.evidence
  return { item, location, info, evidence, defaultCheck: !records.length || failed }
}

function Batch(props: { supplier: Supplier } | { partners: Outlet[] }) {
  const { selected, add, setOverlay } = useApp()
  const close = () => setOverlay(undefined)
  const supplier = 'supplier' in props ? props.supplier : undefined
  const choices = 'partners' in props ? props.partners.map(p => choice(p, p.incoming)) : [
    choice(props.supplier, []),
    ...byMerchant(props.supplier.links).map(group => choice(group[0].target, group.sort(newestRecord))),
  ]
  const candidates = choices.filter(c => !selected.has(c.item.id))
  const [checked, setChecked] = useState(() => new Set(candidates.filter(c => c.defaultCheck).map(c => c.item.id)))
  const picked = candidates.filter(c => checked.has(c.item.id))
  const confirmedGroup = choices.filter(c => c.defaultCheck)
  const riskLeadGroup = choices.filter(c => !c.defaultCheck)
  const splitGroups = !!supplier && confirmedGroup.length > 0 && riskLeadGroup.length > 0
  function mark(id: string) {
    const next = new Set(checked)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setChecked(next)
  }
  const renderChoice = ({ item, info, evidence, location }: typeof choices[number]) => {
    const existing = selected.has(item.id)
    return <label key={item.id} className={existing ? 'disabled' : ''}>
      <input type="checkbox" checked={existing || checked.has(item.id)} disabled={existing} onChange={() => mark(item.id)} />
      <span><b>{item.name}</b>{location && <small>{location}</small>}<small>{info}</small></span>
      {existing ? <Status>已拉黑</Status> : evidence && <Status>{evidence}</Status>}
    </label>
  }
  return <Modal title="批量拉黑" close={close} footer={<>
    <button className="secondary" onClick={close}>取消</button>
    <button className="primary" disabled={!picked.length} onClick={() => {
      if (add(picked.map(c => newEntry(c.item)))) close()
    }}><Ban size={16} />确认拉黑 {picked.length} 项</button>
  </>}>
    <p className="batch-warning"><AlertCircle size={18} />{supplier ?
      (splitGroups
        ? '默认只勾选上游主体及有不合格样品的受检商户；其余仅有往来披露的商户默认不勾选，可按需手动选择。'
        : '包含该供应商及历年有对应不合格样品的被抽样商户。请核对后勾选。') :
      '仅选择本次筛选出的被抽样商户，不含上游。结论只对应所列样品。'}</p>
    <div className="batch-head"><b>{supplier ? supplier.name + '及关联商户' : '筛选结果 · ' + choices.length + ' 家'}</b>
      {candidates.length > 0 && <button className="subtle" onClick={() =>
        setChecked(new Set(candidates.length === picked.length ? [] : candidates.map(c => c.item.id)))}>
        {candidates.length === picked.length ? '取消全选' : '全选'}
      </button>}
    </div>
    <div className="batch-list">
      {splitGroups ? <>
        <p className="batch-group-title">涉案主体与不合格受检方<small>默认勾选</small></p>
        {confirmedGroup.map(renderChoice)}
        <p className="batch-group-title">关联往来线索<small>未证实收到问题批次，按需自选</small></p>
        {riskLeadGroup.map(renderChoice)}
      </> : choices.map(renderChoice)}
    </div>
    {!candidates.length && <p className="helper">以上条目都已在黑名单中。</p>}
  </Modal>
}

function EntryEditor({ entry, initial = '' }: { entry?: Entry; initial?: string }) {
  const { setOverlay, entries, edit, add, selected } = useApp()
  const id = useId()
  const [name, setName] = useState(entry?.name ?? initial.slice(0, 60))
  const [note, setNote] = useState(entry?.note ?? '')
  const [error, setError] = useState('')
  const [chosen, choose] = useState<Subject | undefined>(entry && entities.get(entry.id))
  const close = () => setOverlay(undefined)
  const links = !entry && !chosen && name.trim() ? [...entities.values()].filter(e => matches(name, ...namesOf(e))).slice(0, 4) : []
  function save(e: FormEvent) {
    e.preventDefault()
    if (!normalized(name)) return setError('请输入有效名称')
    const match = [...entities.values()].find(item => [item.name, item.fullName].some(n => n && normalized(n) === normalized(name)))
    if (entries.some(a => a.id !== entry?.id && normalized(a.name) === normalized(name))) return setError('这条记录已在黑名单中')
    if (entry) {
      edit({ ...entry, name: name.trim(), note: note.trim() })
    } else {
      const target = chosen ?? match ?? { id: 'manual-' + crypto.randomUUID(), name: name.trim() }
      if (selected.has(target.id)) return setError('这条记录已在黑名单中')
      if (!add([newEntry(target, note)])) return
    }
    close()
  }
  return <Modal title={entry ? '编辑黑名单条目' : '添加到黑名单'} close={close} footer={<>
    <button className="secondary" onClick={close}>取消</button>
    <button className="primary" form={id} disabled={!name.trim()}>{entry ? '保存' : '加入黑名单'}</button>
  </>}>
    <form id={id} className="entry-form" onSubmit={save}>
      <label>商户或供应商名称
        <input value={name} readOnly={!!entry && !!chosen} maxLength={60} placeholder="输入品牌、店铺或公司名称"
          onChange={e => { setError(''); choose(undefined); setName(e.target.value) }} />
      </label>
      {links.length > 0 && <div className="suggested-targets">
        <small>匹配到公开档案，选择后可查看溯源</small>
        {links.map(s => <button type="button" key={s.id} disabled={selected.has(s.id)}
          onClick={() => { setName(s.name); choose(s); setError('') }}>
          {s.name}<span>{selected.has(s.id) ? '已拉黑' : subjectType(s.id)}</span>
        </button>)}
      </div>}
      {chosen && <span className="matched-target"><Check size={15} />已关联档案 · {chosen.fullName || chosen.name}</span>}
      <label>私人备注（选填）
        <textarea rows={3} maxLength={240} placeholder="例如门店地址、产品批次或避开原因" value={note} onChange={e => setNote(e.target.value)} />
      </label>
      {error && <p role="alert" className="form-error">{error}</p>}
      <p className="helper">个人条目仅保存在当前浏览器，不会作为公开资料展示。</p>
    </form>
  </Modal>
}

function ImportConfirm({ items }: { items: Entry[] }) {
  const { add, setOverlay } = useApp()
  const close = () => setOverlay(undefined)
  return <Modal title="导入黑名单" close={close} footer={<>
    <button className="secondary" onClick={close}>取消</button>
    <button className="primary" onClick={() => { if (add(items)) close() }}>导入 {items.length} 项</button>
  </>}>
    <p className="batch-warning safe"><ShieldCheck size={18} />仅合并新条目，保留原有记录和备注。请确认下列名称。</p>
    <ul className="import-list">
      {items.map(item => <li key={item.id}>{item.name}<small>{subjectType(item.id)}</small></li>)}
    </ul>
  </Modal>
}

export function OverlayDialog({ overlay }: { overlay: Overlay }) {
  switch (overlay.type) {
    case 'health': return <HealthDialog key={overlay.sample.id+'/'+(overlay.project??'')} sample={overlay.sample} project={overlay.project} />
    case 'about': return <About grades={overlay.grades} />
    case 'batch': return <Batch supplier={overlay.supplier} />
    case 'selection': return <Batch partners={overlay.partners} />
    case 'edit': return <EntryEditor entry={overlay.entry} />
    case 'add': return <EntryEditor initial={overlay.value} />
    case 'import': return <ImportConfirm items={overlay.items} />
  }
}
