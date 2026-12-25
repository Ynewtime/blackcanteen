import { useId, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  AlertCircle,
  Ban,
  Check,
  Database,
  Download,
  ExternalLink,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react'
import { atlasItems } from './atlas.ts'
import {
  autoRecordCount,
  byMerchant,
  caseEventCount,
  dotDate,
  entities,
  index,
  isRetired,
  matches,
  namesOf,
  newestRecord,
  normalized,
  outlets,
  sampleRecordCount,
  searchTerms,
  subjectFocus,
  subjectType,
  type Outlet,
} from './catalog.ts'
import { autoSyncedOn, catalogDate, reviewedOn, syncMeta } from './data/index.ts'
import { isSampleLink, type Link, type Subject, type Supplier } from './data/schema.ts'
import { BASE_URL, IS_PROD } from './env.ts'
import { assaysFor } from './health/assays.ts'
import { projectRows } from './health/exports.ts'
import { GradeKey, HealthDialog } from './health/Health.tsx'
import { csvText, downloadCsv, downloadMerchants } from './merchantCsv.ts'
import {
  additions,
  downloadBackup,
  maxBytes,
  newEntry,
  readBackup,
  type Entry,
} from './personal.ts'
import { placeName } from './regions.ts'
import { Disclosure, ModalDialog, Segmented, Sheet } from './sdk.tsx'
import { useApp, type Overlay } from './state.ts'
import { Empty, SearchBox, Status, StatusDot } from './ui.tsx'

/* -------------------------------------------------------------------------- */
/* 1. Blacklist Slide-Over Sheet                                              */
/* -------------------------------------------------------------------------- */

type BlacklistKind = '' | 'supplier' | 'partner' | 'manual' | 'retired'

function BlacklistSheet() {
  const { entries, setOverlay, remove, editNote, openDetail, notify } = useApp()
  const close = () => setOverlay(undefined)

  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<BlacklistKind>('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftNote, setDraftNote] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const hasRetired = useMemo(() => entries.some((e) => isRetired(e.id)), [entries])

  const filtered = useMemo(() => {
    return entries
      .filter((e) => {
        const entity = entities.get(e.id)
        const type: BlacklistKind = index.has(e.id)
          ? 'supplier'
          : entity
            ? 'partner'
            : isRetired(e.id)
              ? 'retired'
              : 'manual'
        return (!kind || type === kind) && matches(query, ...searchTerms(entity ?? e), e.note)
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }, [entries, kind, query])

  async function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.currentTarget.files?.[0]
    e.currentTarget.value = ''
    if (!file) return
    if (file.size > maxBytes) {
      notify('文件过大，请选择 2 MB 以内的黑食堂备份')
      return
    }
    try {
      const batch = additions(entries, readBackup(await file.text()))
      if (!batch.length) {
        notify('没有可新增的条目，现有清单保持不变')
        return
      }
      setOverlay({ type: 'import', items: batch })
    } catch {
      notify('无法读取备份，请检查文件格式与内容')
    }
  }

  function handleExportJson() {
    try {
      downloadBackup(entries)
      notify('已生成 JSON 备份，请妥善保管含私人备注的文件')
    } catch {
      notify('未能导出，请检查浏览器下载权限')
    }
  }

  function startInlineEdit(entry: Entry) {
    setEditingId(entry.id)
    setDraftNote(entry.note)
  }

  function saveInlineNote(entry: Entry) {
    editNote(entry, draftNote)
    setEditingId(null)
  }

  const filterOptions: { value: BlacklistKind; label: string }[] = [
    { value: '', label: '全部' },
    { value: 'supplier', label: '供应商' },
    { value: 'partner', label: '商户' },
    { value: 'manual', label: '手动添加' },
  ]
  if (hasRetired) filterOptions.push({ value: 'retired', label: '旧版标记' })

  return (
    <Sheet
      open={true}
      onClose={close}
      title="我的黑名单"
      description={`共 ${entries.length} 项 · 仅保存在当前浏览器`}
      noDrag
      footer={
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => void handleImportFile(e)}
            />
            <button
              type="button"
              className="geist-btn geist-btn-sm"
              onClick={() => fileRef.current?.click()}
            >
              <Upload size={13} aria-hidden="true" />
              <span>导入 JSON</span>
            </button>
            <button
              type="button"
              className="geist-btn geist-btn-sm"
              disabled={entries.length === 0}
              onClick={handleExportJson}
            >
              <Download size={13} aria-hidden="true" />
              <span>导出 JSON</span>
            </button>
          </div>

          <button
            type="button"
            className="geist-btn geist-btn-primary geist-btn-sm"
            onClick={() => setOverlay({ type: 'add', value: query.trim() })}
          >
            <Plus size={14} aria-hidden="true" />
            <span>手动添加</span>
          </button>
        </div>
      }
    >
      <div className="blacklist-sheet">
        {entries.length > 0 ? (
          <>
            <SearchBox query={query} update={setQuery} placeholder="搜索黑名单名称、地区或备注" />

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                flexWrap: 'wrap',
              }}
            >
              <Segmented<BlacklistKind>
                label="筛选黑名单类型"
                value={kind}
                onChange={setKind}
                options={filterOptions}
              />
              <span className="tabular-nums" style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
                显示 {filtered.length} / {entries.length} 项
              </span>
            </div>

            {filtered.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {filtered.map((entry) => {
                  const entity = entities.get(entry.id)
                  const isEditing = editingId === entry.id
                  const typeLabel = subjectType(entry.id)
                  return (
                    <div className="blacklist-item" key={entry.id}>
                      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {entity ? (
                            <button
                              type="button"
                              className="provenance-name-btn"
                              onClick={() => {
                                const target = subjectFocus(entry.id)
                                close()
                                openDetail({ kind: 'entity', side: target.side, id: target.id })
                              }}
                            >
                              <span>{entry.name}</span>
                            </button>
                          ) : (
                            <strong style={{ fontSize: 13.5, color: 'var(--ink)' }}>
                              {entry.name}
                            </strong>
                          )}
                          <span className="geist-pill">{typeLabel}</span>
                        </div>

                        <div
                          className="tabular-nums"
                          style={{ fontSize: 11.5, color: 'var(--ink-muted)' }}
                        >
                          {entity?.place ? `${placeName(entity.place, true)} · ` : ''}
                          {new Date(entry.createdAt).toLocaleDateString('zh-CN')} 加入
                        </div>

                        {isEditing ? (
                          <form
                            style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}
                            onSubmit={(e) => {
                              e.preventDefault()
                              saveInlineNote(entry)
                            }}
                          >
                            <textarea
                              rows={2}
                              maxLength={240}
                              value={draftNote}
                              aria-label={`编辑 ${entry.name} 的私人备注`}
                              placeholder="添加门店地址、批次或避开原因…"
                              onChange={(e) => setDraftNote(e.currentTarget.value)}
                              style={{
                                width: '100%',
                                padding: '6px 8px',
                                border: '1px solid var(--border-hover)',
                                borderRadius: 'var(--radius-sm)',
                                fontSize: 12.5,
                              }}
                            />
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button type="submit" className="geist-btn geist-btn-primary geist-btn-sm">
                                保存备注
                              </button>
                              <button
                                type="button"
                                className="geist-btn geist-btn-sm"
                                onClick={() => setEditingId(null)}
                              >
                                取消
                              </button>
                            </div>
                          </form>
                        ) : (
                          entry.note && (
                            <p
                              style={{
                                fontSize: 12.5,
                                color: 'var(--ink-secondary)',
                                background: 'var(--bg-canvas)',
                                padding: '6px 8px',
                                borderRadius: 'var(--radius-xs)',
                                border: '1px solid var(--border)',
                                marginTop: 2,
                              }}
                            >
                              {entry.note}
                            </p>
                          )
                        )}
                      </div>

                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="geist-icon-btn"
                          aria-label={`编辑 ${entry.name}${entity ? ' 备注' : ''}`}
                          title={entity ? '编辑备注' : '编辑名称与备注'}
                          onClick={() =>
                            entity
                              ? startInlineEdit(entry)
                              : setOverlay({ type: 'edit', entry })
                          }
                        >
                          <Pencil size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="geist-icon-btn"
                          aria-label={`移出 ${entry.name}`}
                          title="移出黑名单"
                          onClick={() => remove(entry)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <Empty
                title="黑名单里没有匹配的条目"
                hint="试试换个关键词，或直接手动添加一条记录。"
                actions={
                  <button
                    type="button"
                    className="geist-btn"
                    onClick={() => {
                      setQuery('')
                      setKind('')
                    }}
                  >
                    清除筛选
                  </button>
                }
              />
            )}
          </>
        ) : (
          <Empty
            icon={Ban}
            title="还没有拉黑任何商户"
            hint="在数据表或详情抽屉中点击「拉黑」即可本地保存，也可以点击下方手动添加一家店。"
            actions={
              <button
                type="button"
                className="geist-btn geist-btn-primary"
                onClick={() => setOverlay({ type: 'add' })}
              >
                <Plus size={14} aria-hidden="true" />
                <span>手动添加第一条</span>
              </button>
            }
          />
        )}

        <p className="helper">
          个人黑名单和备注仅保留在当前浏览器，不参与任何公开导出或分享；清除浏览器数据前请先导出 JSON 备份。
        </p>
      </div>
    </Sheet>
  )
}

/* -------------------------------------------------------------------------- */
/* 2. About / Data & Methodology ModalDialog                                  */
/* -------------------------------------------------------------------------- */

function AboutDialog({ grades }: { grades?: boolean }) {
  const { setOverlay, notify } = useApp()
  const close = () => setOverlay(undefined)
  const rows = atlasItems()

  const stats = useMemo(() => {
    let assayCount = 0
    let measuredCount = 0
    const provinces = new Set<string>()
    for (const r of rows) {
      for (const p of r.points) {
        if (p.path[0]) provinces.add(p.path[0])
      }
      if (r.link && isSampleLink(r.link)) {
        const tests = assaysFor(r.link)
        assayCount += tests.length
        if (tests.some((t) => t[1])) measuredCount++
      }
    }
    return { assayCount, measuredCount, provinceCount: provinces.size }
  }, [rows])

  const downloadHealthReport = () => {
    downloadCsv(
      csvText(projectRows(rows)),
      `黑食堂-逐项检验结果与健康影响-${catalogDate}.csv`,
    )
    notify(`已导出 ${stats.assayCount.toLocaleString('zh-CN')} 项逐项检验与影响 CSV`)
  }

  const handleDownloadMerchants = () => {
    const allOutlets = [...outlets.values()]
    downloadMerchants(allOutlets)
    notify(`已导出 ${allOutlets.length.toLocaleString('zh-CN')} 家商户溯源明细 CSV`)
  }

  return (
    <ModalDialog
      open={true}
      onClose={close}
      title="数据说明与同步状态"
      description={`公开资料更新至 ${dotDate(catalogDate)}`}
      size="lg"
      before={<Database size={18} aria-hidden="true" />}
      footer={
        <>
          {IS_PROD && typeof location !== 'undefined' && location.protocol !== 'file:' && (
            <a
              className="geist-btn"
              href={BASE_URL + 'blackcanteen.html'}
              download="黑食堂.html"
            >
              <Download size={14} aria-hidden="true" />
              <span>下载离线版 黑食堂.html</span>
            </a>
          )}
          <button type="button" className="geist-btn geist-btn-primary" onClick={close}>
            知道了
          </button>
        </>
      }
    >
      {/* 4-up Geist KPI Grid */}
      <div className="about-kpi-grid">
        <div>
          <strong>{sampleRecordCount.toLocaleString('zh-CN')}</strong>
          <span>不合格样品</span>
        </div>
        <div>
          <strong>{caseEventCount.toLocaleString('zh-CN')}</strong>
          <span>涉案督办</span>
        </div>
        <div>
          <strong>{autoRecordCount.toLocaleString('zh-CN')}</strong>
          <span>待人工复核</span>
        </div>
        <div>
          <strong>{stats.provinceCount.toLocaleString('zh-CN')}</strong>
          <span>覆盖省份</span>
        </div>
      </div>

      {/* Sync Status & CSV Exports */}
      <div className="detail-card">
        <div className="about-sync-dates">
          <StatusDot tone="success" label={`自动同步 ${dotDate(autoSyncedOn)}`} />
          <span className="tabular-nums">人工核查 {dotDate(reviewedOn)}</span>
        </div>
        <div
          className="about-sync-bar"
          style={{ alignItems: 'flex-start', flexWrap: 'nowrap' }}
        >
          <RefreshCw
            size={13}
            style={{ flexShrink: 0, marginTop: 3 }}
            aria-hidden="true"
          />
          <span style={{ flex: 1, minWidth: 0, lineHeight: 1.55 }}>
            最近全国巡检连通{' '}
            <strong className="tabular-nums">
              {syncMeta.feedsRead}/{syncMeta.feedsTotal}
            </strong>{' '}
            个官方监管栏目，当前含{' '}
            <strong className="tabular-nums">{autoRecordCount}</strong> 条「待人工复核」记录
            {syncMeta.pendingManualCount > 0
              ? `、${syncMeta.pendingManualCount} 条缺项待人工排查`
              : ''}
            。{' '}
            <a
              href={syncMeta.lastRunUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="with-icon"
              style={{ verticalAlign: 'baseline' }}
            >
              <span>巡检记录</span>
              <ExternalLink size={11} aria-hidden="true" />
            </a>
          </span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 2 }}>
          <button
            type="button"
            className="geist-btn geist-btn-sm"
            onClick={downloadHealthReport}
            title="导出逐项检验结果与健康影响，含通报和科普来源"
          >
            <Download size={13} aria-hidden="true" />
            <span>导出逐项检验与影响 CSV（{stats.assayCount.toLocaleString('zh-CN')} 项）</span>
          </button>
          <button
            type="button"
            className="geist-btn geist-btn-sm"
            onClick={handleDownloadMerchants}
          >
            <Download size={13} aria-hidden="true" />
            <span>导出全部商户溯源 CSV</span>
          </button>
        </div>
      </div>

      {/* Collapsible Methodology & Grade Guide */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Disclosure title="健康影响等级怎么分？" defaultOpen={!!grades}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <GradeKey />
            <p style={{ fontSize: 12, color: 'var(--ink-muted)' }}>
              目前 {stats.measuredCount.toLocaleString('zh-CN')} 份样品已收录具体实测值，其余样品保留可核实的检验项目或结论。
            </p>
          </div>
        </Disclosure>

        <Disclosure title="数据口径、分层风险与每日同步机制" defaultOpen={!grades}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, lineHeight: 1.6 }}>
            <p>
              <strong>1. 抽检不合格样品</strong>：来自国家及地方市场监管部门公开发布的不合格抽检通告与核查处置原文，提供检验项目、实测值及健康影响科普。
            </p>
            <p>
              <strong>2. 重大涉案与挂牌督办</strong>：来自联合调查组、食安办挂牌督办、行政处罚或法院判决的食安案件，直接展示权威进展与原文链接。
            </p>
            <p>
              <strong>3. 风险往来线索</strong>：与涉案企业存在公开交易、受访确认或合作关系的下游线索，明确标注证据口径，不等同于已证实收到问题批次。纯「抽检合格」记录不进入风险名单。
            </p>
            <p>
              <strong>4. 每日自动同步与待人工复核</strong>：每日巡检全国 {syncMeta.feedsTotal} 个官方 .gov.cn 栏目，满足高确定性门槛的新增记录自动入库并标记为「待人工复核」，复核后转为「已人工复核」。公开资料覆盖不均，未收录不代表安全。
            </p>
          </div>
        </Disclosure>

        <Disclosure title="地图边界、隐私与离线使用说明">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, lineHeight: 1.6 }}>
            <p>
              地图按行政区中心点聚合，不代表门店精确坐标；同一条记录在同一行政区仅计一次。实线代表有明确购销或受检证据的跨区流转，虚线代表标称生产/进口或公司层面往来。
            </p>
            <p>
              行政区划底图基于公开地理数据整理（<strong>© OpenStreetMap contributors</strong>、
              <strong>China-GeoData</strong>、<strong>Overture Maps</strong>）。
            </p>
            <p>
              所有公开 CSV 导出与 URL 分享均不含个人黑名单或私人备注。下载的离线单文件 HTML 可在断网环境直接由浏览器打开检索，查看外部官方原文需联网。
            </p>
          </div>
        </Disclosure>
      </div>
    </ModalDialog>
  )
}

