import { useId, useState, type FormEvent } from 'react'
import { AlertCircle, Ban, Check, Database, Download, ShieldCheck } from 'lucide-react'
import { dotDate, entities, matches, namesOf, normalized, outlets, reports, subjectType } from './catalog.ts'
import { reviewedOn, suppliers } from './data/index.ts'
import type { Subject, Supplier } from './data/schema.ts'
import { newEntry, type Entry } from './personal.ts'
import { useApp, type Overlay } from './state.ts'
import { Modal, Status } from './ui.tsx'

function About() {
  const { setOverlay } = useApp()
  const close = () => setOverlay(undefined)
  return <Modal title="数据说明" close={close} footer={<>
    {import.meta.env.PROD && location.protocol !== 'file:' &&
      <a className="secondary offline-button" href="/blackcanteen.html" download="黑食堂.html"><Download size={16} />下载离线版</a>}
    <button className="secondary" onClick={close}>知道了</button>
  </>}>
    <div className="about-intro">
      <Database size={20} />
      <div><b>人工整理于 {dotDate(reviewedOn)}</b>
        <p>{suppliers.length} 家供应商 · {outlets.size} 家关联品牌与商户 · {reports.length} 条事件记录</p></div>
    </div>
    <div className="about-text">
      <h3>收录了哪些信息？</h3>
      <p>资料选自中国大陆公开的监管通报、抽检表、司法资料、企业声明及媒体调查。每条记录提供原文链接。目录是人工选录，未覆盖全部企业和批次，未收录不代表安全。</p>
      <h3>怎样理解“关联”？</h3>
      <p>交易记录、品牌回应和抽检表能证明的范围不同。抽检表记录标称企业及被抽样单位，未必是直接采购。商户曾使用某家原料，不代表收到了问题批次或仍在合作。</p>
      <p>目录日期为记录的披露日期，详情另列交易期、样品日期或通报月份。处理状态以所引资料为准，默认顺序不代表风险高低。以监管机构最新公告为准。</p>
      <h3>个人黑名单如何保存？</h3>
      <p>拉黑、手动添加和备注保存在当前浏览器。不会改写其他人的记录。跨设备请使用导出和导入。批量拉黑仅加入你勾选的条目，今后新增的商户不会自动加入。</p>
      <h3>没有网络时怎么查？</h3>
      <p>离线版是独立的 HTML 文件，用浏览器打开即可搜索本次收录的资料。查看原文需要联网。离线版不含个人数据，与在线版的黑名单相互独立。</p>
    </div>
  </Modal>
}

function Batch({ supplier }: { supplier: Supplier }) {
  const { selected, add, setOverlay } = useApp()
  const close = () => setOverlay(undefined)
  const choices = [
    { item: supplier as Subject, info: '上游供应商', evidence: '' },
    ...supplier.links.map(link => ({
      item: link.target, info: link.period + ' · ' + link.item, evidence: link.evidence,
    })),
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
    <p className="batch-warning"><AlertCircle size={18} />包含所有年份的关联记录，也可能有已终止合作或抽检合格的商户。请核对时间和产品，按需勾选。</p>
    <div className="batch-head"><b>{supplier.name}及关联商户</b>
      {candidates.length > 0 && <button className="subtle" onClick={() =>
        setChecked(new Set(candidates.length === picked.length ? [] : candidates.map(c => c.item.id)))}>
        {candidates.length === picked.length ? '取消全选' : '全选'}
      </button>}
    </div>
    <div className="batch-list">
      {choices.map(({ item, info, evidence }) => {
        const existing = selected.has(item.id)
        return <label key={item.id} className={existing ? 'disabled' : ''}>
          <input type="checkbox" checked={existing || checked.has(item.id)} disabled={existing} onChange={() => mark(item.id)} />
          <span><b>{item.name}</b><small>{info}</small></span>
          {existing ? <Status>已拉黑</Status> : evidence && <Status>{evidence}</Status>}
        </label>
      })}
    </div>
    {!candidates.length && <p className="helper">整条链的商户都已在黑名单中。</p>}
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
    case 'about': return <About />
    case 'batch': return <Batch supplier={overlay.supplier} />
    case 'edit': return <EntryEditor entry={overlay.entry} />
    case 'add': return <EntryEditor initial={overlay.value} />
    case 'import': return <ImportConfirm items={overlay.items} />
  }
}
