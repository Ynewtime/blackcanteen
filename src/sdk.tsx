import {
  useMemo,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from 'react'
import {
  createChange,
  createRovingFocus,
  definePrimitive,
  matchesSheet,
  selects,
  type ChangeDetails,
} from '@ui-sdk/core'
import { createParts } from '@ui-sdk/react/primitive'
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
  createDrawerController,
} from '@ui-sdk/react/drawer'
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from '@ui-sdk/react/dialog'
import {
  Select,
  SelectClear,
  SelectContent,
  SelectEmpty,
  SelectInput,
  SelectItem,
  SelectItemIndicator,
  SelectList,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select'
import {
  Popover,
  PopoverArrow,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
  createPopoverController,
} from '@ui-sdk/react/popover'
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'
import {
  Tabs,
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsTab,
} from '@ui-sdk/react/tabs'
import {
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipShortcut,
  TooltipTrigger,
} from '@ui-sdk/react/tooltip'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@ui-sdk/react/collapsible'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemIcon,
  CommandItemText,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@ui-sdk/react/command'
import { OverlayHost } from '@ui-sdk/react/overlays'
import {
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
  toast,
} from '@ui-sdk/react/toast'
import {
  useShortcut,
  useShortcutHint,
  shortcuts,
} from '@ui-sdk/react/shortcuts'
import {
  Pagination,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious,
} from '@ui-sdk/react/pagination'
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  CircleCheck,
  Info,
  Search,
  X,
  type LucideIcon,
} from 'lucide-react'

// Re-export raw @ui-sdk primitives for advanced composition by map-panel / table-drawer.
export {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
  createDrawerController,
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
  Select,
  SelectClear,
  SelectContent,
  SelectEmpty,
  SelectInput,
  SelectItem,
  SelectItemIndicator,
  SelectList,
  SelectTrigger,
  SelectValue,
  Popover,
  PopoverArrow,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
  createPopoverController,
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
  Tabs,
  TabsIndicator,
  TabsList,
  TabsPanel,
  TabsTab,
  Tooltip,
  TooltipArrow,
  TooltipContent,
  TooltipShortcut,
  TooltipTrigger,
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemIcon,
  CommandItemText,
  CommandList,
  CommandSeparator,
  CommandShortcut,
  Toast,
  ToastAction,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
  toast,
  useShortcut,
  useShortcutHint,
  shortcuts,
  Pagination,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious,
  matchesSheet,
}

/* -------------------------------------------------------------------------- */
/* 1. Sheet (Responsive Right / Bottom Drawer)                                */
/* -------------------------------------------------------------------------- */

export type SheetProps = {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  side?: 'right' | 'left' | 'bottom' | 'top' | 'auto'
  before?: ReactNode
  headerExtra?: ReactNode
  footer?: ReactNode
  className?: string
  width?: 'md' | 'lg' | 'wide'
  noDrag?: boolean
  children: ReactNode
}

export function Sheet({
  open,
  onClose,
  title,
  description,
  side = 'auto',
  before,
  headerExtra,
  footer,
  className = '',
  width = 'md',
  noDrag = false,
  children,
}: SheetProps) {
  const resolvedSide = side === 'auto' ? (matchesSheet() ? 'bottom' : 'right') : side
  const blockDrag = noDrag || resolvedSide === 'right' || resolvedSide === 'left'

  return (
    <Drawer
      side={resolvedSide}
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DrawerBackdrop className="geist-drawer-backdrop" />
      <DrawerContent
        initialFocus="content"
        className={['geist-sheet', `sheet-w-${width}`, className].filter(Boolean).join(' ')}
      >
        {resolvedSide === 'bottom' && <div className="sheet-grip" aria-hidden="true" />}
        <header className="sheet-head">
          {before && <div className="sheet-head-before">{before}</div>}
          <div className="sheet-head-title">
            <DrawerTitle className="sheet-title">{title}</DrawerTitle>
            {description && <DrawerDescription className="sheet-desc">{description}</DrawerDescription>}
          </div>
          <div className="sheet-head-actions">
            {headerExtra}
            <DrawerClose className="geist-icon-btn sheet-close" aria-label="关闭">
              <X size={16} aria-hidden="true" />
            </DrawerClose>
          </div>
        </header>
        <div className="sheet-body" data-drawer-no-drag={blockDrag ? '' : undefined}>
          {children}
        </div>
        {footer && <footer className="sheet-foot">{footer}</footer>}
      </DrawerContent>
    </Drawer>
  )
}

