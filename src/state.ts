import {
  createContext,
  useCallback,
  useContext,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { index, outlets, type Focus, type Outlet, type Side } from './catalog.ts'
import {
  atlasItems,
  mapDefaults,
  mapHash,
  mapYears,
  matchRows,
  orderRows,
  parseMap,
  projectRows,
  type AtlasFilter,
  type AtlasItem,
} from './atlas.ts'
import {
  healthHash,
  healthPath,
  readCare,
  readProject,
  readSample,
  sampleOf,
  type Sample,
} from './health/registry.ts'
import { sampleKey } from './health/assays.ts'
import { isSampleLink, type Link, type Subject, type Supplier } from './data/schema.ts'
import { additions, loadEntries, newEntry, storageKey, type Entry } from './personal.ts'
import { parseView } from './viewLink.ts'
import { directoryHash, parseDirectory, type DirectoryFilter } from './downstream.ts'
import { separator } from './directoryRegions.ts'
import { toast } from './sdk.tsx'

export type Page = 'home' | 'events' | 'list' | 'downstream' | 'map'

export type DetailTab = 'overview' | 'health' | 'care'

export type DetailTarget =
  | { kind: 'row'; rowId: string; tab?: DetailTab; project?: string }
  | { kind: 'entity'; side: Side; id: string; date?: string; sample?: string }

export type Overlay =
  | { type: 'blacklist' }
  | { type: 'command' }
  | { type: 'about'; grades?: boolean }
  | { type: 'health'; sample: Sample; project?: string }
  | { type: 'batch'; supplier: Supplier }
  | { type: 'selection'; partners: Outlet[] }
  | { type: 'import'; items: Entry[] }
  | { type: 'edit'; entry: Entry }
  | { type: 'add'; value?: string }

type Notice = { message: string; undo?: () => void }

let atlasByIdCache: Map<string, AtlasItem> | undefined
function getAtlasById() {
  if (!atlasByIdCache) {
    atlasByIdCache = new Map(atlasItems().map((r) => [r.id, r]))
  }
  return atlasByIdCache
}

export function isDefaultFilter(f: AtlasFilter) {
  return (
    f.q === mapDefaults.q &&
    f.year === mapDefaults.year &&
    f.grade === mapDefaults.grade &&
    f.range === mapDefaults.range &&
    f.layer === mapDefaults.layer &&
    f.category === mapDefaults.category &&
    f.review === mapDefaults.review &&
    f.area === mapDefaults.area &&
    f.pick.length === 0 &&
    f.row === mapDefaults.row &&
    f.sort === mapDefaults.sort
  )
}

export function countActiveFilters(f: AtlasFilter) {
  let n = 0
  if (f.q.trim()) n++
  if (f.year) n++
  if (f.grade) n++
  if (f.range !== mapDefaults.range) n++
  if (f.layer !== mapDefaults.layer) n++
  if (f.category) n++
  if (f.review) n++
  if (f.area) n++
  if (f.pick.length) n++
  if (f.sort !== mapDefaults.sort) n++
  return n
}

function validAtlasArea(candidate: string): string {
  if (!candidate) return ''
  return parseMap('#/map?area=' + encodeURIComponent(candidate))?.area ?? ''
}

function translateDirectoryToFilter(dir: DirectoryFilter): AtlasFilter {
  const supplierName = dir.supplier ? index.get(dir.supplier)?.name ?? '' : ''
  const rawQ = [supplierName, dir.q].filter(Boolean).join(' ').trim().slice(0, 100)
  const area = dir.region && dir.region !== 'unknown'
    ? validAtlasArea(dir.region.split(separator).join('/'))
    : ''
  const range: AtlasFilter['range'] =
    dir.scope === 'unlinked'
      ? 'other'
      : dir.scope === 'all'
        ? 'all'
        : dir.scope === 'linked' || dir.scope === 'tested' || dir.scope === 'handled'
          ? 'linked'
          : 'samples'
  const layer: AtlasFilter['layer'] =
    dir.scope === 'tested'
      ? 'store'
      : dir.scope === 'handled'
        ? 'buyer'
        : area
          ? 'buyer'
          : 'any'
  return {
    ...mapDefaults,
    q: rawQ,
    range,
    layer: range === 'other' && layer === 'store' ? 'any' : layer,
    grade: range === 'other' ? '' : dir.grade,
    category: dir.category,
    year: dir.year && mapYears.includes(dir.year) ? dir.year : '',
    area,
    sort: dir.direction === 'oldest' ? 'earliest' : 'latest',
  }
}

type ParsedHashState = {
  filter: AtlasFilter
  detail?: DetailTarget
  overlay?: Overlay
  unavailable: boolean
}

export function parseWorkspaceHash(hash: string): ParsedHashState {
  const clean = hash.trim()
  if (!clean || clean === '#' || clean === '#/' || clean === '#/home' || clean === '#/map') {
    return { filter: { ...mapDefaults }, unavailable: false }
  }

  // 1. Direct Health deep link: #/health/:id(?project=&care=1)
  if (clean.startsWith(healthPath)) {
    const sample = readSample(clean)
    if (!sample) return { filter: { ...mapDefaults }, unavailable: true }
    const project = readProject(clean, sample)
    const care = readCare(clean)
    return {
      filter: { ...mapDefaults, row: sample.id },
      detail: { kind: 'row', rowId: sample.id, tab: care ? 'care' : 'health', project },
      unavailable: false,
    }
  }

  // 2. Canonical map hash: #/map?...
  if (clean.startsWith('#/map?')) {
    const parsed = parseMap(clean)
    if (!parsed) return { filter: { ...mapDefaults }, unavailable: true }
    return { filter: parsed, unavailable: false }
  }

  // 3. Legacy Home view link: #/home?...
  if (clean.startsWith('#/home?')) {
    const view = parseView(clean)
    if (view.unavailable) return { filter: { ...mapDefaults }, unavailable: true }
    const range: AtlasFilter['range'] =
      view.filters.record === 'sampling'
        ? 'failed'
        : view.filters.record === 'cases'
          ? 'cases'
          : view.filters.record === 'suspected'
            ? 'all'
            : 'samples'
    const area = validAtlasArea(view.filters.region.key)
    const layer: AtlasFilter['layer'] = area
      ? view.filters.region.scope === 'supplier'
        ? 'up'
        : 'store'
      : 'any'
    const sort: AtlasFilter['sort'] =
      view.sort === 'earliest' || view.direction === 'oldest'
        ? 'earliest'
        : view.sort === 'latest'
          ? 'latest'
          : 'across'
    return {
      filter: {
        ...mapDefaults,
        q: view.query,
        category: view.filters.category,
        grade: view.filters.grade ?? '',
        review: view.filters.review ?? '',
        range,
        layer,
        area,
        year: view.year && mapYears.includes(view.year) ? view.year : '',
        sort,
      },
      unavailable: false,
    }
  }

  // 4. Legacy Downstream directory link: #/downstream or #/downstream?...
  if (clean === '#/downstream' || clean.startsWith('#/downstream?')) {
    const dir = parseDirectory(clean)
    if (!dir) return { filter: { ...mapDefaults }, unavailable: true }
    return { filter: translateDirectoryToFilter(dir), unavailable: false }
  }

  // 5. Path-based legacy routes (#/events, #/list, #/<page>/supplier/:id(/:date), #/<page>/partner/:id)
  const [base, side, id, date] = clean.replace(/^#\/?/, '').split('/')

  if (side === 'supplier' || side === 'partner') {
    const valid =
      side === 'supplier'
        ? index.get(id)?.events.some((e) => !date || e.date === date)
        : outlets.has(id) && !date
    if (!valid) return { filter: { ...mapDefaults }, unavailable: true }

    const matchedRow = atlasItems().find((r) =>
      side === 'supplier'
        ? r.supplier.id === id && (!date || r.date === date || r.link?.eventDate === date)
        : r.link?.target.id === id,
    )
    return {
      filter: matchedRow ? { ...mapDefaults, row: matchedRow.id } : { ...mapDefaults },
      detail: {
        kind: 'entity',
        side,
        id,
        date: date || undefined,
        sample: typeof history !== 'undefined' ? history.state?.sample : undefined,
      },
      unavailable: false,
    }
  }

  if (base === 'events') {
    return { filter: { ...mapDefaults, sort: 'latest' }, unavailable: false }
  }

  if (base === 'list') {
    return {
      filter: { ...mapDefaults },
      overlay: { type: 'blacklist' },
      unavailable: false,
    }
  }

  return { filter: { ...mapDefaults }, unavailable: false }
}

function focusFromDetail(detail?: DetailTarget): Focus | undefined {
  if (!detail) return undefined
  if (detail.kind === 'entity') {
    return { side: detail.side, id: detail.id, date: detail.date, sample: detail.sample }
  }
  const row = getAtlasById().get(detail.rowId)
  if (!row) return undefined
  if (row.supplier.retailOnly && row.link) {
    return {
      side: 'partner',
      id: row.link.target.id,
      sample: isSampleLink(row.link) ? sampleKey(row.link) : undefined,
    }
  }
  return {
    side: 'supplier',
    id: row.supplier.id,
    date: row.link?.eventDate ?? row.incident?.date,
    sample: row.link && isSampleLink(row.link) ? sampleKey(row.link) : undefined,
  }
}

function hashForDetail(detail: DetailTarget, fallbackFilter: AtlasFilter): string {
  if (detail.kind === 'entity') {
    return '#/map/' + [detail.side, detail.id, detail.date].filter(Boolean).join('/')
  }
  const row = getAtlasById().get(detail.rowId)
  if (row?.link && isSampleLink(row.link) && (detail.tab === 'health' || detail.tab === 'care')) {
    const sample = sampleOf(row.link)
    if (sample) return healthHash(sample, detail.project, detail.tab === 'care')
  }
  const next = { ...fallbackFilter, row: detail.rowId }
  return isDefaultFilter(next) ? '#/' : mapHash(next)
}

export function useAppState() {
  const initial = useMemo(() => parseWorkspaceHash(location.hash), [])
  const [filter, setFilter] = useState<AtlasFilter>(initial.filter)
  const [unavailable, setUnavailable] = useState<boolean>(initial.unavailable)
  const [detailStack, setDetailStack] = useState<DetailTarget[]>(() =>
    initial.detail ? [initial.detail] : [],
  )
  const [overlay, setOverlayState] = useState<Overlay | undefined>(initial.overlay)
  const [hoveredRowId, setHoveredRowId] = useState('')
  const [hoveredArea, setHoveredArea] = useState('')
  const [homeVersion, setHomeVersion] = useState(0)

  const filterRef = useRef(filter)
  filterRef.current = filter

  // Deferred query keeps header typing at 60fps across 2,500+ records.
  const deferredQ = useDeferredValue(filter.q)
  const allItems = atlasItems()

  const matched = useMemo(
    () =>
      matchRows(allItems, {
        q: deferredQ,
        category: filter.category,
        range: filter.range,
        year: filter.year,
        grade: filter.grade,
        review: filter.review,
      }),
    [allItems, deferredQ, filter.category, filter.range, filter.year, filter.grade, filter.review],
  )

  const projected = useMemo(
    () => projectRows(matched, { area: filter.area, layer: filter.layer, pick: filter.pick }),
    [matched, filter.area, filter.layer, filter.pick],
  )

  const workspaceRows = useMemo(
    () => orderRows(projected.rows, filter),
    [projected.rows, filter],
  )

  const foundPos = filter.row ? workspaceRows.findIndex((r) => r.id === filter.row) : 0
  const pos = Math.max(foundPos, 0)
  const chosen = workspaceRows[pos]

  // Sync with browser Back / Forward and direct hash edits.
  useEffect(() => {
    const handlePop = () => {
      const next = parseWorkspaceHash(location.hash)
      setFilter(next.filter)
      setUnavailable(next.unavailable)
      setDetailStack(next.detail ? [next.detail] : [])
      setOverlayState(next.overlay)
      setHoveredRowId('')
      setHoveredArea('')
    }
    window.addEventListener('popstate', handlePop)
    return () => window.removeEventListener('popstate', handlePop)
  }, [])

  const writeUrl = useCallback((url: string, push = false, state: Record<string, unknown> = {}) => {
    if (url === location.hash) return
    if (push) history.pushState(state, '', url)
    else history.replaceState(state, '', url)
  }, [])

  const updateFilter = useCallback(
    (patch: Partial<AtlasFilter>, push = false) => {
      setUnavailable(false)
      setFilter((prev) => {
        const next: AtlasFilter = { ...prev, ...patch }
        if (patch.range === 'other') {
          next.grade = ''
          if (next.layer === 'store') next.layer = 'any'
        }
        if (
          patch.row === undefined &&
          prev.row &&
          ('area' in patch ||
            'layer' in patch ||
            'pick' in patch ||
            'q' in patch ||
            'category' in patch ||
            'grade' in patch ||
            'range' in patch ||
            'year' in patch ||
            'review' in patch)
        ) {
          const current = getAtlasById().get(prev.row)
          if (
            !current ||
            !matchRows([current], next).length ||
            !projectRows([current], next).rows.length
          ) {
            next.row = ''
          }
        }
        const url = isDefaultFilter(next) ? '#/' : mapHash(next)
        writeUrl(url, push)
        return next
      })
    },
    [writeUrl],
  )

  const resetFilter = useCallback(() => {
    setUnavailable(false)
    setDetailStack([])
    setOverlayState(undefined)
    setHoveredRowId('')
    setHoveredArea('')
    setFilter({ ...mapDefaults })
    setHomeVersion((v) => v + 1)
    writeUrl('#/', true)
  }, [writeUrl])

  const setOverlay = useCallback(
    (next: Overlay | undefined) => {
      setOverlayState(next)
      if (next?.type === 'blacklist') {
        writeUrl('#/list', false)
      } else if (location.hash === '#/list') {
        const f = filterRef.current
        writeUrl(isDefaultFilter(f) ? '#/' : mapHash(f), false)
      }
    },
    [writeUrl],
  )

  const openDetail = useCallback(
    (target: DetailTarget, options?: { replace?: boolean; pushStack?: boolean }) => {
      setUnavailable(false)
      setOverlayState((cur) => (cur?.type === 'health' || cur?.type === 'command' ? undefined : cur))
      if (target.kind === 'row') {
        setFilter((prev) => (prev.row === target.rowId ? prev : { ...prev, row: target.rowId }))
      }
      setDetailStack((prev) => {
        if (options?.pushStack && prev.length > 0) {
          const top = prev.at(-1)
          if (
            top &&
            top.kind === 'entity' &&
            target.kind === 'entity' &&
            top.side === target.side &&
            top.id === target.id
          ) {
            return [...prev.slice(0, -1), target]
          }
          return [...prev, target]
        }
        if (options?.replace && prev.length > 0) {
          return [...prev.slice(0, -1), target]
        }
        return [target]
      })
      const url = hashForDetail(target, filterRef.current)
      writeUrl(url, !options?.replace, {
        sample: target.kind === 'entity' ? target.sample : undefined,
      })
    },
    [writeUrl],
  )

  const closeDetail = useCallback(() => {
    setDetailStack([])
    const f = filterRef.current
    writeUrl(isDefaultFilter(f) ? '#/' : mapHash(f), false)
  }, [writeUrl])

  const popDetail = useCallback(() => {
    setDetailStack((prev) => {
      if (prev.length <= 1) {
        const f = filterRef.current
        writeUrl(isDefaultFilter(f) ? '#/' : mapHash(f), false)
        return []
      }
      const nextStack = prev.slice(0, -1)
      const top = nextStack.at(-1)!
      writeUrl(hashForDetail(top, filterRef.current), false)
      return nextStack
    })
  }, [writeUrl])

  const setDetailTab = useCallback(
    (tab: DetailTab, project?: string) => {
      setDetailStack((prev) => {
        const top = prev.at(-1)
        if (!top || top.kind !== 'row') return prev
        const updated: DetailTarget = {
          ...top,
          tab,
          project: project !== undefined ? project : top.project,
        }
        writeUrl(hashForDetail(updated, filterRef.current), false)
        return [...prev.slice(0, -1), updated]
      })
    },
    [writeUrl],
  )

  // Backward-compatible navigation helpers for untouched files & transitions.
  const open = useCallback(
    (nextFocus: Focus) => {
      openDetail(
        {
          kind: 'entity',
          side: nextFocus.side,
          id: nextFocus.id,
          date: nextFocus.date,
          sample: nextFocus.sample,
        },
        { pushStack: detailStack.length > 0 },
      )
    },
    [detailStack.length, openDetail],
  )

  const close = useCallback(
    (one = false) => {
      if (one) popDetail()
      else closeDetail()
    },
    [closeDetail, popDetail],
  )

  const showMap = useCallback(
    (directoryHashStr: string, push = false) => {
      const parsed = parseMap(directoryHashStr)
      if (!parsed) {
        setUnavailable(true)
        return
      }
      setUnavailable(false)
      setOverlayState(undefined)
      setDetailStack([])
      setFilter(parsed)
      writeUrl(isDefaultFilter(parsed) ? '#/' : mapHash(parsed), push)
    },
    [writeUrl],
  )

  const showHealth = useCallback(
    (link: Link, project?: string) => {
      const sample = sampleOf(link)
      if (!sample) return
      openDetail({ kind: 'row', rowId: sample.id, tab: 'health', project })
    },
    [openDetail],
  )

  const closeHealth = useCallback(() => {
    setOverlayState((cur) => (cur?.type === 'health' ? undefined : cur))
    setDetailStack((prev) => {
      const top = prev.at(-1)
      if (top?.kind === 'row' && (top.tab === 'health' || top.tab === 'care')) {
        const updated: DetailTarget = { ...top, tab: 'overview' }
        writeUrl(hashForDetail(updated, filterRef.current), false)
        return [...prev.slice(0, -1), updated]
      }
      return prev
    })
  }, [writeUrl])

  const filterDirectory = useCallback(
    (fields: Partial<DirectoryFilter>) => {
      const parsed = parseDirectory(directoryHash(fields))
      if (!parsed) return
      updateFilter(translateDirectoryToFilter(parsed), false)
    },
    [updateFilter],
  )

  const go = useCallback(
    (targetPage: Page, fields?: Partial<DirectoryFilter>) => {
      if (targetPage === 'list') {
        setDetailStack([])
        setOverlay({ type: 'blacklist' })
        return
      }
      if (targetPage === 'events') {
        setDetailStack([])
        setOverlayState(undefined)
        updateFilter({ ...mapDefaults, sort: 'latest' }, true)
        return
      }
      if (targetPage === 'downstream') {
        const parsed = parseDirectory(directoryHash(fields))
        setDetailStack([])
        setOverlayState(undefined)
        if (parsed) updateFilter(translateDirectoryToFilter(parsed), true)
        return
      }
      resetFilter()
    },
    [resetFilter, setOverlay, updateFilter],
  )

  /* ------------------------------------------------------------------------ */
  /* Personal Blacklist + @ui-sdk Toast Notifications                         */
  /* ------------------------------------------------------------------------ */

  const [notice, setNotice] = useState<Notice>()
  const [personal, setPersonal] = useState(loadEntries)
  const { entries, writable } = personal
  const stateRef = useRef(personal)
  const selected = useMemo(() => new Set(entries.map((e) => e.id)), [entries])

  const notify = useCallback((message: string, undo?: () => void) => {
    setNotice({ message, undo })
    toast(message, {
      duration: undo ? 5000 : 3000,
      action: undo ? { label: '撤销', onAction: undo } : undefined,
    })
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(undefined), notice.undo ? 5000 : 3000)
    return () => clearTimeout(timer)
  }, [notice])

  useLayoutEffect(() => {
    function sync() {
      if (!stateRef.current.writable) return
      const result = loadEntries()
      if (result.writable && JSON.stringify(result.entries) === JSON.stringify(stateRef.current.entries)) {
        return
      }
      stateRef.current = result
      setPersonal(result)
      setNotice(undefined)
    }
    function onChange(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) sync()
    }
    window.addEventListener('storage', onChange)
    window.addEventListener('pageshow', sync)
    sync()
    return () => {
      window.removeEventListener('storage', onChange)
      window.removeEventListener('pageshow', sync)
    }
  }, [])

  const commit = useCallback((next: Entry[]) => {
    let saved = stateRef.current.writable
    if (saved) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(next))
      } catch {
        saved = false
      }
    }
    stateRef.current = { entries: next, writable: saved }
    setPersonal(stateRef.current)
    return saved
  }, [])

  const replaceEntries = useCallback(
    (next: Entry[], message: string) => {
      const previous = stateRef.current.entries
      const saved = commit(next)
      notify(saved ? message : message + '（仅本次有效）', () => {
        commit(previous)
        notify('已撤销')
      })
    },
    [commit, notify],
  )

  const add = useCallback(
    (items: Entry[]) => {
      try {
        const previous = stateRef.current.entries
        const fresh = additions(previous, items)
        if (!fresh.length) {
          notify('这些条目已在你的黑名单中')
          return
        }
        replaceEntries(
          [...fresh, ...previous],
          fresh.length > 1
            ? '已将 ' + fresh.length + ' 项加入黑名单'
            : '已拉黑「' + fresh[0].name + '」',
        )
        return true
      } catch {
        notify('条目数量超过上限，请先整理黑名单')
      }
    },
    [notify, replaceEntries],
  )

  const remove = useCallback(
    (item: Subject) => {
      replaceEntries(
        stateRef.current.entries.filter((e) => e.id !== item.id),
        '已将「' + item.name + '」移出黑名单',
      )
    },
    [replaceEntries],
  )

  const toggle = useCallback(
    (subject: Subject) => {
      if (stateRef.current.entries.some((e) => e.id === subject.id)) remove(subject)
      else add([newEntry(subject)])
    },
    [add, remove],
  )

  const edit = useCallback(
    (item: Entry) => {
      const updated = stateRef.current.entries.map((e) => (e.id === item.id ? item : e))
      replaceEntries(updated, '已保存修改')
    },
    [replaceEntries],
  )

  const block = useCallback(
    (subject: Subject, note = '') => add([newEntry(subject, note)]),
    [add],
  )

  const unblock = useCallback((subject: Subject) => remove(subject), [remove])

  const addCustom = useCallback(
    (name: string, note = '') => {
      const trimmed = name.trim().slice(0, 60)
      if (!trimmed) return false
      return Boolean(
        add([newEntry({ id: 'manual-' + crypto.randomUUID(), name: trimmed }, note)]),
      )
    },
    [add],
  )

  const editNote = useCallback(
    (entry: Entry, note: string) => edit({ ...entry, note: note.trim().slice(0, 240) }),
    [edit],
  )

  const detail = detailStack.at(-1)
  const focus = useMemo(() => focusFromDetail(detail), [detail])
  const page: Page = overlay?.type === 'blacklist' ? 'list' : 'map'
  const directory = useMemo(() => mapHash(filter), [filter])

  return {
    // Unified workspace state
    filter,
    updateFilter,
    resetFilter,
    unavailable,
    matched,
    workspaceRows,
    counts: projected.counts,
    byArea: projected.byArea,
    coarser: projected.coarser,
    pos,
    chosen,
    activeFilterCount: countActiveFilters(filter),

    // Live Map <-> Table sync
    hoveredRowId,
    setHoveredRowId,
    hoveredArea,
    setHoveredArea,

    // Unified Detail Sheet & drill-down stack
    detail,
    detailStack,
    openDetail,
    closeDetail,
    popDetail,
    setDetailTab,

    // Overlays
    overlay,
    setOverlay,

    // Personal blacklist & toast notifications
    entries,
    selected,
    writable,
    notify,
    notice,
    add,
    toggle,
    remove,
    edit,
    block,
    unblock,
    addCustom,
    editNote,
    removeEntry: remove,
    mergeBackup: add,

    // Backward-compatible navigation aliases
    page,
    focus,
    depth: detailStack.length,
    directory,
    homeVersion,
    go,
    open,
    close,
    filterDirectory,
    showMap,
    showHealth,
    closeHealth,
  }
}

export type AppState = ReturnType<typeof useAppState>

export const StateContext = createContext<AppState | null>(null)

export function useApp() {
  const value = useContext(StateContext)
  if (!value) throw new Error('Missing application context')
  return value
}
