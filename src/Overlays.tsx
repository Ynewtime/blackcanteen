import { useId, useState, type FormEvent } from 'react'
import { AlertCircle, Ban, Check, Database, Download, ShieldCheck } from 'lucide-react'
import { byMerchant, dotDate, entities, matches, namesOf, newestRecord, normalized, outlets, reports, recordCount, subjectType, type Outlet } from './catalog.ts'
import { placeName } from './regions.ts'
import { reviewedOn, suppliers } from './data/index.ts'
import type { Link, Subject, Supplier } from './data/schema.ts'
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
      <div><b>数据整理于 {dotDate(reviewedOn)}</b>
        <p>{suppliers.length} 家上游主体 · {outlets.size} 家被抽样商户 · {reports.length} 条事件 · {recordCount} 份不合格样品</p></div>
    </div>
    <div className="about-text">
      <h3>收录了哪些信息？</h3>
      <p>溯源查询和事件档案只展示公开抽检资料中明确判为不合格的食品样品。每条记录均可查阅通报、抽检表或核查处置原文。资料按条件选录，未收录不代表安全。</p>
      <p>本轮补录按公告发布日期选取 2023 年 12 月 18 日至 2026 年 12 月 18 日的公开资料，涵盖市场监管总局和地方市监部门的抽检表、核查处置公告与处罚公示。此前核实的历史记录继续保留。</p>
      <p>表格经程序提取、去重和抽查，核查处置记录逐项对照原文。受检单位分布在内地 31 个省级行政区，部分省份仅有少量记录。没有覆盖全部公告，记录数不能用于地区风险排名。</p>
      <h3>为什么有些商户查不到？</h3>
      <p>溯源查询只收录有对应不合格样品的被抽样商户。同一商户有多次抽检时，只展示其中不合格的记录。共用生产商、历史采购或媒体报道都不能单独作为收录依据。</p>
      <p>检验结论仅适用于所列样品。抽检表中的标称生产商、进口商、供货方和被抽样单位各有不同角色，责任以监管部门的认定为准。中间商仅按通报或追溯材料标明的角色展示。</p>
      <h3>下游名单能证明什么？</h3>
      <p>下游名单默认只显示能对应不合格样品的关系。受检单位指抽样所在的企业或门店。经手方参与过这批食品的流转，仅凭经手记录不能认定责任。</p>
      <p>在「筛选」里选「未证实关联」，可以查看只有往来证据的上下游。选择「全部往来」还可查看同一家下游的其他交易。财报中的公司交易不能证明某家门店收到问题批次。下游名单不参与批量拉黑。</p>
      <p>当前供货须有能覆盖核查日的履约证据或明确在供确认。近期供货指核查日往前六个月内有明确记录，历史供货记录早于该时段。日期未披露或横跨分界日时归为时间待核。停采或闭店指资料记载的当时情况。单次购进、签约入围、销售额或品牌合作介绍都不能证明今天仍在供货。</p>
      <h3>如何看溯源地图？</h3>
      <p>点选省、市、区县下钻，或选择「框选」后拖动，按地区中心点筛选。图标标注选中记录的各方，按行政区聚合。商标只关联该样品。上下游位于同一地区时，记录不重复计数。虚线表示抽检列名或公司层面交易，不能证明直接供货。</p>
      <h3>地区和日期怎么读？</h3>
      <p>首页的地区可按商户或供应商所在地筛选。下游名单按下游企业或门店所在地筛选，选省份后可继续选城市和区县。直辖市直接选区县。只披露到省的记录不计入具体城市。连锁品牌按被抽样门店分开统计。食品类别优先按每份样品划分，类型按公开名称和公告信息整理。</p>
      <p>供应商按事件披露日排序，商户按购销、批次或通报所列日期排序，区间取末期。“批次”沿用抽检表的生产、加工、购进日期或批号。排序不代表风险高低，同一商户的多个样品合并计数。</p>
      <h3>怎样只看具体买过的商户？</h3>
      <p>打开「筛选」，选择「小店与摊位」和「购销记录」。如需同时查看商超和餐饮，改选「门店与摊位」。购销依据包括监管部门核查的票据、交易披露及同时列明供应商和购进日期的表格。经过中间商时，请展开供货路径。</p>
      <p>下游名单的 CSV 按供应商与下游的组合统计，每对一行。时间线逐笔列出记录，其他订单不会套用抽检结论。「复制筛选链接」会带上查询词、筛选条件和排序。两者都不包含个人标记或备注。部分 PDF 文件较大，可先查对应通告和序号。</p>
      <h3>个人黑名单如何保存？</h3>
      <p>拉黑、手动添加和备注保存在当前浏览器。旧版个人标记会保留在你的清单中，不代表该商户有抽检不合格记录。跨设备请使用导出和导入。批量拉黑仅加入你勾选的条目，今后新增的商户不会自动加入。</p>
      <h3>没有网络时怎么查？</h3>
      <p>离线版是独立的 HTML 文件，用浏览器打开即可搜索本次收录的资料。查看原文需要联网。离线版不含个人数据，与在线版的黑名单相互独立。</p>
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
    case 'about': return <About />
    case 'batch': return <Batch supplier={overlay.supplier} />
    case 'selection': return <Batch partners={overlay.partners} />
    case 'edit': return <EntryEditor entry={overlay.entry} />
    case 'add': return <EntryEditor initial={overlay.value} />
    case 'import': return <ImportConfirm items={overlay.items} />
  }
}
