import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import {
  ArrowRight,
  Factory,
  Link2,
  MapPin,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Scan,
  Store,
  Truck,
  X,
} from 'lucide-react'
import { branch, inArea, splitArea, type AreaGroup, type AtlasFilter, type AtlasItem } from './atlas.ts'
import {
  clamp,
  contains,
  identity,
  isDarkShade,
  labelPositions,
  levelFor,
  project,
  rectangle,
  routeGroups,
  shade,
  type Box,
  type Camera,
  type DrawPoint,
  type MapLevel,
  type XY,
} from './atlasGeometry.ts'
import { isSampleLink } from './data/schema.ts'
import { assessment } from './health/impact.ts'
import { grades } from './health/profiles.ts'
import { mapBadge, mapEndpoints } from './mapExport.ts'
import { Tip } from './sdk.tsx'
import { useApp } from './state.ts'
import { StatusDot, type Tone } from './ui.tsx'

export const pointIcons = { up: Factory, buyer: Truck, store: Store }
export const colors = { up: '#171717', buyer: '#0070F3', store: '#E5484D' }

export type AtlasCanvasProps = {
  area: string
  pick: string[]
  groups: Map<string, AreaGroup>
  rowCount: number
  chosen?: AtlasItem
  hoveredRow?: AtlasItem
  hoveredArea?: string
  onHoverArea?: (areaName: string) => void
  onOpenRow?: (row: AtlasItem) => void
  onExtensionsChange?: (extensions: AreaGroup[]) => void
  layer: AtlasFilter['layer']
  change: (patch: Partial<AtlasFilter>, push?: boolean) => void
  fullscreen: boolean
  toggleFullscreen: () => void
}

type Drag = { id: number; start: XY; camera: Camera; name?: string }
type Hover = { name: string; x: number; y: number }

function point(e: PointerEvent<SVGSVGElement>) {
  const rect = e.currentTarget.getBoundingClientRect()
  return { x: e.clientX - rect.left, y: e.clientY - rect.top }
}

function targetName(e: PointerEvent<SVGSVGElement>) {
  return (e.target as Element).closest<SVGElement>('[data-area]')?.dataset.area
}

function statusTone(status?: string): Tone {
  if (status === '挂牌督办') return 'serious'
  if (status === '抽检不合格') return 'caution'
  if (
    status === '调查中' ||
    status === '通报时在调查' ||
    status === '已通报' ||
    status === '已整改'
  ) {
    return 'indicator'
  }
  return 'neutral'
}

function arc(p: DrawPoint, q: DrawPoint) {
  const dx = q.x - p.x
  const dy = q.y - p.y
  const ratio = Math.min(0.54, 82 / Math.max(1, Math.hypot(dx, dy)))
  return (
    'M' +
    p.x +
    ' ' +
    p.y +
    'Q' +
    ((q.x + p.x) / 2 - dy * ratio) +
    ' ' +
    ((q.y + p.y) / 2 + dx * ratio) +
    ' ' +
    q.x +
    ' ' +
    q.y
  )
}

function LoadingMap({ failed, retry }: { failed: boolean; retry: () => void }) {
  return (
    <div className="atlas-stage atlas-loading" role="status">
      <MapPin size={24} strokeWidth={1.6} aria-hidden="true" />
      {failed ? (
        <>
          <strong>地图暂未载入</strong>
          <span>仍可使用上方地区选择器与下方记录表浏览。</span>
          <button type="button" className="geist-btn geist-btn-sm" onClick={retry}>
            重新加载
          </button>
        </>
      ) : (
        <span>正在载入地图…</span>
      )}
    </div>
  )
}

function canDrillGroup(group: AreaGroup, area: string, layer: AtlasFilter['layer']): boolean {
  const depth = splitArea(area).length
  return group.items.some((r) =>
    r.points.some(
      (p) => (layer === 'any' || p.role === layer) && inArea(p.path, group.key) && p.path.length > depth + 1,
    ),
  )
}

