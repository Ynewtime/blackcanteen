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

// A limit is a regulatory comparator, not an individual dose. Keep decimal
// arithmetic exact until formatting; never derive the percentage from rounded "times".
function decimal(s: string) {
  const [integer, fraction = ''] = s.split('.')
  return { value: BigInt(integer + fraction), scale: 10n ** BigInt(fraction.length) }
}

function format(n: bigint, d: bigint, scale = 10000n) {
  const scaled = (n * scale + d / 2n) / d
  const fraction = (scaled % scale).toString().padStart(scale.toString().length - 1, '0').replace(/0+$/, '')
  return String(scaled / scale) + (fraction ? '.' + fraction : '')
}

export function excess([, reading, standard, label, basis]: Assay) {
  const skip = (reason: string) => ({ ratio: '', percent: '', multiple: '', text: '', reason })
  if (!reading) return skip('未收录结果')
  if (label || basis) return skip('涉及产品明示，分别核对')
  if (!standard) return skip('未列可比上限')
  if (/n\s*=/.test(standard)) return skip('多份抽样方案')
  if (/不得|禁用|未检出/.test(standard)) return skip('禁限用或定性判定')
  // U+00B5 and U+03BC denote the same micro prefix. Do not convert between units.
  const parse = (s: string) => /^(\d{1,24}(?:\.\d{1,24})?)((?:[mμ]?g)\/(?:kg|g|L|mL|100g|100mL))$/.exec(s.replaceAll('µ', 'μ'))
  const a = parse(reading)
  const b = standard.startsWith('≤') && parse(standard.slice(1))
  if (!a || !b || a[2] !== b[2]) return skip('非单一同单位浓度及上限')
  const x = decimal(a[1]), y = decimal(b[1])
  const n = x.value * y.scale, d = y.value * x.scale
  if (!d || n <= d) return skip('上限非正或未高于该值')
  const ratio = format(n, d), percent = format((n - d) * 100n, d)
  if (ratio === '1' || percent === '0') return skip('差值小于显示精度')
  const scale = format(n, d, 100n) === '1' ? 10000n : 100n
  const above = (n - d) * 100n
  const approx = (amount: bigint) => amount * scale % d ? '约' : ''
  const displayed = format(n, d, scale)
  const multiple = (approx(n) ? '≈' : '') + displayed
  const text = '实测' + approx(n) + '为上限的 ' + displayed
    + ' 倍，高出' + approx(above) + ' ' + format(above, d, scale) + '%'
  return { ratio, percent, multiple, text, reason: '' }
}

export function comparison(a: Assay) {
  return excess(a).text
}