/* -------------------------------------------------------------------------- */
/* 2. ModalDialog (Centered Top-Layer Dialog)                                 */
/* -------------------------------------------------------------------------- */

export type ModalDialogProps = {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  before?: ReactNode
  footer?: ReactNode
  className?: string
  size?: 'sm' | 'md' | 'lg'
  children: ReactNode
}

export function ModalDialog({
  open,
  onClose,
  title,
  description,
  before,
  footer,
  className = '',
  size = 'md',
  children,
}: ModalDialogProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DialogBackdrop className="geist-backdrop" />
      <DialogContent
        initialFocus="content"
        className={['geist-modal', `modal-size-${size}`, className].filter(Boolean).join(' ')}
      >
        <header className="modal-head">
          {before && <div className="modal-head-before">{before}</div>}
          <div className="modal-head-title">
            <DialogTitle className="modal-title">{title}</DialogTitle>
            {description && <DialogDescription className="modal-desc">{description}</DialogDescription>}
          </div>
          <DialogClose className="geist-icon-btn" aria-label="关闭">
            <X size={16} aria-hidden="true" />
          </DialogClose>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </DialogContent>
    </Dialog>
  )
}

/* -------------------------------------------------------------------------- */
/* 3. SelectMenu (Geist Trigger + Top-Layer Listbox)                          */
/* -------------------------------------------------------------------------- */

const EMPTY_VALUE_SENTINEL = '__geist_all__'

export type SelectOption<T extends string = string> = {
  value: T
  label: string
  count?: number
  hint?: string
  dot?: string
  disabled?: boolean
}

export type SelectMenuProps<T extends string = string> = {
  value: T
  onChange: (value: T) => void
  options: readonly SelectOption<T>[]
  label: string
  placeholder?: string
  icon?: LucideIcon
  searchable?: boolean
  searchPlaceholder?: string
  active?: boolean
  compact?: boolean
  align?: 'start' | 'center' | 'end'
  sideOffset?: number
  className?: string
  disabled?: boolean
}

export function SelectMenu<T extends string = string>({
  value,
  onChange,
  options,
  label,
  placeholder,
  icon: Icon,
  searchable,
  searchPlaceholder = '筛选选项…',
  active,
  compact = false,
  align = 'start',
  sideOffset = 6,
  className = '',
  disabled = false,
}: SelectMenuProps<T>) {
  const encode = (v: string) => (v === '' ? EMPTY_VALUE_SENTINEL : v)
  const decode = (v: string | null): T => ((v === null || v === EMPTY_VALUE_SENTINEL ? '' : v) as T)

  const items = useMemo(
    () => options.map((o) => ({ value: encode(o.value), label: o.label, disabled: o.disabled })),
    [options],
  )
  const showSearch = searchable ?? options.length > 10
  const isActive = active ?? (options.length > 0 && value !== options[0].value)
  const selectedOption = options.find((o) => o.value === value)

  return (
    <Select
      items={items}
      value={encode(value)}
      onValueChange={(next) => {
        if (next !== null) onChange(decode(next))
      }}
      placeholder={placeholder}
      disabled={disabled}
    >
      <SelectTrigger
        aria-label={label}
        data-active={isActive ? '' : undefined}
        data-compact={compact ? '' : undefined}
        className={['geist-select-trigger', className].filter(Boolean).join(' ')}
      >
        {Icon && <Icon size={14} className="select-trigger-icon" aria-hidden="true" />}
        {selectedOption?.dot && (
          <span className="geist-dot" style={{ backgroundColor: selectedOption.dot }} aria-hidden="true" />
        )}
        <SelectValue className="select-trigger-value" />
        <ChevronDown size={13} className="select-trigger-chevron" aria-hidden="true" />
      </SelectTrigger>
      <SelectContent
        align={align}
        sideOffset={sideOffset}
        className="geist-select-content"
      >
        {showSearch && (
          <div className="geist-select-search">
            <Search size={13} aria-hidden="true" />
            <SelectInput aria-label={'筛选' + label} placeholder={searchPlaceholder} />
          </div>
        )}
        {showSearch && <SelectEmpty className="geist-select-empty">无匹配项</SelectEmpty>}
        <SelectList className="geist-select-list">
          {options.map((opt) => (
            <SelectItem
              key={encode(opt.value)}
              value={encode(opt.value)}
              label={opt.label}
              disabled={opt.disabled}
              className="geist-select-item"
            >
              <span className="geist-select-item-main">
                {opt.dot && (
                  <span className="geist-dot" style={{ backgroundColor: opt.dot }} aria-hidden="true" />
                )}
                <span className="geist-select-item-label">{opt.label}</span>
                {opt.hint && <span className="geist-select-item-hint">{opt.hint}</span>}
              </span>
              <span className="geist-select-item-meta">
                {opt.count !== undefined && (
                  <span className="geist-select-count tabular-nums">{opt.count.toLocaleString('zh-CN')}</span>
                )}
                <SelectItemIndicator className="geist-select-check">
                  <Check size={13} aria-hidden="true" />
                </SelectItemIndicator>
              </span>
            </SelectItem>
          ))}
        </SelectList>
      </SelectContent>
    </Select>
  )
}

