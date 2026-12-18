import table from '../data/assays.json' with { type: 'json' }
import type { Link } from '../data/schema.ts'

// The regulator sometimes publishes three values: the result, the national
// standard and the label claim. A breach of one does not imply the other.
export type Basis = 'within' | 'claim' | 'standard' | 'both'
export type Assay = readonly [project:string, reading?:string, standard?:string, label?:string, basis?:Basis]
const assays = table as unknown as Record<string, readonly Assay[]>
export const basisText: Record<Basis,string> = {
  within:'实测值在所列数值范围内，与产品明示要求不符',
  claim:'与产品明示要求不符',
  standard:'不符合标准要求',
  both:'不符合标准及产品明示要求',
}

export function basisDescription(assay:Assay) {
  if (!assay[4]) return ''
  if (assay[4]==='within' && assay[2]?.includes('标示值')) {
    return '实测值在规定范围内，但低于标签标示量的 80%'
  }
  return basisText[assay[4]]
}

export function sampleKey(l:Link) {
  return l.rowId || [l.target.id,l.eventDate,l.item].join('|')
}

export function assaysFor(l:Link):readonly Assay[] {
  const key=sampleKey(l)
  if (Object.hasOwn(assays,key)) return assays[key]
  // Some case notices name the finding without giving the laboratory data.
  return (l.issue || '项目未披露').split('、').map(name=>[name])
}

export const labelOnly = (basis?:Basis) => basis === 'within' || basis === 'claim'

export function assayVerdict(rowId:string, issue:string) {
  if (assays[rowId]?.every(r=>labelOnly(r[4]))) return issue + '与明示要求不符'
  if (/未披露|未列明/.test(issue)) return '抽检不合格（' + issue + '）'
  return issue.startsWith('检出') ? issue+'，判定不合格' : issue+'不合格'
}

// Only compare a single measurement against a simple upper limit, same unit.
// No conversions, rounded-down 1.00, percentages, label claims, sampling plans,
// detection limits, minima, ranges or interpretation as medical thresholds.
export function comparison(a:Assay):string {
  if (!a[1] || !a[2] || a[3] || a[4]) return ''
  const plain = /^(\d+(?:\.\d+)?)((?:[mμ]?g)\/(?:kg|g|L|mL|100g|100mL))$/
  const value=a[1].match(plain)
  const max=a[2].startsWith('≤') && a[2].slice(1).match(plain)
  if (!value || !max || value[2]!==max[2] || !Number(max[1])) return ''
  const ratio=Number(value[1])/Number(max[1])
  if (!Number.isFinite(ratio) || ratio<=1) return ''
  const rounded=Number(ratio.toFixed(2))
  return rounded>1 ? '实测约为所列上限的 ' + rounded + ' 倍' : ''
}
