import { useId, useMemo, useState, type FormEvent } from 'react'
import { AlertCircle, Ban, Check, ChevronDown, Database, Download, ShieldCheck } from 'lucide-react'
import { byMerchant, dotDate, entities, matches, namesOf, newestRecord, normalized, outlets, reports, recordCount, subjectType, type Outlet } from './catalog.ts'
import { placeName } from './regions.ts'
import { reviewedOn, suppliers } from './data/index.ts'
import type { Link, Subject, Supplier } from './data/schema.ts'
import { newEntry, type Entry } from './personal.ts'
import { useApp, type Overlay } from './state.ts'
import { atlasItems } from './atlas.ts'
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
    for (const r of rows) if (r.link) {
      const tests=assaysFor(r.link)
      count+=tests.length
      if (tests.some(t=>t[1])) measured++
    }
    return {count,measured}
  },[rows])
  const download=()=>downloadCsv(csvText(projectRows(rows)), '黑食堂-逐项检验结果与健康影响-'+reviewedOn+'.csv')
  return <Modal className="data-notes" title="数据说明" close={close} footer={<>
    {import.meta.env.PROD && location.protocol !== 'file:' &&
      <a className="secondary offline-button" href={import.meta.env.BASE_URL + 'blackcanteen.html'} download="黑食堂.html"><Download size={16} />下载离线版</a>}
    <button className="secondary" onClick={close}>知道了</button>
  </>}>
    <div className="about-intro">
      <Database size={20} />
      <div>
        <b>数据整理于 {dotDate(reviewedOn)}</b>
        <p className="coverage">
          <span>{recordCount.toLocaleString('zh-CN')} 份不合格样品</span><span>{reports.length.toLocaleString('zh-CN')} 条事件</span>
          <span>{suppliers.length.toLocaleString('zh-CN')} 家上游主体</span><span>{outlets.size.toLocaleString('zh-CN')} 家受检商户</span>
        </p>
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
        <summary>收录了哪些信息？<ChevronDown size={16}/></summary>
        <p>只展示公开抽检中明确判为不合格的样品。可查通报、抽检表或核查处置原文。未收录不代表安全。</p>
        <p>本轮补录选取 2023 年 12 月 18 日至 2026 年 12 月 18 日市场监管总局和地方市场监管部门公开的资料，另保留此前核实的历史记录。</p>
        <p>表格经程序提取、去重和抽查，核查处置记录逐项对照原文。受检单位分布在内地 31 个省级行政区。没有覆盖全部公告，记录数不能用于地区风险排名。</p>
        <p>新公告先进入复核清单。只有能核对具体样品和上下游身份的记录才会发布。
          <a href="https://github.com/Ynewtime/blackcanteen/blob/main/docs/reviews/2026-12-18.md" target="_blank" rel="noopener noreferrer">查看 12 月 18 日的复核结果</a>
        </p>
      </details>
      <details className="topic">
        <summary>为什么有些商户查不到？<ChevronDown size={16}/></summary>
        <p>溯源查询只列有不合格样品的被抽样商户。共用生产商、历史采购或媒体报道都不能单独作为收录依据。连锁品牌按受检门店分别统计。</p>
        <p>检验结论仅适用于所列样品，不能推及其他批次或整个品牌。生产商、进口商、供货方、经手方和被抽样单位的责任以监管部门认定为准。</p>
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
  const info = latest ? latest.period + ' · ' + latest.item + (records.length > 1 ? ' 等 ' + records.length + ' 条' : '') : '上游供应商'
  return { item, location, info, evidence: latest ? '抽检不合格' : '' }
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
  const [checked, setChecked] = useState(new Set(candidates.map(c => c.item.id)))
  const picked = candidates.filter(c => checked.has(c.item.id))
  function mark(id: string) {
    const next = new Set(checked)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setChecked(next)
  }
  return <Modal title="批量拉黑" close={close} footer={<>
    <button className="secondary" onClick={close}>取消</button>
    <button className="primary" disabled={!picked.length} onClick={() => {
      if (add(picked.map(c => newEntry(c.item)))) close()
    }}><Ban size={16} />确认拉黑 {picked.length} 项</button>
  </>}>
    <p className="batch-warning"><AlertCircle size={18} />{supplier ?
      '包含该供应商及历年有对应不合格样品的被抽样商户。请核对后勾选。' :
      '仅选择本次筛选出的被抽样商户，不含上游。结论只对应所列样品。'}</p>
    <div className="batch-head"><b>{supplier ? supplier.name + '及关联商户' : '筛选结果 · ' + choices.length + ' 家'}</b>
      {candidates.length > 0 && <button className="subtle" onClick={() =>
        setChecked(new Set(candidates.length === picked.length ? [] : candidates.map(c => c.item.id)))}>
        {candidates.length === picked.length ? '取消全选' : '全选'}
      </button>}
    </div>
    <div className="batch-list">
      {choices.map(({ item, info, evidence, location }) => {
        const existing = selected.has(item.id)
        return <label key={item.id} className={existing ? 'disabled' : ''}>
          <input type="checkbox" checked={existing || checked.has(item.id)} disabled={existing} onChange={() => mark(item.id)} />
          <span><b>{item.name}</b>{location && <small>{location}</small>}<small>{info}</small></span>
          {existing ? <Status>已拉黑</Status> : evidence && <Status>{evidence}</Status>}
        </label>
      })}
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