/* -------------------------------------------------------------------------- */
/* 4. PopoverBox                                                              */
/* -------------------------------------------------------------------------- */

export type PopoverBoxProps = {
  trigger: ReactNode
  triggerLabel?: string
  triggerClassName?: string
  title?: string
  description?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  side?: 'top' | 'bottom' | 'left' | 'right'
  align?: 'start' | 'center' | 'end'
  sideOffset?: number
  className?: string
  children: ReactNode
}

export function PopoverBox({
  trigger,
  triggerLabel,
  triggerClassName = '',
  title,
  description,
  open,
  onOpenChange,
  side = 'bottom',
  align = 'start',
  sideOffset = 6,
  className = '',
  children,
}: PopoverBoxProps) {
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        aria-label={triggerLabel}
        className={['geist-popover-trigger', triggerClassName].filter(Boolean).join(' ')}
      >
        {trigger}
      </PopoverTrigger>
      <PopoverContent
        side={side}
        align={align}
        sideOffset={sideOffset}
        className={['geist-popover', className].filter(Boolean).join(' ')}
      >
        {title && <PopoverTitle className="geist-popover-title">{title}</PopoverTitle>}
        {description && <PopoverDescription className="geist-popover-desc">{description}</PopoverDescription>}
        {children}
      </PopoverContent>
    </Popover>
  )
}

/* -------------------------------------------------------------------------- */
/* 5. Segmented (Vercel Sliding Pill Segmented Control)                       */
/* -------------------------------------------------------------------------- */

export type SegmentedOption<T extends string = string> = {
  value: T
  label: string
  count?: number
  icon?: LucideIcon
  disabled?: boolean
  title?: string
}

export type SegmentedProps<T extends string = string> = {
  value: T
  onChange: (value: T) => void
  options: readonly SegmentedOption<T>[]
  label: string
  size?: 'sm' | 'md'
  className?: string
}

export function Segmented<T extends string = string>({
  value,
  onChange,
  options,
  label,
  size = 'sm',
  className = '',
}: SegmentedProps<T>) {
  return (
    <SegmentedControl
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onChange(next as T)
      }}
      data-size={size}
      className={['geist-segmented', className].filter(Boolean).join(' ')}
    >
      <SegmentedControlIndicator className="geist-seg-indicator" />
      {options.map((opt) => {
        const Icon = opt.icon
        return (
          <SegmentedControlItem
            key={opt.value}
            value={opt.value}
            disabled={opt.disabled}
            title={opt.title}
            className="geist-seg-item"
          >
            {Icon && <Icon size={13} aria-hidden="true" />}
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span className="geist-seg-count tabular-nums">{opt.count.toLocaleString('zh-CN')}</span>
            )}
          </SegmentedControlItem>
        )
      })}
    </SegmentedControl>
  )
}

/* -------------------------------------------------------------------------- */
/* 6. Tip (Accessible Top-Layer Tooltip with Shortcut Support)                */
/* -------------------------------------------------------------------------- */

export type TipProps = {
  label: string
  shortcut?: string
  side?: 'top' | 'bottom' | 'left' | 'right'
  align?: 'start' | 'center' | 'end'
  delay?: number
  closeOnPress?: boolean
  disabled?: boolean
  children: ReactElement
}

export function Tip({
  label,
  shortcut,
  side = 'top',
  align = 'center',
  delay = 320,
  closeOnPress = true,
  disabled = false,
  children,
}: TipProps) {
  return (
    <Tooltip delay={delay} closeOnPress={closeOnPress} shortcut={shortcut} disabled={disabled}>
      <TooltipTrigger render={children} />
      <TooltipContent side={side} align={align} sideOffset={6} className="geist-tooltip">
        <span>{label}</span>
        {shortcut && <TooltipShortcut className="geist-tooltip-kbd" />}
      </TooltipContent>
    </Tooltip>
  )
}

