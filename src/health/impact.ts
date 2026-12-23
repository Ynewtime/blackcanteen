import { isSampleLink, type Link } from '../data/schema.ts'
import { assaysFor, basisDescription, labelOnly, sampleKey, type Assay } from './assays.ts'
import { degrees, gradeKeys, grades, profileFor, projectName, type Grade, type Profile } from './profiles.ts'
import { samplingNote } from './results.ts'
import { references, type ReferenceId } from './references.ts'

export type Impact = Profile & { assay:Assay; name:string; readingNote:string }
export type Assessment = { primary:Impact; items:Impact[]; terms:string[] }
const summaries = new WeakMap<Link,Assessment>()

// Compact headings do not change the analyte, result, or unit in the detail.
function shortName(a:Assay) {
  const name=projectName(a[0])
  if (labelOnly(a[4])) return name + '与明示不符'
  if (name==='标签' && a[1]?.includes('未标示')) return a[1].includes('阿斯巴甜') ? '漏标阿斯巴甜' : '配料表漏标'
  if (name.startsWith('相同色泽着色剂混合')) return '同色着色剂混用比例'
  if (name.startsWith('防腐剂混合')) return '防腐剂混用比例'
  if (name==='相关项目') return '未列明检验项目'
  if (name==='农药残留') return '农药种类未披露'
  return name
}

export function assessment(link:Link):Assessment {
  const found=summaries.get(link)
  if (found) return found
  const items=assaysFor(link).map((assay):Impact=>{
    const profile=profileFor(assay)
    const readingNote=samplingNote(assay)
    const refs:ReferenceId[]=[...profile.refs]
    if (readingNote) {
      refs.push('microPlan')
      if (['菌落总数','大肠菌群'].includes(projectName(assay[0]))) refs.push('microExample')
    }
    return {...profile,assay,name:shortName(assay),readingNote,refs}
  })
  // Preserve notice order for equal grades and original order in CSV.
  const primary=items.reduce((best,i)=>gradeKeys.indexOf(i.grade)<gradeKeys.indexOf(best.grade)?i:best)
  const terms=items.flatMap(({assay:a,name})=>[a[0],name,...(a[0]==='标签'&&a[1]?[a[1]]:[])])
  const value={primary,items,terms}
  summaries.set(link,value)
  return value
}

export function matchesGrade(l:Link|undefined,g?:Grade|'') {
  return !g || (!!l && isSampleLink(l) && assessment(l).primary.grade===g)
}

export const gradeOptions = [{value:'' as const,label:'全部影响等级'},...gradeKeys.map(value=>({value,label:grades[value]}))]
export const gradeHint='等级按检验项目和不合格原因划分。多项取最需关注的一项。本站科普提示不代表官方评级、患病概率或企业评价。'
export const impactHeaders=['样品影响等级（本站科普）','逐项影响与适用条件（非诊断）','检验结果与判定依据','健康科普来源']
export function impactFields(samples:readonly Link[],showBatch=false) {
  const tested = samples.filter(isSampleLink)
  if (!tested.length) return impactHeaders.map(()=>'')
  const rows=tested.map(l=>{
    const {primary,items}=assessment(l)
    const prefix=showBatch || samples.length>1 ? [l.item,l.period,l.sampleId||l.locator||sampleKey(l)].join(' · ')+' → ' : ''
    return [
      grades[primary.grade],
      items.map(i=>i.assay[0]+' · '+grades[i.grade]+' · '+i.effect+'。影响程度为「'+degrees[i.degree]+'」。'+i.detail).join(' / '),
      items.map(({assay,readingNote})=>[assay[0],
        assay[1]?'实测或检验结果 '+assay[1]:'未收录实测值',assay[2]&&'标准 '+assay[2],assay[3]&&'明示 '+assay[3],basisDescription(assay),readingNote,
      ].filter(Boolean).join(' · ')).join(' / '),
      items.map(i=>i.assay[0]+' · '+(i.refs.map(r=>references[r].url).join(' ')||'依据该样品通报')).join(' / '),
    ].map(s=>prefix+s)
  })
  return impactHeaders.map((_,i)=>rows.map(row=>row[i]).join(' | '))
}