function HoverCard({
  group,
  row,
  canDrill,
  picked,
}: {
  group: AreaGroup
  row: AtlasItem
  canDrill: boolean
  picked: boolean
}) {
  const tested = isSampleLink(row.link)
  const { up, down } = mapEndpoints(row)
  const selfSame = !!(row.supplier.selfProduced && up && down && up.name === down.name)
  const indirect = !row.orders.length || !!row.orders[0]?.sale || row.labelled

  let tone: Tone = 'neutral'
  let statusLabel = mapBadge(row)
  let detailText = ''

  if (tested && row.link) {
    const { primary } = assessment(row.link)
    tone = primary.grade
    statusLabel = grades[primary.grade]
    detailText = primary.name
  } else if (row.incident) {
    tone = statusTone(row.incident.status)
    statusLabel = row.incident.status
    detailText = row.incident.title
  } else {
    detailText = '未证实关联问题批次'
  }

  return (
    <>
      <div className="map-preview-head">
        <strong>{group.name}</strong>
        <span className="tabular-nums">{group.items.length.toLocaleString('zh-CN')} 条</span>
      </div>
      <div className="map-preview-product">
        <span>{row.product}</span>
      </div>
      <div className="map-preview-route" style={{ flexWrap: 'wrap' }}>
        <StatusDot tone={tone} label={statusLabel} />
        {detailText && <span>{detailText}</span>}
      </div>
      <div className="map-preview-route" style={{ flexWrap: 'wrap' }}>
        {row.supplier.retailOnly ? (
          <span>{down?.name ?? row.supplier.name} · 受检直抽</span>
        ) : selfSame ? (
          <span>{up!.name} · 自产自制</span>
        ) : up && down ? (
          <>
            <span>{up.name}</span>
            {indirect ? (
              <Link2 size={11} style={{ flexShrink: 0 }} aria-hidden="true" />
            ) : (
              <ArrowRight size={11} style={{ flexShrink: 0 }} aria-hidden="true" />
            )}
            <span>{down.name}</span>
          </>
        ) : up ? (
          <span>{up.name} · 暂未披露下游</span>
        ) : down ? (
          <span>{down.name}</span>
        ) : null}
      </div>
      <div className="map-preview-cta">
        {canDrill ? '点击下钻' : picked ? '点击取消筛选' : '点击筛选该地区'}
      </div>
    </>
  )
}