/* -------------------------------------------------------------------------- */
/* 7. Disclosure (Animated Collapsible Section)                               */
/* -------------------------------------------------------------------------- */

export type DisclosureProps = {
  title: ReactNode
  meta?: ReactNode
  defaultOpen?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
  children: ReactNode
}

export function Disclosure({
  title,
  meta,
  defaultOpen,
  open,
  onOpenChange,
  className = '',
  children,
}: DisclosureProps) {
  return (
    <Collapsible
      defaultOpen={defaultOpen}
      open={open}
      onOpenChange={onOpenChange}
      className={['geist-disclosure', className].filter(Boolean).join(' ')}
    >
      <CollapsibleTrigger className="geist-disclosure-trigger">
        <span className="geist-disclosure-title">{title}</span>
        <span className="geist-disclosure-right">
          {meta && <span className="geist-disclosure-meta">{meta}</span>}
          <ChevronDown size={15} className="geist-disclosure-chevron" aria-hidden="true" />
        </span>
      </CollapsibleTrigger>
      <CollapsiblePanel className="geist-disclosure-panel">
        <div className="geist-disclosure-inner">{children}</div>
      </CollapsiblePanel>
    </Collapsible>
  )
}

/* -------------------------------------------------------------------------- */
/* 8. TableRowBody & TableRowItem (Roving Keyboard Focus on <tbody>/<tr>)     */
/* -------------------------------------------------------------------------- */

type TableRowReason = 'item-press' | 'list-navigation' | 'imperative'
type TableRowOpts = {
  value?: string | null
  defaultValue?: string | null
  onValueChange?: (v: string | null, d: ChangeDetails<TableRowReason>) => void
  onActivate?: (v: string) => void
}

export const tableRowList = definePrimitive({
  name: 'table-row-list',
  options: {
    value: 'string',
    defaultValue: 'string',
    onValueChange: 'callback',
    onActivate: 'callback',
  },
  state: (o: TableRowOpts) => ({
    value: o.value ?? o.defaultValue ?? null,
    focused: o.value ?? o.defaultValue ?? null,
  }),
  sync: (o) => (o.value === undefined ? {} : { value: o.value }),
  controlled: ['value'],
  api: (ctx) => {
    const change = createChange(ctx)
    const roving = createRovingFocus<
      { value: string | null; focused: string | null },
      { value: string; disabled?: boolean }
    >(ctx, {
      slot: 'row',
      key: 'focused',
      orientation: () => 'vertical',
      remember: false,
      preferred: (i) => i.key === ctx.store.get().value,
      claims: (s, i) => s.value === null || i.key === s.value,
    })
    return {
      roving,
      select(key: string, event?: Event) {
        change('value', key, { reason: 'item-press', event })
        roving.focus(key)
      },
      keydown(event: KeyboardEvent, el: HTMLElement, key: string) {
        if (event.target !== el && (event.target as Element | null)?.closest?.('button, a, input, select, textarea')) {
          return
        }
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          ctx.options().onActivate?.(key)
          return
        }
        const moved = roving.keydown(event, el)
        if (moved && moved.key !== moved.from) {
          change('value', moved.key, { reason: 'list-navigation', event })
        }
      },
    }
  },
  slots: (slot) => ({
    root: slot({ role: 'rowgroup', attrs: () => ({}) }),
    row: slot<{ value: string; disabled?: boolean }>({
      role: 'row',
      focus: 'roving',
      keys: ['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '],
      props: { value: 'string', disabled: 'boolean' },
      selects: selects({
        focused: ({ key }) => [key, null],
        value: ({ key }) => [key, null],
      }),
      attrs: (s, p) => ({
        tabindex: p.api.roving.tabIndex(s, p),
        'aria-selected': String(s.value === p.key),
        'data-selected': s.value === p.key ? '' : undefined,
      }),
      on: {
        click: (e, { api, key }) => {
          if ((e.target as Element | null)?.closest?.('button, a, input, select, textarea')) return
          api.select(key, e)
        },
        keydown: (e, { api, el, key }) => api.keydown(e, el!, key),
      },
      bind: (el, p) => p.api.roving.bind(el, p),
    }),
  }),
})

export const { Root: TableRowBody, Row: TableRowItem } = createParts(tableRowList, {
  root: 'tbody',
  row: 'tr',
})

