import { useCallback, useMemo, useRef, useState } from 'react'
import { ChevronRight, MapPin, RotateCcw, X, Info, Layers, Share2 } from 'lucide-react'
import { atlasItems, keyOf, layers, mapDefaults, mapHash, matchRows, orderRows, parseMap, projectRows,
  ranges, regionOptions, mapYears, threeYearsFrom, splitArea, type AtlasFilter, type AtlasItem } from './atlas.ts'
import { AtlasCanvas, pointIcons } from './AtlasCanvas.tsx'
import { MapRecord, MapResults } from './MapRecord.tsx'
import { GradeFilter, HealthSearch } from './health/Health.tsx'
import { categories, dotDate } from './catalog.ts'
import { catalogDate, reviewedOn } from './data/index.ts'
import { recentFrom } from './downstream.ts'
import { isMunicipality } from './directoryRegions.ts'
import { useApp } from './state.ts'
import { Empty, SearchBox, SelectControl } from './ui.tsx'
import { BASE_URL } from './env.ts'

const choices = Object.keys(layers) as AtlasFilter['layer'][]
const scopes = (Object.keys(ranges) as AtlasFilter['range'][]).map(value=>({value,label:ranges[value]}))
const years = [{value:'',label:'披露年份'},{value:'3y',label:'近三年披露'},...mapYears.map(value=>({value,label:value+' 年披露'}))]
const foods = [{value:'' as const,label:'全部品类'},...categories.map(value=>({value,label:value}))]
type Change = (patch:Partial<AtlasFilter>,push?:boolean)=>void

function RegionBar({data,f,change}:{data:AtlasItem[];f:AtlasFilter;change:Change}) {
  const path=splitArea(f.area)
  const levels=useMemo(()=>regionOptions(data,f.layer,f.area),[data,f.layer,f.area])
  const direct=isMunicipality(path[0])
  return <div className="map-regions">
    <MapPin size={17}/>
    <button onClick={()=>change({area:'',pick:[]},true)} disabled={!f.area&&!f.pick.length}>全国</button>
    {levels.map(({name,options},i)=>{
      const isProvince=i===0
      const label=isProvince?'省级地区':i===1&&!direct?'城市':'区县'
      const title=isProvince?'选择省份':i===1&&!direct?'全部城市':'全部区县'
      return <div className="region-control" key={label}>
        <ChevronRight size={13}/>
        <SelectControl label={'地图'+label} options={[{value:'',label:title},
          ...options.map(([value,count])=>({value,label:value,count}))]}
          value={name} onChange={value=>change({area:keyOf([...path.slice(0,i),...value?[value]:[]]),pick:[]},true)}/>
      </div>
    })}
    {(f.area || f.pick.length>0) && <button className="map-up" onClick={()=>change({
      area:f.pick.length?f.area:keyOf(path.slice(0,-1)),pick:[]},true)}>
      {f.pick.length?'清除框选':'上一级'}</button>}
  </div>
}

function Credits() {
  const offline=location.protocol==='file:'
  return <details className="atlas-explain">
    <summary><Info size={14}/>统计口径与地图来源</summary>
    <p>按资料列明的地址或主体名称中的行政区归类。各点代表地区，连线只表达记录中的关联，无法还原配送路线或门店坐标。框选以地图上的地区中心点为准。只公开到省或市的记录停留在该级，地点未披露的主体保留在清单里。</p>
    <p>年份按通报或资料披露时间统计。近期供货样品须有核查日前六个月内的明确供货记录。抽样日期和披露日期都不能替代进货日期。</p>
    <p>同一份样品可以有多个角色，在同一区域只计一条。下游企业包括有供货依据的受检单位与经手方。品牌与商户按受检单位所在地区展示，商标只归到相应商品。仅标称生产或进口的关联用虚线，不能据此推定直接供货。普通往来须单独选择，按逐笔记录计数。</p>
    <p>底图为简化行政区示意，省市与区县数据版本不同，部分地区只标出中心点。抽检覆盖不均，颜色深浅仅代表本库的记录量，不能用来比较地区食品安全水平。</p>
    <p>底图基于 <a href="https://github.com/Supeset/China-GeoData" target="_blank" rel="noopener noreferrer">China-GeoData</a>、
      <a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noopener noreferrer">Overture Maps 2026-12-16</a> 和
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer"> © OpenStreetMap contributors</a>，
      区划图形数据按 <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener noreferrer">ODbL 1.0</a> 提供。
      {offline ? <pre>{JSON.parse(document.getElementById('atlas-notices')?.textContent || '""')}</pre> :
        <a href={BASE_URL + 'atlas/NOTICE.txt'} target="_blank" rel="noopener noreferrer">数据下载与署名</a>}</p>
  </details>
}

