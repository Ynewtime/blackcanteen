import type { AtlasItem } from '../atlas.ts'
import { isSampleLink, noticeRole } from '../data/schema.ts'
import { adviceFor } from './advice.ts'
import { catalogDate } from '../data/index.ts'
import { assessment, gradeHint } from './impact.ts'
import { degrees, grades } from './profiles.ts'
import { references, type ReferenceId } from './references.ts'
import { basisDescription, comparison } from './assays.ts'

// A public, flat export. A trade with no traceable lot never produces an
// analyte row, even when its supplier also appears in the inspection data.
export function projectRows(rows:readonly AtlasItem[]) {
  const header=['样品记录编号','抽样编号','商品','商标','记录时间及口径','通报上游','受检单位','原文项目','简明项目',
    '检验结果','标准要求','明示要求','判定说明','与所列上限比较（不代表危害程度）','样品影响等级（本站科普）',
    '本项影响等级（本站科普）','可能影响','影响程度（视暴露条件而定）','适用条件与说明','科普来源','科普原文',
    '通报日期','发布机构','抽检原文','附件和补充来源','原文定位','提示','资料整理日期','上游角色','特定情形提示','多份检验结果说明']
  const result=[header]
  for (const {id,link,supplier,orders} of rows) {
    if (!link || !isSampleLink(link)) continue
    const {primary,items}=assessment(link)
    const [source,...more]=link.sources
    for (const i of items) {
      const [project,value='',standard='',label='']=i.assay
      result.push([id,link.sampleId??'',link.item,link.mark??'',link.period,supplier.fullName,link.target.fullName||link.target.name,
        project,i.name,value,standard,label,basisDescription(i.assay),comparison(i.assay),grades[primary.grade],grades[i.grade],
        i.effect,degrees[i.degree],i.detail,i.refs.map(k=>references[k].title).join(' / '),
        i.refs.map(k=>references[k].url).join(' '),source.date,source.publisher,source.url,more.map(s=>s.url).join(' '),link.locator??'',
        gradeHint+' 实测等空白表示未收录或不适用，不能据此推断未检出。',catalogDate,
        noticeRole(supplier,link) || (orders.length?'供应商':'通报上游'),adviceFor(i)?.text??'',i.readingNote])
    }
  }
  return result
}

export function sourceRows(rows:readonly AtlasItem[]) {
  const names=new Map<ReferenceId,Set<string>>()
  for (const {link} of rows) if (link && isSampleLink(link)) {
    for (const item of assessment(link).items) {
      for (const ref of item.refs) {
        if (!names.has(ref)) names.set(ref,new Set())
        names.get(ref)!.add(item.name)
      }
    }
  }
  return [['科普来源','原文','用途','引用此资料的项目','整理日期'],
    ...(Object.keys(references) as ReferenceId[]).map(key=>[
      references[key].title,references[key].url,
      names.has(key)?'项目与适用条件说明':'就医与消费提示',[...names.get(key)??[]].sort().join('、'),catalogDate,
    ])]
}
