import { noticeRole } from '../data/schema.ts'
import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react'
import { Activity, ArrowLeft, ChevronDown, ChevronRight, CircleHelp, ClipboardCheck, ExternalLink, FileText, HeartPulse, Info, Link2, MapPinned, PhoneCall, ShieldQuestion } from 'lucide-react'
import { dotDate, distinct, normalized } from '../catalog.ts'
import type { Link } from '../data/schema.ts'
import { useApp } from '../state.ts'
import { Modal, SelectControl } from '../ui.tsx'
import { basisDescription, comparison } from './assays.ts'
import { PeerReadings } from './PeerReadings.tsx'
import { adviceFor } from './advice.ts'
import { assessment, gradeHint, gradeOptions, type Impact } from './impact.ts'
import { degrees, gradeKeys, gradeNotes, grades, type Grade } from './profiles.ts'
import { references, type ReferenceId } from './references.ts'
import { healthHash, readCare, sampleMap, type Sample } from './registry.ts'

export function GradeTag({grade}:{grade:Grade}) {
  return <span className={'grade-tag grade-'+grade}>{grades[grade]}</span>
}
export function GradeFilter({value='',onChange}:{value?:Grade|'';onChange:(g:Grade|'')=>void}) {
  return <SelectControl label="健康影响等级" icon={HeartPulse} value={value} options={[{value:'' as const,label:'健康影响'},...gradeOptions.slice(1)]} onChange={onChange}/>
}
export function GradeGuide() {
  return <details className="grade-guide">
    <summary><CircleHelp size={15}/>影响等级怎么分？<ChevronDown size={15}/></summary>
    <GradeKey />
  </details>
}
export function GradeKey() {
  return <>
    <p>{gradeHint} 详情中的「影响程度」说明已知条件下可能出现的后果。</p>
    {gradeKeys.map(grade=><div key={grade}><GradeTag grade={grade}/><span>{gradeNotes[grade]}</span></div>)}
    <p>实测为上限的 1.1 倍，表示高出 10%。同一项目的超限幅度可能不同，等级不会按倍数升降。实际影响还取决于摄入量、频率、体重和个人敏感性。</p>
  </>
}

// Point to a matching secondary test without changing a sample's overall grade.
export const HealthSearch=createContext('')
export function useMatchedItem(link?:Link) {
  const query=useContext(HealthSearch)
  if (!link || !query.trim()) return
  const {primary,items}=assessment(link)
  if (items.length<2) return
  const terms=query.trim().split(/\s+/).map(normalized).filter(Boolean)
  const hit=(i:Impact)=>terms.some(q=>normalized(i.name+' '+i.assay[0]).includes(q))
  return hit(primary)?undefined:items.find(hit)
}
export function Project({link}:{link:Link}) {
  const {primary,items}=assessment(link)
  const match=useMatchedItem(link)
  return <>{primary.name}{match && <>、<mark className="project-hit">{match.name}</mark></>}
    {items.length>(match?2:1) && <span className="project-more">等 {items.length} 项</span>}</>
}
export function FindingTitle({link}:{link:Link}) {
  return <span className="finding-title"><span>{link.item.split(' · ')[0]}</span><span className="project-name"><Project link={link}/></span></span>
}

type TriggerProps={link:Link; variant?:'card'|'inline'|'compact'}
export function ImpactButton({link,variant='inline'}:TriggerProps) {
  const {showHealth}=useApp()
  const {primary}=assessment(link)
  const match=useMatchedItem(link)
  const full=variant==='card'
  return <button type="button" className={'impact-open impact-'+variant+' grade-'+primary.grade}
    aria-haspopup="dialog"
    title={full ? primary.name+' · '+primary.effect+'。点击查看检验结果与食用建议' : '查看健康影响、检验结果与食用建议'} onClick={e=>{e.stopPropagation();showHealth(link,match?.assay[0])}}>
    {full && <span className="impact-project"><FindingTitle link={link}/></span>}
    <span className="impact-line">
      <GradeTag grade={primary.grade}/>
      {full ? <span className="impact-caption" aria-hidden="true">{match && <b className="for-project">首项 · </b>}{primary.headline}</span>
        : variant==='compact' ? <span><Project link={link}/></span>
        : <span>{match && <b className="for-project">{primary.name} · </b>}{primary.effect}</span>}
      <ChevronRight size={15}/>
    </span>
    <span className="sr-only">{full && '，'+(match?primary.name+'，':'')+primary.effect}，查看{full ? '该样品' : link.item}的健康影响及实测结果{variant==='inline' && <>，{match?'匹配'+match.name:primary.name}</>}</span>
  </button>
}

