import { useState, type ReactNode } from 'react'
import { MapPin, RotateCcw } from 'lucide-react'
import { GradeFilter } from './health/Health.tsx'
import { categoryOptions } from './Filters.tsx'
import { dotDate, index } from './catalog.ts'
import { suppliers } from './data/index.ts'
import { byName } from './regions.ts'
import { locationChoices, inLocation } from './directoryRegions.ts'
import { defaultDirectory, directoryRows, kinds, orderings, scopedRows, scopeLabels, statuses, timeKinds,
  type DirectoryFilter, type DirectoryScope } from './downstream.ts'
import { timelineData, tradeEdges } from './tracing.ts'
import { Modal, SelectControl } from './ui.tsx'

const ranges = ['linked','unlinked','all'] as const
type Range = (typeof ranges)[number]
const roles = [{value:'linked', label:'全部角色'}, {value:'tested',label:'受检单位'}, {value:'handled',label:'经手方'}] as const
const intro = {
  linked:'只看不合格样品的受检单位和经手方。',
  unlinked:'有交易记录，未证实收到问题批次。',
  all:'含其他批次。仅凭交易无法判定收到问题批次。',
}
function Field({name, children, wide=false}: {name:string; children:ReactNode; wide?:boolean}) {
  return <div className={'directory-field'+(wide?' wide':'')}><span>{name}</span>{children}</div>
}

// Date-axis filters describe observations. Count each selected pair just once.
function matchingRows(f:DirectoryFilter) {
  const rows=directoryRows(f).filtered
  if (f.view!=='timeline' || !f.year) return rows
  const visible=new Set(timelineData(tradeEdges(rows),f).shown.map(edge=>edge.key))
  return rows.filter(row=>visible.has(row.key))
}

function RegionFields({draft, change}: {draft:DirectoryFilter; change:(region:string)=>void}) {
  const places = matchingRows({...draft, region:''}).map(r=>r.latest.place)
  const { provinces, cities, districts, province, districtParent, direct } = locationChoices(places,draft.region)
  const cityValue = districtParent || province
  const unknown = province==='unknown'
  const multiple = !!(cities.length || districts.length)
  const empty = !!province && !places.some(place=>inLocation(place,draft.region))
  const partial = places.filter(p=>p===draft.region && !!p).length
  const level = draft.region===districtParent ? '区县' : '城市'
  return <Field name="下游所在地" wide>
    <div className={'location-levels' + (cities.length && districts.length ? ' three' : '')}>
      <SelectControl label="下游省份或直辖市" icon={multiple ? undefined : MapPin} value={province}
        options={[{value:'',label:'全部地区'},...provinces]} onChange={change}/>
      {!!cities.length && <SelectControl label="下游城市" value={cityValue}
        options={[{value:province,label:'全省'},...cities]} onChange={change}/>}
      {!!districts.length && <SelectControl label="下游区县" value={draft.region}
        options={[{value:districtParent,label:'全部区县'},...districts]} onChange={change}/>}
    </div>
    {empty ? <small>当前条件下该地区没有记录，可更换地区或关联范围。</small> :
      unknown ? <small>原始资料未列明下游所在地。</small> :
      province && !multiple ? <small>当前记录只披露到{direct ? '直辖市' : '省级'}。</small> :
      partial>0 && (draft.region===province || draft.region===districtParent) &&
      <small>其中 {partial} 条未列明具体{level}。</small>}
  </Field>
}

