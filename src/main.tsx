import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { Ban, CircleHelp, AlertCircle } from 'lucide-react'
import { Home } from './Home.tsx'
import { Atlas } from './Atlas.tsx'
import { Downstream } from './Downstream.tsx'
import { Detail } from './Detail.tsx'
import { Archive, Blacklist } from './Pages.tsx'
import { OverlayDialog } from './Overlays.tsx'
import { autoSyncedOn, reviewedOn } from './data/index.ts'
import { dotDate, entities } from './catalog.ts'
import { StateContext, useApp, useAppState } from './state.ts'
import { Empty, Notice, Wordmark } from './ui.tsx'
import './styles.css'
import './panels.css'
import './responsive.css'
import './filters.css'
import './downstream.css'
import './traces.css'
import './workbench.css'
import './sampleNotice.css'
import './directoryFilters.css'
import './atlas.css'
import './health/health.css'
import './experience.css'

function Masthead() {
  const { page, go, setOverlay, entries } = useApp()
  return <header className="masthead">
    <div className="container mast-inner">
      <Wordmark />
      <nav aria-label="主导航">
        <button aria-label="溯源查询" aria-current={page === 'home' ? 'page' : undefined} onClick={() => go('home')}><span className="long-nav">溯源</span>查询</button>
        <button aria-label="下游名单" aria-current={page === 'downstream' ? 'page' : undefined} onClick={() => go('downstream')}>下游<span className="long-nav">名单</span></button>
        <button aria-label="溯源地图" aria-current={page === 'map' ? 'page' : undefined} onClick={() => go('map')}><span className="long-nav">溯源</span>地图</button>
        <button aria-label="事件档案" aria-current={page === 'events' ? 'page' : undefined} onClick={() => go('events')}><span className="long-nav">事件</span>档案</button>
      </nav>
      <div className="mast-actions">
        <button className="about-button" onClick={() => setOverlay({ type: 'about' })} aria-label="数据说明">
          <CircleHelp size={17} /><span>数据说明</span>
        </button>
        <button className="my-list" aria-label={'我的黑名单 ' + entries.length + ' 项'} onClick={() => go('list')} aria-current={page === 'list' ? 'page' : undefined}>
          <Ban size={16} strokeWidth={2.25} /><span><span className="long-nav">我的</span>黑名单</span><strong>{entries.length}</strong>
        </button>
      </div>
    </div>
  </header>
}

function App() {
  const state = useAppState()
  const { page, focus, overlay, homeVersion, writable, setOverlay } = state
  const title = overlay?.type==='health' ? overlay.sample.product+'的健康影响' : (focus && entities.get(focus.id)?.name) ??
    (page === 'downstream' ? '下游企业名单' : page === 'map' ? '溯源地图' : page === 'events' ? '事件档案' : page === 'list' ? '我的黑名单' : '食品安全溯源')
  useEffect(() => {
    document.title = title + ' · 黑食堂'
  }, [title])
  return <StateContext.Provider value={state}>
    <a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus() }}>跳到主要内容</a>
    <Masthead />
    {!writable && <div role="alert" className="storage-warning"><AlertCircle size={18} />
      无法读写本地清单。当前更改仅本次打开有效，请及时导出备份。</div>}
    <main id="main" tabIndex={-1}>
      {state.unavailable ? <section className="container sub-page">
        <Empty title="此链接没有可展示的风险记录"
          hint="旧版筛选条件或档案可能已调整，请返回查看全部公开风险记录。"
          actions={<button className="primary" onClick={() => state.go('home')}>查看全部风险记录</button>} />
      </section> : page === 'home' ? <Home key={homeVersion} /> : page === 'downstream' ? <Downstream /> : page === 'map' ? <Atlas /> : page === 'events' ? <Archive /> : <Blacklist />}
    </main>
    <footer className="site-foot">
      <div className="container">
        <span>{page === 'downstream' || page === 'map' ? '检验结论仅限所列样品。经手与风险往来记录不能据以认定责任，历史往来不代表仍在供货。' : '涵盖抽检不合格样品、官方督办查处与风险往来线索；结论仅限对应批次或案情，未收录不代表安全。'}</span>
        <button onClick={() => setOverlay({ type: 'about' })}>
          {location.protocol === 'file:' && '离线版 · '}
          自动同步 {dotDate(autoSyncedOn)} · 人工核查 {dotDate(reviewedOn)}
          <CircleHelp size={15} />
        </button>
      </div>
    </footer>
    {focus && <Detail key={focus.side + focus.id} focus={focus} />}
    {overlay && <OverlayDialog overlay={overlay} />}
    <Notice />
  </StateContext.Provider>
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
