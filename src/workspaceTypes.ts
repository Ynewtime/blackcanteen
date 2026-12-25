import type { AreaGroup, AtlasFilter, AtlasItem, Counts } from './atlas.ts'

export type FilterUpdater = (patch: Partial<AtlasFilter>, push?: boolean) => void

export type MapPanelProps = {
  filter: AtlasFilter
  /** Filtered records before geographic projection (drives region dropdown counts). */
  matched: AtlasItem[]
  /** Final ordered rows in the active geographic scope. */
  rows: AtlasItem[]
  /** Role counts in the active geographic scope. */
  counts: Counts
  /** Sub-area buckets rendered by the choropleth canvas. */
  byArea: Map<string, AreaGroup>
  /** Number of records located only at a coarser parent geography. */
  coarser: number
  /** Active/selected record in the current view. */
  chosen?: AtlasItem
  /** Record currently hovered in the DataTable (live route arc sync). */
  hoveredRow?: AtlasItem
  /** Area currently hovered on the Map. */
  hoveredArea: string
  onHoverArea: (area: string) => void
  onChangeFilter: FilterUpdater
  onResetFilter: () => void
  onOpenRow: (row: AtlasItem) => void
}

export type DataTableProps = {
  filter: AtlasFilter
  /** Final ordered rows matching all active filters and geographic scope. */
  rows: AtlasItem[]
  /** Total matched row count in the current view. */
  totalCount: number
  /** Count of non-default active filters for the reset badge. */
  activeFilterCount: number
  /** Zero-based index of the currently selected/active row in `rows`. */
  pos: number
  /** Active/selected record. */
  chosen?: AtlasItem
  /** Area currently hovered on the Map (for soft row highlighting). */
  hoveredArea: string
  /** Record ID currently hovered in the Table. */
  hoveredRowId: string
  onHoverRow: (rowId: string) => void
  onSelectRow: (rowId: string) => void
  onOpenRow: (row: AtlasItem) => void
  onChangeFilter: FilterUpdater
  onResetFilter: () => void
  /** Scroll to map and focus a specific record on the national canvas. */
  onLocateRow: (row: AtlasItem) => void
}