function Explorer({f}:{f:AtlasFilter}) {
  const {showMap,notify}=useApp()
  const wrap=useRef<HTMLDivElement>(null)
  const [fullscreen,setFullscreen]=useState(false)
  const toggleFullscreen=useCallback(()=>setFullscreen(v=>!v),[])
  const items=atlasItems()
  const data=useMemo(()=>matchRows(items,{q:f.q,category:f.category,range:f.range,year:f.year,grade:f.grade}),[items,f.q,f.category,f.range,f.year,f.grade])
  const {rows:local,counts,byArea,coarser}=useMemo(()=>projectRows(data,f),[data,f])
  const rows=useMemo(()=>orderRows(local,f),[local,f])
  const found=f.row?rows.findIndex(r=>r.id===f.row):0
  const pos=Math.max(found,0)
  const chosen=rows[pos]
  const other=f.range==='other', both=f.range==='all'
  function change(patch:Partial<AtlasFilter>,push=false) {
    const next={...f,row:'',...patch}
    if (chosen && patch.row===undefined && ('area' in patch || 'layer' in patch || 'pick' in patch)) {
      if (projectRows([chosen],next).rows.length) next.row=chosen.id
    }
    showMap(mapHash(next),push)
  }
  function choose(i:number) {change({row:rows[i]?.id??''})}
  function locate(row:AtlasItem) {
    change({area:'',pick:[],row:row.id},true)
    wrap.current?.scrollIntoView({block:'start'})
  }
  async function share() {
    const url=location.href.split('#')[0]+mapHash({...f,row:chosen?.id??''})
    try {await navigator.clipboard.writeText(url); notify('已复制地图链接，包含范围和所选记录')}
    catch {notify('请复制地址栏中的地图链接')}
  }
  const active=f.q || f.year || f.grade || f.layer!=='any' || f.category || f.range!=='samples' || f.area || f.pick.length || f.sort!=='across'
  const branchCount=[...byArea.values()].filter(g=>g.items.length).length
  const labels=f.area || f.pick.length ? f.pick.length?'框选区域':splitArea(f.area).at(-1) : '全国'
  const remaining=coarser && branchCount>0
  return <div className="atlas-page">
    <div className="map-intro">
      <div className="container atlas-wrap">
        <div>
          <h1>溯源地图</h1>
          <p aria-live="polite">{labels} · {rows.length.toLocaleString('zh-CN')} 条{other?'普通往来':f.range==='failed'?'不合格样品记录':'风险溯源记录'}
            {!f.area && !f.pick.length && branchCount>0?' · 涉及 '+branchCount+' 个省级地区':''}</p>
        </div>
        <div className="map-inputs">
          <SearchBox query={f.q} update={q=>change({q})} placeholder="搜索企业、商品、商标或抽检项目"/>
          <SelectControl label="地图食品品类" value={f.category} options={foods} onChange={category=>change({category})}/>
          {!other && <GradeFilter value={f.grade} onChange={grade=>change({grade})}/>}
          <SelectControl label="地图记录范围" value={f.range} icon={Layers} options={scopes}
            onChange={range=>change({range,grade:range==='other'?'':f.grade,layer:range==='other'&&f.layer==='store'?'any':f.layer})}/>
        </div>
      </div>
    </div>
    <div className="container atlas-wrap map-work">
      <div className="atlas-actions">
        <div className="atlas-layers" role="group" aria-label="按地区内的角色查看">
          {choices.map(role=>{
            const Icon=role==='any'?undefined:pointIcons[role]
            return <button key={role} title={layers[role]+' · '+counts[role]+' 条记录，按角色分别统计'} className={role} aria-pressed={f.layer===role} disabled={role==='store' && other} onClick={()=>change({layer:role})}>
              {Icon && <Icon size={16}/>}<span>{layers[role]}</span>{role!=='any' && <small>{counts[role]}<span> 条</span></small>}</button>
          })}
        </div>
        <div className="map-utilities">
          <SelectControl label="地图披露年份" value={f.year} options={years} onChange={year=>change({year})}/>
          {!!active && <button aria-label="重置" onClick={()=>showMap(mapHash(),true)}><RotateCcw size={15}/><span>重置</span></button>}
          {location.protocol!=='file:' && <button onClick={share} aria-label="复制地图链接"><Share2 size={15}/><span>复制地图链接</span></button>}
        </div>
      </div>
      {!!f.pick.length && <div className="picked-areas"><span>已框选</span>
        {f.pick.map(n=><button key={n} onClick={()=>change({pick:f.pick.filter(a=>a!==n)})}>{n}<X size={12}/></button>)}
        <button onClick={()=>change({pick:[]})}>全部清除</button></div>}
      {(f.range==='recent' || f.year==='3y') && <p className="map-time-note">
        {f.range==='recent' && <>供货记录在 {dotDate(recentFrom)} 至 {dotDate(reviewedOn)} 之间，未确认目前仍在供货。</>}
        {f.year==='3y' && <>按资料披露日筛选，范围为 {dotDate(threeYearsFrom)} 至 {dotDate(catalogDate)}。</>}
      </p>}
      {f.grade && <p className="map-time-note">按每份样品最需关注的一项归类。{both?'普通往来没有对应样品，已从本次筛选中排除。':''}</p>}
      {(other || (both && !f.grade)) && <p className="map-warning">当前{other?'只显示':'包含'}未证实关联问题批次的普通往来。单凭企业交易或销售额，无法确认下游收到不合格商品。</p>}
      {found<0 && <p className="map-warning">所选记录不在当前范围内，{rows.length?'已显示首条。':'请调整筛选条件。'}</p>}
      <div className="map-layout" ref={wrap}>
        <section className={'map-panel'+(fullscreen?' is-fullscreen':'')} aria-label="按行政区浏览">
          <RegionBar data={data} f={f} change={change}/>
          <AtlasCanvas area={f.area} key={f.area} layer={f.layer} chosen={chosen} groups={byArea} pick={f.pick} change={change}
            fullscreen={fullscreen} toggleFullscreen={toggleFullscreen}/>
          <footer className="map-legend">
            <div><span>记录少</span><i/><span>多</span></div>
            <span>行政区示意 · 非门店坐标</span>
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap</a>
          </footer>
        </section>
        {chosen ? <MapRecord rows={rows} pos={pos} choose={choose} showAll={f.area||f.pick.length?locate:undefined}/> :
          <div className="map-record no-record"><Empty title="没有符合条件的记录"
            hint="试试其他角色或地区。未收录记录不代表抽检合格。"
            actions={<>{!!(f.area||f.pick.length) && <button className="secondary" onClick={()=>change({area:'',pick:[]},true)}>查看全国</button>}
            <button className="primary" onClick={()=>showMap(mapHash(),true)}>清空条件</button></>}/></div>}
      </div>
      <div className="map-notes">
        <p>{remaining?coarser+' 条记录在此范围内没有更细的地点。':''}同一条记录可能涉及多地或多个角色，合计已去重。同步至 {dotDate(catalogDate)}</p>
        <Credits/>
      </div>
      {chosen && <MapResults key={mapHash({...f,row:''})+'/'+Math.floor(pos/10)} rows={rows} pos={pos}
        choose={i=>{choose(i);wrap.current?.scrollIntoView({block:'start'})}}
        sort={f.sort} sortBy={sort=>change({sort})}/>}
    </div>
  </div>
}

export function Atlas() {
  const {directory,showMap}=useApp()
  const filter=useMemo(()=>parseMap(directory),[directory])
  if (!filter) return <div className="container sub-page"><Empty title="此地图链接已失效" hint="请重新选择地区或记录。"
    actions={<button className="primary" onClick={()=>showMap(mapHash(mapDefaults))}>返回全国地图</button>}/></div>
  return <HealthSearch value={filter.q}><Explorer f={filter}/></HealthSearch>
}
