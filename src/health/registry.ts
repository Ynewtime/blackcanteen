import { atlasItems, mapHash, type AtlasItem } from '../atlas.ts'
import { isSampleLink, type Link } from '../data/schema.ts'
import { assaysFor, sampleKey } from './assays.ts'

export type Sample = AtlasItem & {link:Link}
let lookup: {byKey:Map<string,Sample>; byId:Map<string,Sample>} | undefined
function samples() {
  if (lookup) return lookup
  const rows=atlasItems().filter((r):r is Sample=>!!r.link && isSampleLink(r.link))
  return lookup={byId:new Map(rows.map(r=>[r.id,r])),byKey:new Map(rows.map(r=>[sampleKey(r.link),r]))}
}
export const sampleOf = (link:Link) => samples().byKey.get(sampleKey(link))!
export const healthPath = '#/health/'
export function healthHash(sample:Sample,project?:string,care=false) {
  const query=new URLSearchParams()
  if (project && assaysFor(sample.link).some(a=>a[0]===project)) query.set('project',project)
  if (care) query.set('care','1')
  return healthPath+sample.id+(query.size?'?'+query.toString():'')
}

export function readCare(hash:string) {
  const values=new URLSearchParams(hash.split('?')[1] ?? '').getAll('care')
  return values.length===1 && values[0]==='1'
}
export const sampleMap = (sample:Sample) => mapHash({row:sample.id})
export const readSample = (hash:string) => hash.startsWith(healthPath) ? samples().byId.get(hash.slice(healthPath.length).split('?')[0]) : undefined

export function readProject(hash:string,sample:Sample) {
  const value=new URLSearchParams(hash.split('?')[1] ?? '').get('project')
  return assaysFor(sample.link).find(a=>a[0]===value)?.[0]
}