export function DirectoryFilters({ f, close, apply }: {
  f:DirectoryFilter; close:()=>void; apply:(value:DirectoryFilter)=>void
}) {
  const [draft, setDraft] = useState(f)
  const {scope} = draft
  const audit = draft.view==='reviews'
  const range:Range = scope==='tested'||scope==='handled' ? 'linked' : scope
  const change = (patch:Partial<DirectoryFilter>) => setDraft(prev=>({...prev,...patch}))
  const scopePatch=(scope:DirectoryScope)=>({scope,grade:scope==='unlinked'?'':draft.grade} as const)
  const countFor = (scope:DirectoryScope) => audit ? scopedRows(scope).length : matchingRows({...draft,...scopePatch(scope)}).length
  const count = countFor(scope)
  const reset = () => setDraft({...defaultDirectory,view:f.view})
  const rows = scopedRows(scope)
  const available = new Set(rows.map(r=>r.supplier.id))
  const supplierOptions = [{value:'',label:'全部供应商'},...suppliers
    .filter(s=>available.has(s.id)||s.id===draft.supplier)
    .map(s=>({value:s.id,label:s.name}))
    .sort((a,b)=>byName(a.label,b.label))]
  const incidentOptions = index.get(draft.supplier)?.events.filter(e=>draft.incident===e.date || rows.some(r=>
    r.supplier.id===draft.supplier && r.records.some(s=>s.sample?.date===e.date))) ?? []
  const categoryList = categoryOptions.filter(o=>!o.value||draft.category===o.value||rows.some(r=>r.records.some(s=>(s.category??r.supplier.category)===o.value)))
  const kindOptions = [{value:'',label:'全部业态'}, ...Object.entries(kinds).map(([value,label])=>({value,label}))]
  const timingOptions = [{value:'',label:'全部时间依据'}, ...Object.entries(timeKinds)
    .filter(([key])=>key===draft.timing||rows.some(r=>r.records.some(s=>s.timing===key))).map(([value,label])=>({value,label}))]
  const sortOptions = Object.entries(orderings).map(([value,label])=>({value,label}))
  const completion = audit ? '应用范围' : count ? '查看 ' + count + ' 条关系' : '应用筛选'
  return <Modal title={audit?'筛选核查范围':'筛选供货关系'} close={close} footer={<>
    <button className="subtle filter-reset" onClick={reset}><RotateCcw size={15}/>恢复默认</button>
    <button className="primary apply" onClick={() => apply(draft)}>{completion}</button>
  </>}>
    <div className="directory-filters">
      <section className="range-section">
        <h3>关联范围<span>{audit ? '全部供货关系数' : '符合其他条件的关系数'}</span></h3>
        <div className="range-choices" role="group" aria-label="抽检关联">
          {ranges.map(key=><button type="button" key={key} aria-pressed={range===key}
            onClick={()=>change(scopePatch(key))}><span>{key==='linked'?'问题批次':scopeLabels[key]}</span>
            <b>{countFor(key)}</b></button>)}
        </div>
        <p>{intro[range]}{draft.grade && ' 切到未证实关联时将取消影响等级。'}</p>
      </section>
      {audit && range==='linked' && <Field name="下游角色">
        <SelectControl label="下游角色" value={scope} options={roles.map(r=>({...r,count:countFor(r.value)}))}
          onChange={scope=>change({scope})}/>
      </Field>}
      {!audit && <>
        <div className="directory-fields">
          <RegionFields draft={draft} change={region=>change({region})}/>
          <Field name="下游业态" wide={range!=='linked'}>
            <SelectControl label="下游业态" value={draft.kind} options={kindOptions}
              onChange={kind=>change({kind:kind as DirectoryFilter['kind']})}/>
          </Field>
          {range==='linked' && <Field name="下游角色">
            <SelectControl label="下游角色" value={scope} options={roles.map(r=>({...r,count:countFor(r.value)}))}
              onChange={scope=>change({scope})}/>
          </Field>}
        </div>
        <div className="directory-fields">
          <Field name="供应商">
            <SelectControl label="选择供应商" value={draft.supplier} options={supplierOptions}
              onChange={supplier=>change({supplier,incident:''})}/>
          </Field>
          <Field name="食品品类">
            <SelectControl label="上游食品品类" value={draft.category} options={categoryList}
              onChange={category=>change({category})}/>
          </Field>
          {range!=='unlinked' && <Field name="健康影响等级" wide>
            <GradeFilter value={draft.grade} onChange={grade=>change({grade})}/>
            {draft.grade && <small>仅筛选有对应样品的记录，每份按最需关注的一项归类。</small>}
          </Field>}
          {(draft.incident || incidentOptions.length>1) && <Field name="对应通报" wide>
            <SelectControl label="对应通报" value={draft.incident}
              options={[{value:'',label:'不限通报日期'}, ...incidentOptions.map(e=>({value:e.date,label:dotDate(e.date)+' · '+e.title}))]}
              onChange={incident=>change({incident})}/>
          </Field>}
          <Field name="时间依据" wide={f.view==='timeline'}>
            <SelectControl label="时间依据" value={draft.timing} options={timingOptions}
              onChange={timing=>change({timing:timing as DirectoryFilter['timing']})}/>
          </Field>
          {f.view!=='timeline' && <Field name="排序方式">
            <SelectControl label="下游排序" value={draft.sort} options={sortOptions}
              onChange={sort=>change({sort:sort as DirectoryFilter['sort']})}/>
          </Field>}
        </div>
      </>}
      {!audit && (draft.q || draft.status || draft.year || !count) && <p className="filter-summary" role="status">
        {!count && '当前条件下没有记录。'}
        {draft.q && <button type="button" className="subtle" onClick={()=>change({q:''})}>清除搜索「{draft.q}」</button>}
        {draft.year && <button type="button" className="subtle" onClick={()=>change({year:''})}>清除年份「{draft.year==='unknown'?'日期未披露':draft.year+' 年'}」</button>}
        {draft.status && <button className="subtle" onClick={()=>change({status:''})}>清除「{statuses[draft.status]}」</button>}
      </p>}
    </div>
  </Modal>
}
