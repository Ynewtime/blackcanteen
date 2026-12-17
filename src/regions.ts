import type { Place } from './data/schema.ts'

export type Scope = 'partner' | 'supplier'
export type Region = { scope: Scope; key: string }
export const defaultRegion: Region = { scope: 'partner', key: '' }

export const collator = new Intl.Collator('zh-Hans-CN-u-co-pinyin', { numeric: true })
export const byName = (a: string, b: string) => collator.compare(a, b)

export function placePath(place?: Place) {
  return place ? [...new Set([place.province, place.city, place.district].filter(Boolean))] : []
}

export function placeName(place?: Place, compact = false) {
  const parts = placePath(place)
  return (compact ? parts.slice(-2) : parts).join(' · ')
}

export function inRegion(place: Place | undefined, key: string) {
  if (!key) return true
  const path = placePath(place).join('/')
  return path === key || path.startsWith(key + '/')
}

export function regionLabel(region: Region) {
  if (!region.key) return '全部地区'
  const pieces = region.key.split('/')
  return (region.scope === 'partner' ? '商户 · ' : '供应商 · ') + pieces.slice(-2).join(' · ')
}

export type RegionNode = {
  key: string
  name: string
  count: number
  children: RegionNode[]
}

// Each entity votes once, independently of its number of samples or suppliers.
export function regionTree(subjects: Iterable<{ place?: Place }>) {
  const root: RegionNode = { key: '', name: '全国', count: 0, children: [] }
  for (const subject of subjects) {
    let node = root
    for (const name of placePath(subject.place)) {
      let part = node.children.find(n => n.name === name)
      if (!part) {
        part = { key: [node.key, name].filter(Boolean).join('/'), name, count: 0, children: [] }
        node.children.push(part)
      }
      node = part
      node.count++
    }
    if (subject.place) root.count++
  }
  function sort(n: RegionNode) {
    n.children.sort((a, b) => byName(a.name, b.name))
    n.children.forEach(sort)
  }
  sort(root)
  return root
}