/* -------------------------------------------------------------------------- */
/* 3. Batch Block ModalDialog (Confirmed Defaulted, Unconfirmed Opt-in Only)  */
/* -------------------------------------------------------------------------- */

function choice(item: Subject, records: Link[]) {
  const [latest] = records
  const location = placeName(item.place, true)
  const info = latest
    ? `${latest.period} · ${latest.item}${records.length > 1 ? ` 等 ${records.length} 条` : ''}`
    : '上游主体'
  const failed = records.some(isSampleLink)
  const evidence = !records.length ? '' : failed ? '抽检不合格' : latest.evidence
  return { item, location, info, evidence, defaultCheck: !records.length || failed }
}

function BatchDialog(props: { supplier: Supplier } | { partners: Outlet[] }) {
  const { selected, add, setOverlay } = useApp()
  const close = () => setOverlay(undefined)
  const supplier = 'supplier' in props ? props.supplier : undefined

  const choices = useMemo(
    () =>
      'partners' in props
        ? props.partners.map((p) => choice(p, p.incoming))
        : [
            choice(props.supplier, []),
            ...byMerchant(props.supplier.links).map((group) =>
              choice(group[0].target, [...group].sort(newestRecord)),
            ),
          ],
    [props],
  )

  const candidates = choices.filter((c) => !selected.has(c.item.id))
  const [checked, setChecked] = useState(
    () => new Set(candidates.filter((c) => c.defaultCheck).map((c) => c.item.id)),
  )

  const picked = candidates.filter((c) => checked.has(c.item.id))
  const confirmedGroup = choices.filter((c) => c.defaultCheck)
  const riskLeadGroup = choices.filter((c) => !c.defaultCheck)
  const splitGroups = confirmedGroup.length > 0 && riskLeadGroup.length > 0

  function toggleItem(id: string) {
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const renderChoice = ({ item, info, evidence, location }: (typeof choices)[number]) => {
    const existing = selected.has(item.id)
    return (
      <label key={item.id} className={existing ? 'disabled' : ''}>
        <input
          type="checkbox"
          checked={existing || checked.has(item.id)}
          disabled={existing}
          onChange={() => toggleItem(item.id)}
        />
        <span>
          <strong>{item.name}</strong>
          {location && <small>{location}</small>}
          <small>{info}</small>
        </span>
        {existing ? <Status>已拉黑</Status> : evidence && <Status>{evidence}</Status>}
      </label>
    )
  }

  return (
    <ModalDialog
      open={true}
      onClose={close}
      title="批量拉黑"
      description={supplier ? `${supplier.name}及关联受检方` : `当前筛选结果 · ${choices.length} 家`}
      footer={
        <>
          <button type="button" className="geist-btn" onClick={close}>
            取消
          </button>
          <button
            type="button"
            className="geist-btn geist-btn-primary"
            disabled={!picked.length}
            onClick={() => {
              if (add(picked.map((c) => newEntry(c.item)))) close()
            }}
          >
            <Ban size={14} aria-hidden="true" />
            <span>确认拉黑 {picked.length} 项</span>
          </button>
        </>
      }
    >
      <p className="batch-warning">
        <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
        <span>
          {splitGroups
            ? '默认只勾选涉案主体及有抽检不合格样品的受检方；其余仅有往来披露的线索默认不勾选，可按需手动选择。'
            : supplier
              ? '包含该上游主体及历年有对应不合格样品的被抽样商户，请核对后勾选。'
              : '仅包含当前筛选结果中的受检/关联商户；未证实收到问题批次的线索不会默认勾选。'}
        </span>
      </p>

      <div className="batch-head">
        <strong>{supplier ? `${supplier.name}及关联主体` : `筛选结果 · ${choices.length} 家`}</strong>
        {candidates.length > 0 && (
          <button
            type="button"
            className="geist-btn-ghost geist-btn-sm"
            onClick={() =>
              setChecked(
                new Set(
                  candidates.length === picked.length ? [] : candidates.map((c) => c.item.id),
                ),
              )
            }
          >
            {candidates.length === picked.length ? '取消全选' : '全选可选'}
          </button>
        )}
      </div>

      <div className="batch-list">
        {splitGroups ? (
          <>
            <p className="batch-group-title">
              涉案主体与不合格受检方 <small>默认勾选</small>
            </p>
            {confirmedGroup.map(renderChoice)}
            <p className="batch-group-title">
              关联往来线索 <small>未证实收到问题批次，按需自选</small>
            </p>
            {riskLeadGroup.map(renderChoice)}
          </>
        ) : (
          choices.map(renderChoice)
        )}
      </div>

      {!candidates.length && <p className="helper">以上条目都已在你的黑名单中。</p>}
    </ModalDialog>
  )
}

/* -------------------------------------------------------------------------- */
/* 4. Add / Edit Entry ModalDialog                                            */
/* -------------------------------------------------------------------------- */

function EntryEditorDialog({ entry, initial = '' }: { entry?: Entry; initial?: string }) {
  const { setOverlay, entries, edit, add, selected } = useApp()
  const formId = useId()
  const [name, setName] = useState(entry?.name ?? initial.slice(0, 60))
  const [note, setNote] = useState(entry?.note ?? '')
  const [error, setError] = useState('')
  const [chosen, setChosen] = useState<Subject | undefined>(entry && entities.get(entry.id))
  const close = () => setOverlay(undefined)

  const suggestions = useMemo(() => {
    if (entry || chosen || !name.trim()) return []
    return [...entities.values()]
      .filter((e) => matches(name, ...namesOf(e)))
      .slice(0, 4)
  }, [chosen, entry, name])

  function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!normalized(name)) {
      setError('请输入有效名称')
      return
    }
    const exactMatch = [...entities.values()].find((item) =>
      [item.name, item.fullName].some((n) => n && normalized(n) === normalized(name)),
    )
    if (entries.some((a) => a.id !== entry?.id && normalized(a.name) === normalized(name))) {
      setError('这条记录已在黑名单中')
      return
    }
    if (entry) {
      edit({ ...entry, name: name.trim(), note: note.trim() })
    } else {
      const target = chosen ?? exactMatch ?? { id: 'manual-' + crypto.randomUUID(), name: name.trim() }
      if (selected.has(target.id)) {
        setError('这条记录已在黑名单中')
        return
      }
      if (!add([newEntry(target, note)])) return
    }
    close()
  }

  return (
    <ModalDialog
      open={true}
      onClose={close}
      title={entry ? '编辑黑名单条目' : '添加到黑名单'}
      size="sm"
      footer={
        <>
          <button type="button" className="geist-btn" onClick={close}>
            取消
          </button>
          <button
            type="submit"
            form={formId}
            className="geist-btn geist-btn-primary"
            disabled={!name.trim()}
          >
            {entry ? '保存修改' : '加入黑名单'}
          </button>
        </>
      }
    >
      <form id={formId} className="entry-form" onSubmit={handleSave}>
        <label>
          商户或供应商名称
          <input
            value={name}
            readOnly={!!entry && !!chosen}
            maxLength={60}
            placeholder="输入品牌、店铺或公司名称"
            onChange={(e) => {
              setError('')
              setChosen(undefined)
              setName(e.currentTarget.value)
            }}
          />
        </label>

        {suggestions.length > 0 && (
          <div className="suggested-targets">
            <small style={{ color: 'var(--ink-muted)', fontSize: 11.5 }}>
              匹配到公开档案，点击关联以便查看溯源
            </small>
            {suggestions.map((s) => (
              <button
                type="button"
                key={s.id}
                disabled={selected.has(s.id)}
                onClick={() => {
                  setName(s.name)
                  setChosen(s)
                  setError('')
                }}
              >
                <span>{s.name}</span>
                <span style={{ color: 'var(--ink-muted)', fontSize: 11.5 }}>
                  {selected.has(s.id) ? '已拉黑' : subjectType(s.id)}
                </span>
              </button>
            ))}
          </div>
        )}

        {chosen && (
          <span
            className="with-icon"
            style={{ fontSize: 12, color: 'var(--green)', fontWeight: 500 }}
          >
            <Check size={14} aria-hidden="true" />
            <span>已关联公开档案 · {chosen.fullName || chosen.name}</span>
          </span>
        )}

        <label>
          私人备注（选填）
          <textarea
            rows={3}
            maxLength={240}
            placeholder="例如门店地址、产品批次或避开原因"
            value={note}
            onChange={(e) => setNote(e.currentTarget.value)}
          />
        </label>

        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <p className="helper">个人条目仅保存在当前浏览器，不会作为公开资料展示。</p>
      </form>
    </ModalDialog>
  )
}