/* -------------------------------------------------------------------------- */
/* 9. ToastHost (Top-Layer Stacking Toasts)                                   */
/* -------------------------------------------------------------------------- */

export function ToastHost() {
  return (
    <OverlayHost
      toast={{
        side: 'top',
        align: 'center',
        className: 'geist-toast-region',
        'aria-label': '系统通知',
        children: (item) => (
          <Toast className="geist-toast">
            <CircleCheck size={15} className="geist-toast-icon" data-show="success" aria-hidden="true" />
            <Info size={15} className="geist-toast-icon" data-show="info" aria-hidden="true" />
            <AlertTriangle size={15} className="geist-toast-icon" data-show="warning" aria-hidden="true" />
            <AlertCircle size={15} className="geist-toast-icon" data-show="error" aria-hidden="true" />
            <div className="geist-toast-text">
              <ToastTitle className="geist-toast-title" />
              {item.description && <ToastDescription className="geist-toast-desc" />}
            </div>
            {item.action && <ToastAction className="geist-toast-action" />}
            <ToastClose className="geist-toast-close" aria-label="关闭通知">
              <X size={13} aria-hidden="true" />
            </ToastClose>
          </Toast>
        ),
      }}
    />
  )
}

/* -------------------------------------------------------------------------- */
/* 10. CommandDialog (⌘K / Quick Jump Command Palette)                        */
/* -------------------------------------------------------------------------- */

export type CommandDialogItem = {
  value: string
  label: string
  hint?: string
  keywords?: string[]
  icon?: LucideIcon
  shortcut?: string
  disabled?: boolean
}

export type CommandDialogGroup = {
  label: string
  items: CommandDialogItem[]
}

export type CommandDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title?: string
  placeholder?: string
  emptyText?: string
  groups?: CommandDialogGroup[]
  onAction: (value: string) => void
  searchValue?: string
  onSearchChange?: (value: string) => void
  filter?: ComponentProps<typeof Command>['filter']
  children?: ReactNode
}

export function CommandDialog({
  open,
  onOpenChange,
  title = '快速检索与跳转',
  placeholder = '输入指令、省份、品类或快捷操作…',
  emptyText = '没有匹配的快捷指令',
  groups,
  onAction,
  searchValue,
  onSearchChange,
  filter = 'contains',
  children,
}: CommandDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogBackdrop className="geist-backdrop" />
      <DialogContent className="geist-cmd-dialog" initialFocus="[data-slot='command-input']">
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <Command
          className="geist-command"
          filter={filter}
          query={searchValue}
          onQueryChange={onSearchChange ? (q) => onSearchChange(q) : undefined}
          onAction={(val) => {
            onAction(val)
            onOpenChange(false)
          }}
        >
          <div className="geist-cmd-input-row">
            <Search size={15} className="geist-cmd-search-icon" aria-hidden="true" />
            <CommandInput
              className="geist-cmd-input"
              aria-label={title}
              placeholder={placeholder}
            />
            <DialogClose className="geist-icon-btn geist-cmd-esc" aria-label="关闭快捷指令 Esc">
              <kbd className="geist-kbd" aria-hidden="true">Esc</kbd>
            </DialogClose>
          </div>
          <CommandEmpty className="geist-cmd-empty">{emptyText}</CommandEmpty>
          <CommandList className="geist-cmd-list">
            {groups
              ? groups.map((group, gi) => (
                  <div key={group.label} className="geist-cmd-group-wrap">
                    {gi > 0 && <CommandSeparator className="geist-cmd-sep" />}
                    <CommandGroup className="geist-cmd-group">
                      <CommandGroupLabel className="geist-cmd-group-label">{group.label}</CommandGroupLabel>
                      {group.items.map((item) => {
                        const Icon = item.icon
                        return (
                          <CommandItem
                            key={item.value}
                            value={item.value}
                            keywords={item.keywords}
                            shortcut={item.shortcut}
                            disabled={item.disabled}
                            className="geist-cmd-item"
                          >
                            {Icon && (
                              <CommandItemIcon className="geist-cmd-item-icon">
                                <Icon size={14} aria-hidden="true" />
                              </CommandItemIcon>
                            )}
                            <CommandItemText className="geist-cmd-item-label">{item.label}</CommandItemText>
                            {item.hint && <span className="geist-cmd-item-hint">{item.hint}</span>}
                            {item.shortcut && <CommandShortcut className="geist-kbd" />}
                          </CommandItem>
                        )
                      })}
                    </CommandGroup>
                  </div>
                ))
              : children}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