const external={target:'_blank',rel:'noopener noreferrer',referrerPolicy:'no-referrer'} as const
function Citations({refs}:{refs:readonly ReferenceId[]}) {
  if (!refs.length) return null
  return <div className="medical-citations">
    <span>科普依据</span>
    {refs.map(id=><a key={id} {...external} href={references[id].url}>{references[id].title}<ExternalLink size={12}/></a>)}
  </div>
}

// Keep a measurement and its unit together at narrow widths. Preserve
// delimiters, prefix symbols and the original text for copying.
function Reading({text,series}:{text:string;series:boolean}) {
  if (!series) return text
  return text.match(/[^;；,，、]+[;；,，、]?/g)?.map((part,i)=>
    <span className="assay-part" key={i}>{part}</span>) ?? text
}

function Findings({item,sample}:{item:Impact;sample:Sample}) {
  const [name,reading,standard,label,basis]=item.assay
  const times=comparison(item.assay)
  return <div className="impact-detail">
    {!basis || !['claim','within'].includes(basis) || ['糖','酒精度'].includes(name) ? <p>{item.detail}</p> : null}
    {basis && <div className="assay-basis"><Info size={15}/>{basisDescription(item.assay)}</div>}
    {item.readingNote && <div className="assay-basis sampling-note"><Info size={15}/>{item.readingNote}</div>}
    <dl className="assay-table">
      <div className="degree"><dt>影响程度</dt><dd>{degrees[item.degree]}</dd></div>
      {name!==item.name.replace(/与明示不符$/,'') && <div><dt>原文项目</dt><dd>{name}</dd></div>}
      <div><dt>{name==='标签'?'检验结果':'实测结果'}</dt><dd>{reading?<Reading text={reading} series={!!item.readingNote}/>:'未收录实测值，请以通报原文为准'}</dd></div>
      {standard && <div><dt>标准要求</dt><dd><Reading text={standard} series={!!item.readingNote}/></dd></div>}
      {label && <div><dt>明示要求</dt><dd>{label}</dd></div>}
      {times && <div className="limit-comparison"><dt>超限幅度</dt><dd>{times}</dd></div>}
    </dl>
    {times && <p className="assay-context">仅比较本次实测和上限。不能由此换算对人的伤害或患病概率。</p>}
    {times && <PeerReadings sample={sample} assay={item.assay}/>}
    <Citations refs={item.refs}/>
  </div>
}

function HealthItem({item,expanded,single,sample}:{item:Impact;sample:Sample;expanded:boolean;single:boolean}) {
  const title=<><span className="health-item-title"><GradeTag grade={item.grade}/><b>{item.name.replace(/与明示不符$/,'')}</b></span>
    <strong>{item.effect}</strong></>
  return single ? <section className="health-item">{title}<Findings item={item} sample={sample}/></section>
    : <details className="health-item" open={expanded}>
      <summary>{title}<ChevronDown size={17}/></summary>
      <Findings item={item} sample={sample}/>
    </details>
}

function Guidance({items}:{items:Impact[]}) {
  const tips=items.flatMap(item=>{
    const advice=adviceFor(item)
    return advice ? [{...advice,name:item.name}] : []
  })
  const refs=new Set<ReferenceId>([...tips.map(t=>t.ref),'care','urgent','emergency','proof','traceCare'])
  return <section className="care-guide">
    {tips.map(tip=><div className="care-specific" key={tip.name}>
      <b>{tip.name} · 特别提醒</b>
      <p>{tip.text}</p>
    </div>)}
    <h4>核对产品和批次</h4>
    <p>对照商品名、厂家、商标和生产日期或批号。抽样编号用于查通报，通常和包装条码不同。仅凭同品牌、同一家店无法确定买到了这批食品。</p>
    <h4>确认同批，停止食用或使用</h4>
    <p>不要继续用这批原料做饭或给他人食用。保留包装、剩余样品和购买凭证。批次不清楚时，先向商家核实。可按监管部门的召回或处置通知处理，食品安全问题可向 12315 反映。</p>
    <h4>有不适，尽快就医</h4>
    <p>若出现呕吐、腹泻等症状，请尽快就医，尤其是便血、反复呕吐喝不进水或明显脱水。告诉医生吃了什么、时间、份量和出现的症状，并出示包装或通报。</p>
    <p>怀疑中毒时请及时求医。抽检结论和本站等级都不能代替医生判断。</p>
    <Citations refs={[...refs]}/>
  </section>
}