/* -------------------------------------------------------------------------- */
/* 5. Import Backup Confirmation ModalDialog                                  */
/* -------------------------------------------------------------------------- */

function ImportConfirmDialog({ items }: { items: Entry[] }) {
  const { add, setOverlay } = useApp()
  const close = () => setOverlay(undefined)
  return (
    <ModalDialog
      open={true}
      onClose={close}
      title="确认导入黑名单"
      description={`即将新增 ${items.length} 项记录`}
      size="sm"
      footer={
        <>
          <button type="button" className="geist-btn" onClick={close}>
            取消
          </button>
          <button
            type="button"
            className="geist-btn geist-btn-primary"
            onClick={() => {
              if (add(items)) close()
            }}
          >
            导入 {items.length} 项
          </button>
        </>
      }
    >
      <p className="batch-warning safe">
        <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
        <span>仅合并新条目，完整保留你原有的记录和私人备注。请核对下列名称：</span>
      </p>
      <ul className="import-list">
        {items.map((item) => (
          <li key={item.id}>
            <span>{item.name}</span>
            <small style={{ color: 'var(--ink-muted)' }}>{subjectType(item.id)}</small>
          </li>
        ))}
      </ul>
    </ModalDialog>
  )
}

/* -------------------------------------------------------------------------- */
/* Overlay Router                                                             */
/* -------------------------------------------------------------------------- */

export function OverlayDialog({ overlay }: { overlay: Overlay }) {
  switch (overlay.type) {
    case 'blacklist':
      return <BlacklistSheet />
    case 'health':
      return (
        <HealthDialog
          key={`${overlay.sample.id}/${overlay.project ?? ''}`}
          sample={overlay.sample}
          project={overlay.project}
        />
      )
    case 'about':
      return <AboutDialog grades={overlay.grades} />
    case 'batch':
      return <BatchDialog supplier={overlay.supplier} />
    case 'selection':
      return <BatchDialog partners={overlay.partners} />
    case 'edit':
      return <EntryEditorDialog entry={overlay.entry} />
    case 'add':
      return <EntryEditorDialog initial={overlay.value} />
    case 'import':
      return <ImportConfirmDialog items={overlay.items} />
    default:
      return null
  }
}
