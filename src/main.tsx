import { StrictMode, useCallback, useEffect, useMemo, useRef, type RefObject } from 'react'
import { createRoot } from 'react-dom/client'
import {
  AlertCircle,
  Ban,
  CircleHelp,
  Download,
  Filter,
  MapPin,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react'
import { atlasItems, mapDefaults, type AtlasItem } from './atlas.ts'
import { autoSyncedOn, catalogDate, syncMeta } from './data/index.ts'
import { dotDate, entities } from './catalog.ts'
import { mapCsv } from './mapExport.ts'
import { downloadCsv } from './merchantCsv.ts'
import { StateContext, useApp, useAppState } from './state.ts'
import {
  CommandDialog,
  Tip,
  ToastHost,
  useShortcut,
  useShortcutHint,
  type CommandDialogGroup,
} from './sdk.tsx'
import { Empty, Kbd, Wordmark } from './ui.tsx'
import { MapPanel } from './MapPanel.tsx'
import { DataTable } from './DataTable.tsx'
import { Detail } from './Detail.tsx'
import { OverlayDialog } from './Overlays.tsx'
import './app.css'

function WorkspaceHeader({ searchRef }: { searchRef: RefObject<HTMLInputElement | null> }) {
  const { filter, updateFilter, entries, overlay, setOverlay } = useApp()
  const cmdHint = useShortcutHint('mod+k')

  return (
    <header className="site-header">
      <div className="header-inner">
        <Wordmark />

        <form
          role="search"
          className="header-search"
          onSubmit={(e) => {
            e.preventDefault()
            searchRef.current?.blur()
          }}
        >
          <Search size={15} className="header-search-icon" aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            value={filter.q}
            onChange={(e) => updateFilter({ q: e.target.value })}
            placeholder="搜索企业、品牌、食品、地区、检验项目或抽样编号…"
            aria-label="搜索企业、品牌、食品、地区、检验项目或抽样编号"
            autoComplete="off"
            spellCheck={false}
            maxLength={100}
            enterKeyHint="search"
          />
          {filter.q && (
            <button
              type="button"
              className="geist-icon-btn header-search-clear"
              aria-label="清空搜索"
              onClick={() => {
                updateFilter({ q: '' })
                searchRef.current?.focus()
              }}
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
          <Tip label="打开快捷指令" shortcut="mod+k" side="bottom">
            <button
              type="button"
              className="header-cmd-btn"
              aria-label={`打开快捷指令 ${cmdHint.text}`}
              onClick={() => setOverlay({ type: 'command' })}
            >
              <Kbd aria-hidden="true">{cmdHint.text}</Kbd>
            </button>
          </Tip>
        </form>

        <div className="header-actions">
          <Tip
            label={`每日自动同步 ${dotDate(autoSyncedOn)} · 连通 ${syncMeta.feedsRead}/${syncMeta.feedsTotal} 个监管栏目`}
            side="bottom"
          >
            <button
              type="button"
              className="freshness-pill tabular-nums"
              onClick={() => setOverlay({ type: 'about' })}
              aria-label={'数据更新至 ' + dotDate(catalogDate) + '，查看同步与口径说明'}
            >
              <span className="fresh-dot" aria-hidden="true" />
              <span>{dotDate(catalogDate)}</span>
            </button>
          </Tip>

          <button
            type="button"
            className="blacklist-btn"
            aria-label={'我的黑名单 ' + entries.length + ' 项'}
            aria-pressed={overlay?.type === 'blacklist'}
            onClick={() =>
              setOverlay(overlay?.type === 'blacklist' ? undefined : { type: 'blacklist' })
            }
          >
            <Ban size={14} aria-hidden="true" />
            <span>黑名单</span>
            <span className="count-pill tabular-nums">{entries.length}</span>
          </button>

          <Tip label="数据说明与统计口径" side="bottom">
            <button
              type="button"
              className="geist-icon-btn"
              aria-label="数据说明"
              onClick={() => setOverlay({ type: 'about' })}
            >
              <CircleHelp size={16} aria-hidden="true" />
            </button>
          </Tip>
        </div>
      </div>
    </header>
  )
}

function WorkspaceCommandPalette({
  searchRef,
}: {
  searchRef: RefObject<HTMLInputElement | null>
}) {
  const {
    overlay,
    setOverlay,
    filter,
    updateFilter,
    resetFilter,
    workspaceRows,
    entries,
    notify,
  } = useApp()

  const topProvinces = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of atlasItems()) {
      const provs = new Set(r.points.map((p) => p.path[0]).filter(Boolean))
      for (const p of provs) counts.set(p, (counts.get(p) ?? 0) + 1)
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
  }, [])

  const groups: CommandDialogGroup[] = useMemo(
    () => [
      {
        label: '快捷筛选',
        items: [
          {
            value: 'focus-search',
            label: '聚焦主搜索框',
            hint: '按关键字实时过滤',
            icon: Search,
            keywords: ['search', '搜索', '查找'],
          },
          {
            value: 'scope:failed',
            label: '仅看抽检不合格样品',
            hint: filter.range === 'failed' ? '当前已选' : undefined,
            icon: Filter,
            keywords: ['抽检', '不合格', 'samples'],
          },
          {
            value: 'scope:cases',
            label: '仅看重大涉案与挂牌督办',
            hint: filter.range === 'cases' ? '当前已选' : undefined,
            icon: ShieldAlert,
            keywords: ['督办', '涉案', '查处', 'cases'],
          },
          {
            value: 'grade:serious',
            label: '仅看「重点关注」健康风险',
            hint: filter.grade === 'serious' ? '当前已选' : undefined,
            icon: ShieldAlert,
            keywords: ['健康', '重点关注', '高风险', 'serious'],
          },
          {
            value: 'review:auto',
            label: '查看「待人工复核」自动采集记录',
            hint: filter.review === 'auto' ? '当前已选' : undefined,
            icon: Sparkles,
            keywords: ['自动采集', '复核', 'auto'],
          },
          {
            value: 'reset',
            label: '重置全部筛选条件',
            hint: '回到全国视图',
            icon: RotateCcw,
            keywords: ['清空', '重置', 'reset', '全国'],
          },
        ],
      },
      {
        label: '跳转热门省份',
        items: topProvinces.map(([prov, count]) => ({
          value: 'area:' + prov,
          label: prov,
          hint: `${count.toLocaleString('zh-CN')} 条`,
          icon: MapPin,
          keywords: [prov, '省份', '地区'],
        })),
      },
      {
        label: '工具与黑名单',
        items: [
          {
            value: 'open-blacklist',
            label: '打开我的黑名单',
            hint: `${entries.length} 项`,
            icon: Ban,
            keywords: ['黑名单', '拉黑', 'blacklist'],
          },
          {
            value: 'export-csv',
            label: '导出当前筛选结果为 CSV',
            hint: `${workspaceRows.length.toLocaleString('zh-CN')} 条`,
            icon: Download,
            disabled: workspaceRows.length === 0,
            keywords: ['导出', 'csv', '下载', 'export'],
          },
          {
            value: 'open-about',
            label: '查看数据说明、同步状态与离线版',
            icon: CircleHelp,
            keywords: ['说明', '口径', '同步', '离线', 'about'],
          },
        ],
      },
    ],
    [entries.length, filter.grade, filter.range, filter.review, topProvinces, workspaceRows.length],
  )

  const handleAction = useCallback(
    (action: string) => {
      if (action === 'focus-search') {
        requestAnimationFrame(() => searchRef.current?.focus())
        return
      }
      if (action === 'reset') {
        resetFilter()
        return
      }
      if (action === 'scope:failed') {
        updateFilter({ range: 'failed' })
        return
      }
      if (action === 'scope:cases') {
        updateFilter({ range: 'cases' })
        return
      }
      if (action === 'grade:serious') {
        updateFilter({
          grade: filter.grade === 'serious' ? '' : 'serious',
          range: filter.range === 'other' ? 'samples' : filter.range,
        })
        return
      }
      if (action === 'review:auto') {
        updateFilter({ review: filter.review === 'auto' ? '' : 'auto' })
        return
      }
      if (action.startsWith('area:')) {
        updateFilter({ area: action.slice(5), pick: [] }, true)
        return
      }
      if (action === 'open-blacklist') {
        setOverlay({ type: 'blacklist' })
        return
      }
      if (action === 'open-about') {
        setOverlay({ type: 'about' })
        return
      }
      if (action === 'export-csv') {
        if (!workspaceRows.length) return
        downloadCsv(mapCsv(workspaceRows), '黑食堂-风险溯源记录-' + catalogDate + '.csv')
        notify(`已导出 ${workspaceRows.length.toLocaleString('zh-CN')} 条记录 CSV`)
      }
    },
    [filter.grade, filter.range, filter.review, notify, resetFilter, searchRef, setOverlay, updateFilter, workspaceRows],
  )

  return (
    <CommandDialog
      open={overlay?.type === 'command'}
      onOpenChange={(next) => setOverlay(next ? { type: 'command' } : undefined)}
      groups={groups}
      onAction={handleAction}
    />
  )
}

function AppShell() {
  const state = useApp()
  const {
    filter,
    updateFilter,
    resetFilter,
    unavailable,
    matched,
    workspaceRows,
    counts,
    byArea,
    coarser,
    pos,
    chosen,
    activeFilterCount,
    hoveredRowId,
    setHoveredRowId,
    hoveredArea,
    setHoveredArea,
    detail,
    openDetail,
    focus,
    overlay,
    setOverlay,
    writable,
  } = state

  const searchRef = useRef<HTMLInputElement>(null)
  const mapAnchorRef = useRef<HTMLDivElement>(null)

  const hoveredRow = useMemo(
    () => (hoveredRowId ? workspaceRows.find((r) => r.id === hoveredRowId) : undefined),
    [hoveredRowId, workspaceRows],
  )

  // Global keyboard shortcuts (automatically paused while modal/drawer is open)
  useShortcut(
    'mod+k',
    () => setOverlay(overlay?.type === 'command' ? undefined : { type: 'command' }),
    { description: '打开快捷指令' },
  )
  useShortcut(
    '/',
    () => {
      searchRef.current?.focus()
      searchRef.current?.select()
    },
    { allowInInput: false, description: '聚焦搜索框' },
  )
  useShortcut(
    'escape',
    () => {
      if (document.activeElement === searchRef.current) {
        searchRef.current?.blur()
      }
    },
    {
      allowInInput: true,
      when: () => document.activeElement === searchRef.current && !detail && !overlay,
    },
  )

  // Keep document.title synchronized with active context
  const docTitle = useMemo(() => {
    if (overlay?.type === 'blacklist') return '我的黑名单'
    if (detail?.kind === 'entity') return entities.get(detail.id)?.name ?? '主体档案'
    if (detail?.kind === 'row') {
      const r = workspaceRows.find((item) => item.id === detail.rowId)
      if (r) return detail.tab === 'health' || detail.tab === 'care' ? r.product + ' · 健康影响' : r.product
    }
    if (filter.area) return filter.area.replaceAll('/', ' · ') + ' 风险溯源'
    if (filter.q.trim()) return `「${filter.q.trim()}」检索结果`
    return '食品安全溯源'
  }, [detail, filter.area, filter.q, overlay?.type, workspaceRows])

  useEffect(() => {
    document.title = docTitle + ' · 黑食堂'
  }, [docTitle])

  const handleOpenRow = useCallback(
    (row: AtlasItem) => {
      openDetail({ kind: 'row', rowId: row.id, tab: 'overview' })
    },
    [openDetail],
  )

  const handleSelectRow = useCallback(
    (rowId: string) => {
      updateFilter({ row: rowId })
    },
    [updateFilter],
  )

  const handleLocateRow = useCallback(
    (row: AtlasItem) => {
      updateFilter({ area: mapDefaults.area, pick: [], row: row.id }, true)
      mapAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    },
    [updateFilter],
  )

  return (
    <>
      <a
        className="skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        跳到主要内容
      </a>

      <WorkspaceHeader searchRef={searchRef} />

      {!writable && (
        <div role="alert" className="storage-warning">
          <AlertCircle size={15} aria-hidden="true" />
          <span>无法读写本地清单。当前更改仅本次打开有效，请及时导出备份。</span>
        </div>
      )}

      <main id="main" className="workspace" tabIndex={-1}>
        {unavailable ? (
          <section className="workspace-card">
            <Empty
              title="此链接没有可展示的风险记录"
              hint="旧版筛选条件或档案可能已调整，请返回查看全部公开风险记录。"
              actions={
                <button type="button" className="geist-btn geist-btn-primary" onClick={resetFilter}>
                  查看全部风险记录
                </button>
              }
            />
          </section>
        ) : (
          <>
            <div ref={mapAnchorRef} className="workspace-map-anchor">
              <MapPanel
                filter={filter}
                matched={matched}
                rows={workspaceRows}
                counts={counts}
                byArea={byArea}
                coarser={coarser}
                chosen={chosen}
                hoveredRow={hoveredRow}
                hoveredArea={hoveredArea}
                onHoverArea={setHoveredArea}
                onChangeFilter={updateFilter}
                onResetFilter={resetFilter}
                onOpenRow={handleOpenRow}
              />
            </div>

            <DataTable
              filter={filter}
              rows={workspaceRows}
              totalCount={workspaceRows.length}
              activeFilterCount={activeFilterCount}
              pos={pos}
              chosen={chosen}
              hoveredArea={hoveredArea}
              hoveredRowId={hoveredRowId}
              onHoverRow={setHoveredRowId}
              onSelectRow={handleSelectRow}
              onOpenRow={handleOpenRow}
              onChangeFilter={updateFilter}
              onResetFilter={resetFilter}
              onLocateRow={handleLocateRow}
            />
          </>
        )}
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <span>检验结论仅限所列样品或案情，未收录不代表安全；历史往来不能据以认定责任。</span>
          <button
            type="button"
            className="footer-link-btn tabular-nums"
            onClick={() => setOverlay({ type: 'about' })}
          >
            {location.protocol === 'file:' ? '离线版 · ' : ''}
            数据更新至 {dotDate(catalogDate)}
            <CircleHelp size={13} aria-hidden="true" />
          </button>
        </div>
      </footer>

      {focus && <Detail focus={focus} />}
      {overlay && overlay.type !== 'command' && <OverlayDialog overlay={overlay} />}
      <WorkspaceCommandPalette searchRef={searchRef} />
      <ToastHost />
    </>
  )
}

function App() {
  const state = useAppState()
  return (
    <StateContext.Provider value={state}>
      <AppShell />
    </StateContext.Provider>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
