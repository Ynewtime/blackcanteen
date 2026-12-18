import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { index, outlets, type Focus, type Outlet } from './catalog.ts'
import { healthHash, healthPath, readCare, readProject, readSample, sampleMap, sampleOf, type Sample } from './health/registry.ts'
import type { Link, Subject, Supplier } from './data/schema.ts'
import { additions, loadEntries, newEntry, storageKey, type Entry } from './personal.ts'
import { parseView } from './viewLink.ts'
import { directoryHash, type DirectoryFilter } from './downstream.ts'

export type Page = 'home' | 'events' | 'list' | 'downstream' | 'map'
type Route = { page: Page; focus?: Focus; depth: number; unavailable?: boolean; directory?: string }
export type Overlay =
  | { type: 'about'; grades?:boolean }
  | { type: 'health'; sample: Sample; project?: string }
  | { type: 'batch'; supplier: Supplier }
  | { type: 'selection'; partners: Outlet[] }
  | { type: 'import'; items: Entry[] }
  | { type: 'edit'; entry: Entry }
  | { type: 'add'; value?: string }

type Notice = { message: string; undo?: () => void }

function readRoute(): Route {
  if (location.hash.startsWith(healthPath)) {
    const sample=readSample(location.hash)
    return sample ? {page:'map',depth:0,directory:sampleMap(sample)} : {page:'home',depth:0,unavailable:true}
  }
  const [base, side, id, date] = location.hash.replace(/^#\/?/, '').split('/')
  if (base.startsWith('map?') || (base === 'map' && !side)) {
    return { page: 'map', depth: 0, directory: location.hash }
  }
  if (base.startsWith('downstream?') || (base === 'downstream' && !side)) {
    return { page: 'downstream', depth: 0, directory: location.hash }
  }
  const page = base === 'events' || base === 'list' || base === 'downstream' || base === 'map' ? base : 'home'
  if (location.hash.startsWith('#/home?')) {
    return { page, depth: 0, unavailable: parseView(location.hash).unavailable }
  }
  if (side === 'supplier' || side === 'partner') {
    const valid = side === 'supplier'
      ? index.get(id)?.events.some(e => !date || e.date === date)
      : outlets.has(id) && !date
    if (!valid) return { page, depth: 0, unavailable: true }
    return { page, focus: { side, id, date, sample:history.state?.sample }, depth: history.state?.traceDepth ?? 0,
      directory: page === 'downstream' || page === 'map' ? history.state?.directory : undefined }
  }
  return { page, depth: 0 }
}

function useNavigation() {
  const [route, setRoute] = useState(readRoute)
  const [overlay, setOverlay] = useState<Overlay>()
  const [homeVersion, refreshHome] = useState(0)
  const lastView = useRef(location.hash.startsWith('#/home?') ? location.hash : '')
  useEffect(() => {
    const handlePop = () => {
      const sample=readSample(location.hash)
      if (sample) {
        const project=readProject(location.hash,sample)
        const care=readCare(location.hash)
        // A shared link opens with just this sample selected on the map.
        // In-app navigation keeps the current search, drawer and scroll position.
        if (!history.state?.health) {
          history.replaceState({},'',sampleMap(sample))
          history.pushState({health:true},'',healthHash(sample,project,care))
          setRoute({page:'map',depth:0,directory:sampleMap(sample)})
        }
        setOverlay({type:'health',sample,project})
        return
      }
      const next = readRoute()
      if (next.page === 'home' && !next.focus) {
        const view = location.hash.startsWith('#/home?') ? location.hash : ''
        if (view !== lastView.current) refreshHome(v => v + 1)
        lastView.current = view
      }
      if (next.focus && next.depth === 0) {
        // Normalize a pasted detail URL into the same back stack as an in-app visit.
        const detailHash = location.hash
        history.replaceState({}, '', '#/' + next.page)
        history.pushState({ traceDepth: 1 }, '', detailHash)
        next.depth = 1
      }
      setRoute(next)
      setOverlay(undefined)
    }
    handlePop()
    window.addEventListener('popstate', handlePop)
    return () => window.removeEventListener('popstate', handlePop)
  }, [])
  const showHealth = useCallback((link:Link,project?:string) => {
    const sample=sampleOf(link)
    if (!sample) return
    history.pushState({health:true},'',healthHash(sample,project))
    setOverlay({type:'health',sample,project})
  },[])
  const closeHealth = useCallback(()=>{
    if (history.state?.health) history.back()
    else setOverlay(undefined)
  },[])
  const go = useCallback((page: Page, fields?: Partial<DirectoryFilter>) => {
    const url = page === 'downstream' ? directoryHash(fields) : '#/' + page
    const returnToList = fields?.view === 'reviews' && /^#\/downstream(?:\?|$)/.test(location.hash)
    if (url !== location.hash) history.pushState(returnToList ? {returnToList:true} : {}, '', url)
    else if (page === 'home') history.replaceState({}, '', url)
    setOverlay(undefined)
    setRoute({ page, depth: 0, directory: page === 'downstream' || page === 'map' ? url : undefined })
    if (page === 'home') {
      lastView.current = ''
      refreshHome(v => v + 1)
    }
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [])
  const showMap = useCallback((directory: string, push=false) => {
    if (directory !== location.hash) {
      if (push) history.pushState({}, '', directory)
      else history.replaceState({}, '', directory)
    }
    setOverlay(undefined)
    setRoute({page:'map',depth:0,directory})
  }, [])
  const filterDirectory = useCallback((fields: Partial<DirectoryFilter>) => {
    const directory = directoryHash(fields)
    history.replaceState(history.state, '', directory)
    setRoute({ page: 'downstream', depth: 0, directory })
  }, [])
  const open = useCallback((focus: Focus) => {
    const { side, id, date } = focus
    const hash = '#/' + [route.page, side, id, date].filter(Boolean).join('/')
    if (hash === location.hash) return
    // Changing the selected incident is an in-place edit of the current profile.
    const editing = route.focus?.side === side && route.focus.id === id
    const depth = editing ? route.depth : route.depth + 1
    const state = { ...history.state, traceDepth: depth, directory: route.directory, sample:focus.sample }
    if (editing) history.replaceState(state, '', hash)
    else history.pushState(state, '', hash)
    setOverlay(undefined)
    setRoute({ page: route.page, directory: route.directory, focus, depth })
  }, [route])
  const close = useCallback((one = false) => {
    if (route.depth > 0) {
      history.go(one ? -1 : -route.depth)
    } else {
      history.replaceState({}, '', '#/' + route.page)
      setRoute({ page: route.page, depth: 0 })
    }
  }, [route])

  return { ...route, overlay, setOverlay, go, open, close, homeVersion, filterDirectory, showMap, showHealth, closeHealth }
}

export function useAppState() {
  const navigation = useNavigation()
  const [notice, setNotice] = useState<Notice>()
  const [personal, setPersonal] = useState(loadEntries)
  const { entries, writable } = personal
  const stateRef = useRef(personal)
  const selected = useMemo(() => new Set(entries.map(e => e.id)), [entries])
  const notify = useCallback((message: string, undo?: () => void) => {
    setNotice({ message, undo })
  }, [])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(undefined), notice.undo ? 5000 : 3000)
    return () => clearTimeout(timer)
  }, [notice])

  useLayoutEffect(() => {
    function sync() {
      // Never discard a list kept in memory after a write was denied.
      if (!stateRef.current.writable) return
      const result = loadEntries()
      if (result.writable && JSON.stringify(result.entries) === JSON.stringify(stateRef.current.entries)) return
      stateRef.current = result
      setPersonal(result)
      setNotice(undefined)
    }
    function onChange(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) sync()
    }
    window.addEventListener('storage', onChange)
    window.addEventListener('pageshow', sync)
    // Another page may have committed between our initial render and subscription.
    sync()
    return () => {
      window.removeEventListener('storage', onChange)
      window.removeEventListener('pageshow', sync)
    }
  }, [])

  // Do not overwrite a malformed list. Keep a working copy this session if storage is denied.
  function commit(next: Entry[]) {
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
  }

  function replace(next: Entry[], message: string) {
    const previous = stateRef.current.entries
    const saved = commit(next)
    notify(saved ? message : message + '（仅本次有效）', () => {
      commit(previous)
      notify('已撤销')
    })
  }

  function add(items: Entry[]) {
    try {
      const previous = stateRef.current.entries
      const fresh = additions(previous, items)
      if (!fresh.length) {
        notify('这些条目已在你的黑名单中')
        return
      }
      replace([...fresh, ...previous], fresh.length > 1 ?
        '已将 ' + fresh.length + ' 项加入黑名单' : '已拉黑「' + fresh[0].name + '」')
      return true
    } catch {
      notify('条目数量超过上限，请先整理黑名单')
    }
  }

  function remove(item: Subject) {
    replace(stateRef.current.entries.filter(e => e.id !== item.id), '已将「' + item.name + '」移出黑名单')
  }

  function toggle(subject: Subject) {
    if (stateRef.current.entries.some(e => e.id === subject.id)) remove(subject)
    else add([newEntry(subject)])
  }

  function edit(item: Entry) {
    const updated = stateRef.current.entries.map(e => e.id === item.id ? item : e)
    replace(updated, '已保存修改')
  }

  return { ...navigation, entries, selected, writable, notify, notice, add, toggle, remove, edit }
}

export const StateContext = createContext<ReturnType<typeof useAppState> | null>(null)
export function useApp() {
  const value = useContext(StateContext)
  if (!value) throw new Error('Missing application context')
  return value
}
