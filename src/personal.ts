import { entities, isRetired, normalized } from './catalog.ts'
import type { Subject } from './data/schema.ts'

export const storageKey = 'blackcanteen:blocklist:v1'
export const backupFormat = 'blackcanteen/v1'
export const maxEntries = 2000
export const maxBytes = 2_000_000

export type Entry = {
  id: string
  name: string
  note: string
  createdAt: string
}

export function newEntry(item: Subject, note = ''): Entry {
  return { id: item.id, name: item.name, note: note.trim(), createdAt: new Date().toISOString() }
}

/** Backups never supply URLs, public records, or editable names for known companies. */
export function readEntries(raw: unknown): Entry[] {
  if (!Array.isArray(raw) || raw.length > maxEntries) throw Error('清单格式或数量不正确')
  const ids = new Set<string>()
  return raw.map(item => {
    if (!item || typeof item !== 'object' ||
      typeof item.id !== 'string' || ids.has(item.id) ||
      (!entities.has(item.id) && !isRetired(item.id) && !/^manual-[a-z0-9-]{6,64}$/.test(item.id)) ||
      typeof item.name !== 'string' || !normalized(item.name) || item.name.length > 60 ||
      typeof item.note !== 'string' || item.note.length > 240 ||
      typeof item.createdAt !== 'string' || !/^\d{4}-\d\d-\d\dT/.test(item.createdAt) ||
      !Number.isFinite(Date.parse(item.createdAt))) {
      throw Error('清单中有无效或重复的条目')
    }
    ids.add(item.id)
    return {
      id: item.id, name: entities.get(item.id)?.name ?? item.name.trim(),
      note: item.note.trim(), createdAt: new Date(item.createdAt).toISOString(),
    }
  })
}

export function additions(current: Entry[], incoming: Entry[]): Entry[] {
  const ids = new Set(current.map(e => e.id))
  const manualNames = new Set(current.filter(e => !entities.has(e.id)).map(e => normalized(e.name)))
  const fresh = incoming.filter(item => {
    if (ids.has(item.id)) return false
    ids.add(item.id)
    if (entities.has(item.id)) return true
    const name = normalized(item.name)
    if (manualNames.has(name)) return false
    manualNames.add(name)
    return true
  })
  if (current.length + fresh.length > maxEntries) throw Error('已超过本地清单容量上限')
  return fresh
}

export function readBackup(raw: string) {
  const parsed: unknown = JSON.parse(raw)
  if (!parsed || typeof parsed !== 'object' || !('format' in parsed) ||
      parsed.format !== backupFormat || !('entries' in parsed)) {
    throw Error('请选择黑食堂导出的 JSON 文件')
  }
  return readEntries(parsed.entries)
}

export function downloadBackup(entries: Entry[]) {
  const json = JSON.stringify({ format: backupFormat, entries }, null, 2)
  const href = URL.createObjectURL(new Blob([json], { type: 'application/json;charset=utf-8' }))
  const anchor = document.createElement('a')
  anchor.href = href
  anchor.download = '黑食堂-个人黑名单-' + new Date().toISOString().slice(0, 10) + '.json'
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(href), 1500)
}

export function loadEntries(): { entries: Entry[], writable: boolean } {
  try {
    const raw = localStorage.getItem(storageKey)
    return { entries: raw ? readEntries(JSON.parse(raw)) : [], writable: true }
  } catch {
    return { entries: [], writable: false }
  }
}
