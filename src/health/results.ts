import type { Assay } from './assays.ts'

// Explain an already-published result. Keep n, c, m and M case-sensitive.
// Never average counts, infer a value for "<", convert units or recalculate
// the regulator's verdict. An unusual source format falls back to the table.
const unitPattern=/CFU\/(?:250mL|mL|g)/g
const generic='通报按多份结果综合判定。不能把平均数和单一限值比较。'

function countValue(text:string) {
  const plain=/^\d+(?:\.\d+)?$/.test(text)
  const exp=/^(?:(\d+(?:\.\d+)?)[×x])?10([⁰¹²³⁴⁵⁶⁷⁸⁹])$/.exec(text)
  // Parse a decimal exponent as one literal, so e.g. 4.1 × 10² stays exactly 410.
  const value=plain ? Number(text) : exp ? Number((exp[1]??'1')+'e'+'⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(exp[2])) : NaN
  return Number.isSafeInteger(value) && value>=0 ? value : NaN
}

export function samplingNote([,reading,requirement]:Assay) {
  if (!requirement || !/n\s*=\s*\d/.test(requirement)) return ''
  if (!reading) return generic
  const results=reading.split(/[;；,，、]/).map((s,i)=>s.replace(new RegExp('^n'+'₁₂₃₄₅'[i]+'='),''))
  const plan=requirement.replace(/[；;，]/g,',').replace(/CFU\/g\.M=/,'CFU/g,M=')
  const rule=/^n=(\d+),c=(\d+),m=([^,]+)(?:,M=([^,]+))?$/.exec(plan)
  if (!rule) return generic
  const n=Number(rule[1]),c=Number(rule[2])
  if (results.length!==n || c>=n) return generic
  if (c===0 && /^0(?:\/25g)?$/.test(rule[3]) && !rule[4] && results.every(v=>v==='检出'||v==='未检出')) {
    const positive=results.filter(v=>v==='检出').length
    return positive ? n+' 份中有 '+positive+' 份检出，要求全部未检出。' : generic
  }
  const units=[...new Set((reading+' '+requirement).match(unitPattern))]
  if (units.length!==1) return generic
  const unit=units[0]
  const m=countValue(rule[3].replace(unit,''))
  const M=rule[4] ? countValue(rule[4].replace(unit,'')) : undefined
  if (!Number.isFinite(m) || (M!==undefined && !(M>m)) || (c>0 && M===undefined)) return generic
  const howMany=(nAbove:number)=>n===nAbove?n+' 份均':n+' 份中有 '+nAbove+' 份'
  let above=0,beyond=0
  for (const v of results) {
    if (m===0 && c===0 && v.replace(unit,'')==='未检出') continue
    const below=/^[<＜]/.test(v)
    const x=countValue(v.replace(unit,'').replace(/^[<＜]/,''))
    if (!Number.isFinite(x) || (below && x>m)) return generic
    if (!below && x>m) above++
    if (M!==undefined && !below && x>M) beyond++
  }
  const limit=(value:number)=>value.toLocaleString('zh-CN')+' '+unit
  if (beyond && M!==undefined) return howMany(beyond)+'高于单份上限 '+limit(M)+'，按表中要求，任何一份都不能高于该值。'
  if (above>0 && m===0 && c===0) return howMany(above)+'检出该菌，表中要求每份的计数为 '+limit(0)+'。'
  if (above>c) return howMany(above)+'超过 '+limit(m)+'，'+(c?'最多允许 '+c+' 份超过该值。':'要求每份都不超过该值。')
  return generic
}
