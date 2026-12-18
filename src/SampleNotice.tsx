import { ExternalLink, ClipboardList } from 'lucide-react'
import { dotDate } from './catalog.ts'
import type { Relation } from './downstream.ts'
import { sampleContext } from './sampleContext.ts'

export function SampleNotice({row}: {row:Relation}) {
  const { supplier } = row
  const { sample, title, unit, role, examples } = sampleContext(row)
  const origins = [...new Map(examples.map(l=>[l.sources[0].url, l.sources[0]])).values()]
  const sheet = sample.sources.find(s=>/\.xlsx?$/i.test(s.url))
  const mark = sample.mark?.replace(/和图形$/, '')
  const dates = [...new Set(examples.map(s => s.period))]
  const sampleLabel = role === 'unlinked' ? '上游收录原因' : '对应抽检'
  const maker = supplier.labelledProducer || sample.origin==='label' ? '标称生产商' : '关联上游'
  return <section className={'inspection-note ' + role} aria-label={sampleLabel}>
    <div className="inspection-heading">
      <span><ClipboardList size={15}/>{sampleLabel}</span>
      {origins.map(origin=><a key={origin.url} href={origin.url} target="_blank" rel="noopener noreferrer" title={origin.title}>
        {origin.publisher.split('（')[0]} · {dotDate(origin.date)}<ExternalLink size={13}/>
      </a>)}
    </div>
    <strong>{mark && <span className="sample-brand">「{mark}」</span>}{title}</strong>
    <div className="inspection-line">
      <span>{maker} <b>{supplier.name}</b></span>
      <span>受检单位 <b>{unit}</b></span>
      <span>{dates.join('、')}</span>
      {sheet && sample.locator && <a href={sheet.url} target="_blank" rel="noopener noreferrer" title={sample.sampleId || sheet.title}>
        {sample.locator}<ExternalLink size={12}/>
      </a>}
    </div>
  </section>
}

export function Connection({row,reverse}: {row:Relation; reverse?:boolean}) {
  const { role, titleText, text } = sampleContext(row)
  return <section className={'connection-note ' + role} aria-label="与不合格样品的关系">
    <strong>{reverse ? titleText.replace('该单位','下游单位') : titleText}</strong>
    <p>{text}</p>
  </section>
}