export function AtlasCanvas(props: AtlasCanvasProps) {
  const [geo, setGeo] = useState<MapLevel>()
  const [failed, setFailed] = useState(false)
  const [tries, retry] = useState(0)
  const hasSubArea = useMemo(
    () => [...props.groups.values()].some((g) => g.items.length > 0),
    [props.groups],
  )
  const coarseOnly = Boolean(props.area) && props.rowCount > 0 && !hasSubArea

  useEffect(() => {
    let cancelled = false
    setFailed(false)
    levelFor(props.area, { coarseOnly }).then(
      (data) => {
        if (!cancelled) setGeo(data)
      },
      () => {
        if (!cancelled) {
          setFailed(true)
          props.onExtensionsChange?.([])
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [props.area, coarseOnly, tries])

  if (failed || !geo) {
    return <LoadingMap failed={failed} retry={() => retry((n) => n + 1)} />
  }
  return <Canvas {...props} geo={geo} />
}

function Canvas({
  pick,
  area,
  groups,
  rowCount,
  chosen,
  hoveredRow,
  onHoverArea,
  onOpenRow,
  onExtensionsChange,
  geo,
  layer,
  change,
  fullscreen,
  toggleFullscreen,
}: AtlasCanvasProps & { geo: MapLevel }) {
  const { notify } = useApp()
  const root = useRef<HTMLDivElement>(null)
  const focused = useRef<SVGPathElement>(null)
  const lastEmittedArea = useRef('')
  const [focusBox, setFocusBox] = useState<Box>()
  const [view, size] = useState({ w: 800, h: 460 })
  const [boxMode, select] = useState(false)
  const [box, setBox] = useState<Box>()
  const [camera, setCamera] = useState<Camera>(identity)
  const [hover, setHover] = useState<Hover>()
  const drag = useRef<Drag | undefined>(undefined)

  const { panel, focus } = geo
  const canPick =
    !focus &&
    geo.parent === area &&
    [...groups.values()].some((g) => g.items.length > 0 && panel.regions.some((f) => f[5] === g.name))
  const canPan = camera.zoom > 1 || !!focusBox
  const cameraMoved = camera.zoom > 1 || Math.abs(camera.x) > 0.5 || Math.abs(camera.y) > 0.5
  const compact = view.w < 580

  useLayoutEffect(() => {
    const el = root.current!
    const measure = () =>
      size({ w: Math.max(200, el.clientWidth), h: Math.max(210, el.clientHeight) })
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    measure()
    return () => ro.disconnect()
  }, [])

  const selection = pick.join('/')
  useLayoutEffect(() => {
    setCamera(identity)
    setHover(undefined)
    select(false)
    setBox(undefined)
    const fit = focused.current
      ? [focused.current]
      : [...root.current!.querySelectorAll<SVGPathElement>('.map-polygons path[data-area]')].filter(
          (p) => pick.includes(p.dataset.area!),
        )
    const bounds = fit.map((p) => p.getBBox()).filter((b) => b.width > 0 && b.height > 0)
    if (!bounds.length) {
      setFocusBox(undefined)
      return
    }
    const x = Math.min(...bounds.map((b) => b.x))
    const y = Math.min(...bounds.map((b) => b.y))
    setFocusBox({
      x,
      y,
      w: Math.max(...bounds.map((b) => b.x + b.width)) - x,
      h: Math.max(...bounds.map((b) => b.y + b.height)) - y,
    })
  }, [selection, geo])

  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      // Let top-layer interactive popups (select menus, drawers, dialogs) consume Escape first,
      // but never let passive tooltips or toast notifications block exiting box-select / fullscreen.
      if (
        document.querySelector(
          '[popover]:popover-open:not([data-slot="tooltip-content"]):not([data-slot="toast-region"]):not([data-slot="toast"])',
        )
      ) {
        return
      }
      if (boxMode || box || drag.current) {
        e.preventDefault()
        select(false)
        setBox(undefined)
        drag.current = undefined
        setHover(undefined)
      } else if (fullscreen) {
        e.preventDefault()
        toggleFullscreen()
      }
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [boxMode, box, fullscreen, toggleFullscreen])

  const { transform, points } = useMemo(
    () => project(view, geo, camera, focusBox),
    [view, geo, camera, focusBox],
  )
  const activeGroups = useMemo(
    () => (focus || geo.approximate || geo.parent !== area ? new Map<string, AreaGroup>() : groups),
    [groups, geo, focus, area],
  )
  const hoveredGroup = useMemo(() => {
    if (!hover) return undefined
    const group = activeGroups.get(hover.name)
    return group?.items.length ? group : undefined
  }, [hover, activeGroups])
  const preview =
    chosen && hoveredGroup?.items.includes(chosen) ? chosen : hoveredGroup?.items[0]

  const extensions = useMemo(
    () =>
      !focus && !geo.approximate
        ? [...groups.values()].filter(
            (g) => g.items.length > 0 && !panel.regions.some((f) => f[5] === g.name),
          )
        : [],
    [focus, geo.approximate, groups, panel.regions],
  )

  useEffect(() => {
    onExtensionsChange?.(extensions)
  }, [extensions, onExtensionsChange])

  // Sync hovered region key (e.g. '广东' or '广东/深圳') out to DataTable's inArea(p.path, hoveredArea).
  const hoveredAreaKey =
    !boxMode && hoveredGroup && hoveredGroup.items.length > 0 ? hoveredGroup.key : ''

  useEffect(() => {
    if (lastEmittedArea.current === hoveredAreaKey) return
    lastEmittedArea.current = hoveredAreaKey
    onHoverArea?.(hoveredAreaKey)
  }, [hoveredAreaKey, onHoverArea])

  useEffect(() => {
    return () => {
      if (lastEmittedArea.current) {
        lastEmittedArea.current = ''
        onHoverArea?.('')
      }
    }
  }, [onHoverArea])

  // Prioritize hovered table row for live route arc + role pins, falling back to map preview then chosen.
  const activeRouteItem = hoveredRow ?? preview ?? chosen
  const route = useMemo(() => routeGroups(activeRouteItem, geo), [activeRouteItem, geo])
  const routeLine = useMemo(
    () =>
      [...route.keys()]
        .map((n) => points.find((p) => p.name === n))
        .filter((p): p is DrawPoint => !!p),
    [route, points],
  )
  const isIndirectArc =
    !activeRouteItem?.orders.length || !!activeRouteItem.orders[0]?.sale || activeRouteItem.labelled

  const insetWidth = compact ? 49 : 76
  const insetHeight = compact ? 66 : 95
  const south = panel.south
  const inset = {
    x: view.w - insetWidth - 11,
    y: view.h - insetHeight - 10,
    w: insetWidth,
    h: insetHeight,
  }
  const avoid: Box[] = [
    { x: view.w - 52, y: 8, w: 48, h: 168 },
    { x: 8, y: 8, w: 85, h: 37 },
  ]
  if (south) avoid.push(inset)

  const labels = labelPositions(points, view, activeGroups, route, avoid, pick, focus)
  const inside = new Set(
    labels
      .filter((p) => Math.hypot(p.rect.x + p.rect.w / 2 - p.x, p.rect.y + p.rect.h / 2 - p.y) < 15)
      .map((p) => p.name),
  )
  const peak = Math.max(1, ...Array.from(activeGroups.values(), (g) => g.items.length))

  function zoom(factor: number) {
    setHover(undefined)
    setCamera((c) => {
      const nextZoom = clamp(c.zoom * factor, 1, 6)
      return nextZoom === 1
        ? identity
        : { x: (c.x * nextZoom) / c.zoom, y: (c.y * nextZoom) / c.zoom, zoom: nextZoom }
    })
  }

  function begin(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary || e.button !== 0) return
    setHover(undefined)
    drag.current = { start: point(e), camera, id: e.pointerId, name: targetName(e) }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  function move(e: PointerEvent<SVGSVGElement>) {
    if (!e.isPrimary) return
    const p = point(e)
    const d = drag.current
    if (!d) {
      if (!boxMode && e.pointerType !== 'touch') {
        const name = targetName(e)
        setHover(name ? { ...p, name } : undefined)
      }
      return
    }
    if (boxMode) setBox(rectangle(d.start, p))
    else if (canPan) {
      const x = d.camera.x + p.x - d.start.x
      const y = d.camera.y + p.y - d.start.y
      const hx = view.w * camera.zoom * 0.53
      const hy = view.h * camera.zoom * 0.53
      setCamera({ ...d.camera, x: clamp(x, -hx, hx), y: clamp(y, -hy, hy) })
    }
  }

  function cancel() {
    drag.current = undefined
    setBox(undefined)
  }

  function end(e: PointerEvent<SVGSVGElement>) {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const range = rectangle(d.start, point(e))
    cancel()
    if (boxMode) {
      const names = points
        .filter((p) => activeGroups.get(p.name)?.items.length && contains(range, p.x, p.y))
        .map((p) => p.name)
      if (!names.length) {
        notify('框内没有选中地区中心点，请扩大范围再试')
        return
      }
      select(false)
      change({ pick: names }, true)
    } else if (d.name && range.w + range.h < 9) {
      const group = activeGroups.get(d.name)
      if (group?.items.length) {
        if (canDrillGroup(group, area, layer)) {
          change({ area: branch(area, d.name), pick: [] }, true)
        } else {
          change(
            {
              pick: pick.includes(d.name) ? pick.filter((x) => x !== d.name) : [d.name],
            },
            true,
          )
        }
      } else if (
        (focus === d.name || route.has(d.name)) &&
        activeRouteItem &&
        onOpenRow
      ) {
        onOpenRow(activeRouteItem)
      } else if (!focus && !geo.approximate) {
        notify(d.name + '没有符合当前条件的记录')
      }
    }
  }

  const tipWidth = compact ? 204 : 244

  return (
    <>
      <div
        className={'atlas-stage' + (boxMode ? ' brushing' : '') + (canPan ? ' pannable' : '')}
        ref={root}
      >
        <svg
          className="atlas-drawing"
          viewBox={'0 0 ' + view.w + ' ' + view.h}
          role="img"
          aria-label={
            (area.replaceAll('/', ' · ') || '全国') + '行政区示意图，可用上方地区选择器逐级浏览'
          }
          onPointerDown={begin}
          onPointerMove={move}
          onPointerLeave={() => setHover(undefined)}
          onPointerUp={end}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
        >
          <g transform={transform} className="map-polygons" fillRule="evenodd">
            {panel.outline && <path className="area-base" d={panel.outline} />}
            {panel.regions.map(([id, , , , d, name]) => {
              if (!d) return null
              const n = activeGroups.get(name)?.items.length ?? 0
              const picked = pick.includes(name)
              const isFocused = focus === name
              const hot = name === hover?.name && n > 0
              const rowHot = !!hoveredRow && route.has(name)
              const dim = focus ? !isFocused : !!pick.length && !picked
              const clickable =
                n > 0 || ((isFocused || route.has(name)) && !!onOpenRow && !!activeRouteItem)
              const cls = [
                clickable ? 'interactive' : '',
                picked || isFocused ? 'selected' : '',
                hot || rowHot ? 'hovered' : '',
              ]
                .filter(Boolean)
                .join(' ')
              const fill =
                hot || rowHot
                  ? '#EFF6FF'
                  : dim
                    ? '#F4F4F5'
                    : isFocused && !n
                      ? rowCount > 0
                        ? '#52525B'
                        : '#D4D4D8'
                      : shade(n, peak)
              return (
                <path
                  key={id}
                  ref={isFocused ? focused : undefined}
                  data-area={name}
                  d={d}
                  className={cls || undefined}
                  fill={fill}
                />
              )
            })}
            {panel.islands && <path className="map-islands" d={panel.islands} />}
          </g>

          {south && (
            <g
              transform={'translate(' + inset.x + ' ' + inset.y + ')'}
              className="map-inset"
              pointerEvents="none"
            >
              <rect width={inset.w} height={inset.h} rx="5" />
              <svg
                x="3"
                y="3"
                width={inset.w - 6}
                height={inset.h - 19}
                viewBox={'0 0 ' + south[0] + ' ' + south[1]}
              >
                <path d={south[2]} fillRule="evenodd" />
              </svg>
              <text x={inset.w / 2} y={inset.h - 5} textAnchor="middle">
                南海诸岛
              </text>
            </g>
          )}

          <g className="atlas-arcs" pointerEvents="none">
            {routeLine.slice(1).map((p, i) => (
              <g key={i}>
                <path className="halo" d={arc(routeLine[i], p)} />
                <path
                  className={isIndirectArc ? 'is-indirect' : undefined}
                  strokeDasharray={isIndirectArc ? '5 4' : undefined}
                  d={arc(routeLine[i], p)}
                />
              </g>
            ))}
          </g>

          {(boxMode || focus || activeGroups.size > 0) && (
            <g className="area-dots">
              {points
                .filter(
                  (p) =>
                    (boxMode || !inside.has(p.name)) &&
                    (activeGroups.get(p.name)?.items.length || focus === p.name),
                )
                .map((p) => (
                  <circle
                    key={p.name}
                    data-area={p.name}
                    cx={p.x}
                    cy={p.y}
                    r={boxMode ? 4 : 2.7}
                  />
                ))}
            </g>
          )}

          {!boxMode &&
            labels.map(({ x, y, name, n, icons, rect, active }) => {
              const mx = rect.x + rect.w / 2
              const my = rect.y + rect.h / 2
              const hasLeader = Math.hypot(mx - x, my - y) > 13
              const span = compact ? 18 : 21
              const marked = pick.includes(name) || name === focus
              const isHovered = hover?.name === name || (!!hoveredRow && route.has(name))
              const hasPill = active || hasLeader || marked || isHovered
              const dim = pick.length > 0 && !marked && !active
              const darkBg = !dim && !isHovered && !hasPill && n > 0 && isDarkShade(n, peak)
              const canClickPill =
                hasPill &&
                (n > 0 || ((focus === name || route.has(name)) && !!onOpenRow && !!activeRouteItem))

              return (
                <g
                  className={
                    'geo-label' +
                    (active ? ' pinned' : '') +
                    (marked ? ' marked' : '') +
                    (dim ? ' subdued' : '')
                  }
                  key={name}
                  data-area={name}
                  transform={'translate(' + mx + ' ' + my + ')'}
                >
                  {hasLeader && (
                    <path d={'M0 0L' + (x - mx) + ' ' + (y - my)} pointerEvents="none" />
                  )}
                  <rect
                    x={-rect.w / 2}
                    y={-rect.h / 2}
                    width={rect.w}
                    height={rect.h}
                    rx="6"
                    opacity={hasPill ? 1 : 0}
                    pointerEvents={canClickPill ? 'auto' : 'none'}
                    style={canClickPill ? { cursor: 'pointer' } : undefined}
                  />
                  {active &&
                    icons.map((role, i) => {
                      const Icon = pointIcons[role]
                      return (
                        <g
                          key={role}
                          data-role={role}
                          pointerEvents="none"
                          transform={
                            'translate(' +
                            (i - (icons.length - 1) / 2) * span +
                            ' ' +
                            (compact ? -9 : -10) +
                            ')'
                          }
                        >
                          <circle r={compact ? 8.4 : 9.5} fill={colors[role]} />
                          <Icon x="-6" y="-6" size={12} color="#FFFFFF" strokeWidth={2.1} />
                        </g>
                      )
                    })}
                  <text
                    className={hasPill ? '' : 'area-name'}
                    y={active ? (compact ? 12 : 15) : n ? -2 : 4}
                    fill={darkBg ? '#FFFFFF' : '#171717'}
                    textAnchor="middle"
                    pointerEvents="none"
                  >
                    {name}
                  </text>
                  {!active && n > 0 && (
                    <text
                      className="geo-count"
                      y={compact ? 10 : 12}
                      fill={darkBg ? '#F4F4F5' : '#27272A'}
                      textAnchor="middle"
                      pointerEvents="none"
                    >
                      {n}
                    </text>
                  )}
                </g>
              )
            })}

          {box && <rect {...box} className="map-box" />}
        </svg>

        {canPick && (
          <Tip
            label={boxMode ? '取消框选' : '拖动框选多个地区'}
            shortcut={boxMode ? 'escape' : undefined}
            side="right"
          >
            <button
              type="button"
              className="brush-switch"
              aria-pressed={boxMode}
              onClick={() => {
                setHover(undefined)
                select((v) => !v)
              }}
            >
              {boxMode ? (
                <X size={14} aria-hidden="true" />
              ) : (
                <Scan size={14} aria-hidden="true" />
              )}
              <span>{boxMode ? '取消' : '框选'}</span>
            </button>
          </Tip>
        )}

        <div className="map-controls">
          <div className="map-zoom">
            <Tip label="放大地图" side="left" disabled={camera.zoom >= 6}>
              <button
                type="button"
                aria-label="放大地图"
                disabled={camera.zoom >= 6}
                onClick={() => zoom(1.48)}
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            </Tip>
            <Tip label="缩小地图" side="left" disabled={camera.zoom <= 1}>
              <button
                type="button"
                aria-label="缩小地图"
                disabled={camera.zoom <= 1}
                style={{ borderTop: '1px solid var(--border)' }}
                onClick={() => zoom(1 / 1.48)}
              >
                <Minus size={16} aria-hidden="true" />
              </button>
            </Tip>
            <Tip label="恢复地图视野" side="left" disabled={!cameraMoved}>
              <button
                type="button"
                aria-label="恢复地图视野"
                disabled={!cameraMoved}
                style={{ borderTop: '1px solid var(--border)' }}
                onClick={() => setCamera(identity)}
              >
                <RotateCcw size={14} aria-hidden="true" />
              </button>
            </Tip>
          </div>
          <Tip
            label={fullscreen ? '退出全屏' : '全屏查看地图'}
            shortcut={fullscreen ? 'escape' : undefined}
            side="left"
          >
            <button
              type="button"
              className="map-expand"
              aria-label={fullscreen ? '退出全屏' : '全屏查看地图'}
              aria-pressed={fullscreen}
              onClick={toggleFullscreen}
            >
              {fullscreen ? (
                <Minimize2 size={14} aria-hidden="true" />
              ) : (
                <Maximize2 size={14} aria-hidden="true" />
              )}
            </button>
          </Tip>
        </div>

        {boxMode && (
          <span className="brush-help" role="status">
            拖动框选地区中心点
          </span>
        )}

        {hover && hoveredGroup && preview && !boxMode ? (
          <div
            className="map-preview map-hover-card"
            style={{
              width: tipWidth,
              left: clamp(
                hover.x + (hover.x > view.w / 2 ? -tipWidth - 16 : 16),
                8,
                Math.max(8, view.w - tipWidth - 8),
              ),
              ...(hover.y > view.h / 2
                ? { bottom: clamp(view.h - hover.y - 28, 8, Math.max(8, view.h - 180)) }
                : { top: clamp(hover.y - 28, 8, Math.max(8, view.h - 180)) }),
            }}
          >
            <HoverCard
              group={hoveredGroup}
              row={preview}
              canDrill={!focus && !geo.approximate && canDrillGroup(hoveredGroup, area, layer)}
              picked={pick.includes(hoveredGroup.name)}
            />
          </div>
        ) : null}

        {!boxMode && (geo.coarseOnly || geo.approximate || focus || !canPick || layer !== 'any') && (
          <div className="atlas-scale-note">
            {geo.coarseOnly && focus
              ? `${focus} · ${rowCount.toLocaleString('zh-CN')} 条记录仅公开至${splitArea(area).length === 1 ? '省级' : '市级'}，保留上级视图`
              : geo.approximate
                ? '未匹配到精确区界，保留上级示意'
                : focus
                  ? '已聚焦至 ' + focus
                  : !canPick
                    ? '当前条件下没有更细的地区记录'
                    : '浅色区域可能含其他角色'}
          </div>
        )}
      </div>

      {!onExtensionsChange && extensions.length > 0 && !pick.length && (
        <div className="map-extensions">
          <span>未单列区界</span>
          {extensions.map((g) => (
            <button
              type="button"
              key={g.key}
              onClick={() => change({ area: g.key, pick: [] }, true)}
            >
              <MapPin size={12} aria-hidden="true" />
              <span>{g.name}</span>
              <span className="tabular-nums">· {g.items.length}</span>
            </button>
          ))}
        </div>
      )}
    </>
  )
}