function Evidence({sample}:{sample:Sample}) {
  const l=sample.link
  return <div className="lot-proof">
    <h3><FileText size={16}/>本批次抽检依据</h3>
    <p>{noticeRole(sample.supplier,l) || (sample.orders.length?'供应商':'通报上游')} · {sample.supplier.fullName}</p>
    {l.origin==='case' && <p>{l.note.slice(l.note.indexOf('。')+1)}</p>}
    {l.sampleId && <p>抽样编号 · {l.sampleId}</p>}
    {l.locator && <p>{l.locator}</p>}
    {distinct(l.sources).map(s=><a key={s.url} {...external} href={s.url}>{s.publisher} · {dotDate(s.date)}<span>{s.title}<ExternalLink size={13}/></span></a>)}
  </div>
}

export function HealthDialog({sample,project}:{sample:Sample;project?:string}) {
  const {closeHealth,showMap,page,focus,directory}=useApp()
  const [care,setCare]=useState(()=>readCare(location.hash))
  const previousScroll=useRef(0)
  const [copy,setCopy]=useState<'idle'|'done'|'manual'>('idle')
  const scroll=useRef<HTMLDivElement>(null)
  const trigger=useRef<HTMLButtonElement>(null)
  const manual=useRef<HTMLInputElement>(null)
  const {primary,items}=assessment(sample.link)
  const first=items.find(i=>i.assay[0]===project) ?? primary
  const list=[...new Set([first,primary,...items])]
  const {link:l}=sample
  const url=location.origin+location.pathname+healthHash(sample,project,care)
  const selection=sampleMap(sample)
  const onMap=page==='map'&&!focus
  const revealMap=()=>{
    if (onMap && (directory===selection || document.querySelector('.map-record[data-row="'+sample.id+'"]'))) closeHealth()
    else showMap(selection)
    requestAnimationFrame(()=>document.querySelector('.map-layout')?.scrollIntoView({block:'start'}))
  }
  async function share() {
    try { await navigator.clipboard.writeText(url);setCopy('done') }
    catch {
      setCopy('manual')
      requestAnimationFrame(()=>{manual.current?.focus();manual.current?.select()})
    }
  }
  useLayoutEffect(()=>{
    const body=scroll.current?.closest('.modal-scroll')
    if (body) body.scrollTop=care?0:previousScroll.current
  },[care])
  function toggleCare() {
    if (!care) previousScroll.current=scroll.current?.closest('.modal-scroll')?.scrollTop??0
    history.replaceState(history.state,'',healthHash(sample,project,!care))
    setCopy('idle')
    setCare(!care)
    trigger.current?.focus({preventScroll:true})
  }
  return <Modal className="health-dialog" title={care?'吃过或用过怎么办':'健康影响与实测'} close={closeHealth} before={<HeartPulse size={21}/>}
    footer={<>
      {copy==='manual' && <label className="health-url">请手动复制链接<input ref={manual} aria-label="健康影响链接" readOnly value={url} onFocus={e=>e.currentTarget.select()}/></label>}
      <button className="care-switch" onClick={toggleCare} ref={trigger} aria-pressed={care}>
        {care?<><ArrowLeft size={16}/>返回检验结果</>:<><ShieldQuestion size={17}/>吃过怎么办</>}</button>
      {location.protocol!=='file:' && <button title={care?'复制这份样品的食用建议链接':'复制这份样品的健康影响链接'} onClick={share} className="health-share">
        {copy==='done'?<><ClipboardCheck size={16}/>已复制</>:<><Link2 size={16}/>复制链接</>}</button>}
      <button className="health-map" onClick={revealMap}><MapPinned size={16}/>{onMap?'看地图':'地图定位'}</button>
    </>}>
    <div className="health-body" ref={scroll}>
      {care && <div className="care-urgent">
        <PhoneCall size={19}/>
        <div><b>出现呼吸困难、昏迷或抽搐</b>
          <p>请立即呼叫急救。在中国大陆拨打 <a href="tel:120">120</a>。</p></div>
      </div>}
      <div className="lot-heading">
        <h3>{l.item}{l.mark && <small>商标 · {l.mark}</small>}</h3>
        <p>{l.period} · {l.target.fullName || l.target.name} 受检</p>
      </div>
      {care && <Guidance items={list}/>}
      <div hidden={care}>
        {list.length>1 && <p className="lot-count">共 {list.length} 项不合格{first!==primary ? <>，先看「{first.name}」{first.grade!==primary.grade && <>。本批次另有「{primary.name}」属{grades[primary.grade]}项</>}</> : '，展开各项查看实测结果'}</p>}
        <div className="health-items">
          {list.map((item,i)=><HealthItem key={item.assay[0]} sample={sample} item={item} expanded={i===0} single={list.length===1}/>)}
        </div>
        <div className="grade-disclaimer"><Activity size={16}/>本站按项目和判定原因提示可能后果，等级不按超限倍数升降。实际影响取决于摄入量、频率和个人情况。</div>
        <GradeGuide/>
        <Evidence sample={sample}/>
      </div>
    </div>
  </Modal>
}
