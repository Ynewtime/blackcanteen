import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowUpLeft, ChevronRight, MapPin, X } from 'lucide-react'
import {
  keyOf,
  regionOptions,
  splitArea,
  type AreaGroup,
  type AtlasFilter,
} from './atlas.ts'
import { isMunicipality } from './directoryRegions.ts'
import { AtlasCanvas } from './AtlasCanvas.tsx'
import { Segmented, SelectMenu, type SegmentedOption } from './sdk.tsx'
import type { MapPanelProps } from './workspaceTypes.ts'

const LEGEND_SWATCHES = ['#F4F4F5', '#D4D4D8', '#A1A1AA', '#52525B', '#18181B'] as const

export function MapPanel({
  filter,
  matched,
  rows,
  counts,
  byArea,
  coarser,
  chosen,
  hoveredRow,
  hoveredArea,
  onHoverArea,
  onChangeFilter,
  onOpenRow,
}: MapPanelProps) {
  const [fullscreen, setFullscreen] = useState(false)
  const [extensions, setExtensions] = useState<AreaGroup[]>([])

  const toggleFullscreen = useCallback(() => setFullscreen((v) => !v), [])

  useEffect(() => {
    if (!fullscreen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [fullscreen])

  const path = splitArea(filter.area)
  const direct = isMunicipality(path[0])

  const levels = useMemo(
    () => regionOptions(matched, filter.layer, filter.area),
    [matched, filter.layer, filter.area],
  )

  const branchCount = useMemo(
    () => [...byArea.values()].filter((g) => g.items.length > 0).length,
    [byArea],
  )
  const remaining = coarser > 0 && branchCount > 0

  const areaSummary =
    filter.pick.length > 0
      ? ` · 框选 ${filter.pick.length} 区`
      : branchCount > 0
        ? path.length === 0
          ? ` · ${branchCount} 省`
          : path.length === 1
            ? ` · ${branchCount} ${direct ? '区' : '市'}`
            : ` · ${branchCount} 区县`
        : ''

  const roleOptions: SegmentedOption<AtlasFilter['layer']>[] = useMemo(
    () => [
      {
        value: 'any',
        label: '全部',
        count: counts.any,
        title: `全部角色 · ${counts.any.toLocaleString('zh-CN')} 条`,
      },
      {
        value: 'up',
        label: '上游',
        count: counts.up,
        title: `供应商与生产商 · ${counts.up.toLocaleString('zh-CN')} 条`,
      },
      {
        value: 'buyer',
        label: '经手',
        count: counts.buyer,
        title: `下游企业与经手方 · ${counts.buyer.toLocaleString('zh-CN')} 条`,
      },
      {
        value: 'store',
        label: '受检',
        count: counts.store,
        disabled: filter.range === 'other',
        title:
          filter.range === 'other'
            ? '普通往来不含受检单位'
            : `品牌与受检商户 · ${counts.store.toLocaleString('zh-CN')} 条`,
      },
    ],
    [counts.any, counts.buyer, counts.store, counts.up, filter.range],
  )

  const hasGeoSelection = Boolean(filter.area || filter.pick.length > 0)

  return (
    <section
      className={'map-card' + (fullscreen ? ' is-fullscreen' : '')}
      aria-label="全国风险溯源地图"
    >
      <header className="map-card-head">
        <div className="map-breadcrumbs">
          <button
            type="button"
            className="map-crumb-root"
            disabled={!hasGeoSelection}
            onClick={() => onChangeFilter({ area: '', pick: [] }, true)}
          >
            <MapPin size={14} aria-hidden="true" />
            <span>全国</span>
          </button>

          {levels.map(({ name, options }, i) => {
            const isProvince = i === 0
            const levelLabel = isProvince ? '省级地区' : i === 1 && !direct ? '城市' : '区县'
            const allLabel = isProvince ? '全部省份' : i === 1 && !direct ? '全部城市' : '全部区县'
            return (
              <Fragment key={levelLabel + '-' + i}>
                <ChevronRight size={13} className="map-crumb-sep" aria-hidden="true" />
                <SelectMenu
                  compact
                  label={'地图' + levelLabel}
                  value={name}
                  searchPlaceholder={'搜索' + levelLabel + '…'}
                  options={[
                    { value: '', label: allLabel },
                    ...options.map(([value, count]) => ({ value, label: value, count })),
                  ]}
                  onChange={(value) =>
                    onChangeFilter(
                      { area: keyOf([...path.slice(0, i), ...(value ? [value] : [])]), pick: [] },
                      true,
                    )
                  }
                />
              </Fragment>
            )
          })}

          {hasGeoSelection && (
            <button
              type="button"
              className="geist-btn-ghost"
              onClick={() =>
                onChangeFilter(
                  {
                    area: filter.pick.length ? filter.area : keyOf(path.slice(0, -1)),
                    pick: [],
                  },
                  true,
                )
              }
            >
              {filter.pick.length ? (
                <X size={13} aria-hidden="true" />
              ) : (
                <ArrowUpLeft size={13} aria-hidden="true" />
              )}
              <span>{filter.pick.length ? '清除框选' : '上一级'}</span>
            </button>
          )}
        </div>

        <div className="map-card-right" style={{ maxWidth: '100%' }}>
          <div style={{ maxWidth: '100%', overflowX: 'auto', scrollbarWidth: 'none' }}>
            <Segmented
              label="按地区内的角色筛选"
              size="sm"
              value={filter.layer}
              options={roleOptions}
              onChange={(layer) => onChangeFilter({ layer })}
            />
          </div>
          <span className="map-summary tabular-nums" aria-live="polite">
            <strong>{rows.length.toLocaleString('zh-CN')}</strong> 条{areaSummary}
          </span>
        </div>
      </header>

      <AtlasCanvas
        area={filter.area}
        pick={filter.pick}
        groups={byArea}
        rowCount={rows.length}
        chosen={chosen}
        hoveredRow={hoveredRow}
        hoveredArea={hoveredArea}
        onHoverArea={onHoverArea}
        onOpenRow={onOpenRow}
        onExtensionsChange={setExtensions}
        layer={filter.layer}
        change={onChangeFilter}
        fullscreen={fullscreen}
        toggleFullscreen={toggleFullscreen}
      />

      <footer className="map-card-foot">
        <div className="map-legend-scale" aria-label="记录密度图例：从少到多">
          <span>少</span>
          <span className="map-legend-swatches" aria-hidden="true">
            {LEGEND_SWATCHES.map((color) => (
              <i key={color} style={{ backgroundColor: color }} />
            ))}
          </span>
          <span>多</span>
        </div>

        <div className="map-legend-meta">
          <span className="tabular-nums">
            {hoveredRow
              ? `预览流向：${hoveredRow.product}`
              : remaining
                ? `${coarser.toLocaleString('zh-CN')} 条仅披露至上级地区`
                : '悬浮表格行预览流向 · 行政区示意'}
          </span>
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noopener noreferrer"
          >
            © OSM
          </a>
        </div>
      </footer>

      {extensions.length > 0 && !filter.pick.length && (
        <div className="map-extensions">
          <span>未单列区界</span>
          {extensions.map((g) => (
            <button
              type="button"
              key={g.key}
              onClick={() => onChangeFilter({ area: g.key, pick: [] }, true)}
            >
              <MapPin size={12} aria-hidden="true" />
              <span>{g.name}</span>
              <span className="tabular-nums">· {g.items.length}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  )
}
