/**
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 1), and its native Map and Set
 * to Effect's collections (collections:check, 2026-11-29); no longer as its registry has it.
 *
 * @packageDocumentation
 */

"use client"

import { useAtom, useAtomMount, useAtomSet } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"
import * as Atom from "effect/reactivity/Atom"

import type { ColumnSort, ReactTable, RowData, SortDirection, SortingState } from "@tanstack/react-table"
import { Subscribe } from "@tanstack/react-table"
import { cn } from "cn"
import { ArrowDownUp, ChevronsUpDown, GripVertical, Trash2 } from "lucide-react"
import * as React from "react"

import { Badge } from "@inventory/ui/components/badge"
import { Button } from "@inventory/ui/components/button"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { SORT_ORDERS, getIsTableShortcutTarget } from "@inventory/ui/components/data-table/data-table-utils"
import { useDirection } from "@inventory/ui/components/direction"
import {
  Faceted,
  FacetedContent,
  FacetedEmpty,
  FacetedGroup,
  FacetedInput,
  FacetedItem,
  FacetedItemIndicator,
  FacetedList,
  FacetedTrigger
} from "@inventory/ui/components/faceted"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@inventory/ui/components/select"
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
  SortableOverlay
} from "@inventory/ui/components/sortable"

const SORT_SHORTCUT_KEY = "s"
const REMOVE_SORT_SHORTCUTS = ["backspace", "delete"]

/** Whether one sort menu on screen is open, made for each menu (its `useId`). */
const menuOpen = Atom.family((_instance: string) => Atom.make(false))

/** One sort menu's trigger button, set by the button's ref. */
const menuTrigger = Atom.family((_instance: string) => Atom.make<HTMLButtonElement | null>(null))

/**
 * Ctrl+Shift+S opens and closes one sort menu, from anywhere in its table (or the page, when its table is the first):
 * the listener is on the window while the menu is on screen, and goes with the atom. A disabled trigger takes no
 * shortcut, as upstream's `disabled` prop.
 */
const menuShortcut = Atom.family((instance: string) =>
  Atom.readable((get) => {
    const registry = get.registry
    function onKeyDown(event: KeyboardEvent) {
      const trigger = registry.get(menuTrigger(instance))
      if (trigger?.disabled === true) return
      const open = registry.get(menuOpen(instance))
      if (!open && !getIsTableShortcutTarget(trigger, event.target)) {
        return
      }
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        (event.target instanceof HTMLElement && event.target.contentEditable === "true")
      ) {
        return
      }

      if (Str.toLowerCase(event.key) === SORT_SHORTCUT_KEY && (event.ctrlKey || event.metaKey) && event.shiftKey) {
        event.preventDefault()
        registry.set(menuOpen(instance), !open)
      }
    }

    window.addEventListener("keydown", onKeyDown)
    get.addFinalizer(() => window.removeEventListener("keydown", onKeyDown))
  })
)

/** Which of one sort row's two lists is open, made for each row (its `useId`). */
const itemSelectors = Atom.family((_instance: string) =>
  Atom.make<{ readonly field: boolean; readonly direction: boolean }>({ field: false, direction: false })
)

interface DataTableSortMenuProps<TData extends RowData> extends React.ComponentProps<typeof PopoverContent> {
  table: ReactTable<DataTableFeatures, TData, unknown>
  disabled?: boolean
}

/**
 * Choose the columns and directions that determine row order.
 *
 * @category constructors
 */
export function DataTableSortMenu<TData extends RowData>(props: DataTableSortMenuProps<TData>) {
  return (
    <Subscribe source={props.table.atoms.sorting}>
      {(sorting) => <DataTableSortMenuContent {...props} sorting={sorting} />}
    </Subscribe>
  )
}

function DataTableSortMenuContent<TData extends RowData>({
  table,
  disabled,
  className,
  sorting,
  ...props
}: DataTableSortMenuProps<TData> & {
  sorting: SortingState
}) {
  const dir = useDirection()
  const id = React.useId()
  const labelId = React.useId()
  const descriptionId = React.useId()
  const [open, setOpen] = useAtom(menuOpen(id))
  const setTrigger = useAtomSet(menuTrigger(id))
  useAtomMount(menuShortcut(id))

  const onSortingChange = table.setSorting

  // Worked out in each draw: `sorting` and the table handed in are new in each draw that changes them.
  const labels: [string, string][] = []
  const sortingIds = HashSet.fromIterable(A.map(sorting, (s) => s.id))
  const columns: { id: string; label: string }[] = []

  for (const column of table.getAllLeafColumns()) {
    if (!column.getCanSort()) continue

    const label = column.columnDef.meta?.label ?? column.id
    labels.push(Tuple.make(column.id, label))

    if (!HashSet.has(sortingIds, column.id)) {
      columns.push({ id: column.id, label })
    }
  }
  const columnLabels = HashMap.fromIterable(labels)

  function onSortAdd() {
    const firstColumn = columns[0]
    if (firstColumn === undefined) return

    onSortingChange((prevSorting) => [...prevSorting, { id: firstColumn.id, desc: false }])
  }

  const onSortUpdate: {
    (updates: Partial<ColumnSort>): (sortId: string) => void
    (sortId: string, updates: Partial<ColumnSort>): void
  } = dual(2, (sortId: string, updates: Partial<ColumnSort>): void => {
    onSortingChange((prevSorting) =>
      A.map(prevSorting, (sort) => (sort.id === sortId ? { ...sort, ...updates } : sort))
    )
  })

  function onSortRemove(sortId: string) {
    onSortingChange((prevSorting) => A.filter(prevSorting, (item) => item.id !== sortId))
  }

  function onSortingReset() {
    onSortingChange(table.initialState.sorting)
  }

  function onTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (A.contains(REMOVE_SORT_SHORTCUTS, Str.toLowerCase(event.key)) && A.isReadonlyArrayNonEmpty(sorting)) {
      event.preventDefault()
      onSortingReset()
    }
  }

  return (
    <Sortable value={sorting} onValueChange={onSortingChange} getItemValue={(item) => item.id}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" ref={setTrigger} onKeyDown={onTriggerKeyDown} disabled={disabled}>
            <ArrowDownUp className="text-muted-foreground" />
            Sort
            {A.isReadonlyArrayNonEmpty(sorting) && (
              <Badge variant="secondary" className="h-[18.24px] px-[5.12px] font-mono text-[10.4px]">
                {sorting.length}
              </Badge>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          dir={dir}
          aria-labelledby={labelId}
          aria-describedby={descriptionId}
          className={cn(
            "flex w-full max-w-(--radix-popover-content-available-width) flex-col gap-3.5 p-4 sm:min-w-95",
            className
          )}
          {...props}
        >
          <div className="flex flex-col gap-1">
            <h4 id={labelId} className="leading-none font-medium">
              {A.isReadonlyArrayNonEmpty(sorting) ? "Sort by" : "No sorting applied"}
            </h4>
            <p
              id={descriptionId}
              className={cn("text-sm text-muted-foreground", A.isReadonlyArrayNonEmpty(sorting) && "sr-only")}
            >
              {A.isReadonlyArrayNonEmpty(sorting)
                ? "Modify sorting to organize your rows."
                : "Add sorting to organize your rows."}
            </p>
          </div>
          {A.isReadonlyArrayNonEmpty(sorting) && (
            <SortableContent asChild>
              <div role="list" className="flex max-h-75 flex-col gap-2 overflow-y-auto p-1">
                {A.map(sorting, (sort) => (
                  <DataTableSortItem
                    key={sort.id}
                    sort={sort}
                    sortItemId={`${id}-sort-${sort.id}`}
                    columns={columns}
                    columnLabels={columnLabels}
                    onSortUpdate={onSortUpdate}
                    onSortRemove={onSortRemove}
                  />
                ))}
              </div>
            </SortableContent>
          )}
          <div className="flex w-full items-center gap-2">
            <Button onClick={onSortAdd} disabled={A.isReadonlyArrayEmpty(columns)}>
              Add sort
            </Button>
            {A.isReadonlyArrayNonEmpty(sorting) && (
              <Button variant="outline" onClick={onSortingReset}>
                Reset sorting
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
      <SortableOverlay>
        <div dir={dir} className="flex items-center gap-2">
          <div className="h-8 w-45 rounded-lg bg-primary/10" />
          <div className="h-8 w-24 rounded-lg bg-primary/10" />
          <div className="size-8 shrink-0 rounded-lg bg-primary/10" />
          <div className="size-8 shrink-0 rounded-lg bg-primary/10" />
        </div>
      </SortableOverlay>
    </Sortable>
  )
}

interface DataTableSortItemProps {
  sort: ColumnSort
  sortItemId: string
  columns: { id: string; label: string }[]
  columnLabels: HashMap.HashMap<string, string>
  onSortUpdate: {
    (updates: Partial<ColumnSort>): (sortId: string) => void
    (sortId: string, updates: Partial<ColumnSort>): void
  }
  onSortRemove: (sortId: string) => void
}

function DataTableSortItem({
  sort,
  sortItemId,
  columns,
  columnLabels,
  onSortUpdate,
  onSortRemove
}: DataTableSortItemProps) {
  const dir = useDirection()
  const fieldListboxId = `${sortItemId}-field-listbox`
  const fieldTriggerId = `${sortItemId}-field-trigger`
  const directionListboxId = `${sortItemId}-direction-listbox`
  const label = O.match(HashMap.get(columnLabels, sort.id), { onNone: () => sort.id, onSome: (found) => found })

  const [{ field: showFieldSelector, direction: showDirectionSelector }, setSelectors] = useAtom(
    itemSelectors(React.useId())
  )
  const setShowFieldSelector = (open: boolean) => setSelectors((previous) => ({ ...previous, field: open }))
  const setShowDirectionSelector = (open: boolean) => setSelectors((previous) => ({ ...previous, direction: open }))

  function onItemKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) {
      return
    }

    if (showFieldSelector || showDirectionSelector) {
      return
    }

    if (A.contains(REMOVE_SORT_SHORTCUTS, Str.toLowerCase(event.key))) {
      event.preventDefault()
      onSortRemove(sort.id)
    }
  }

  return (
    <SortableItem id={sortItemId} value={sort.id} asChild>
      <div role="listitem" tabIndex={-1} className="flex items-center gap-2" onKeyDown={onItemKeyDown}>
        <Faceted
          open={showFieldSelector}
          onOpenChange={setShowFieldSelector}
          onValueChange={(columnId) => {
            if (columnId === undefined || Str.isEmpty(columnId)) return
            onSortUpdate(sort.id, { id: columnId })
          }}
        >
          <FacetedTrigger asChild>
            <Button
              id={fieldTriggerId}
              aria-controls={fieldListboxId}
              variant="outline"
              title={label}
              className="w-44 min-w-0 shrink"
            >
              <bdi className="truncate">{label}</bdi>
              <ChevronsUpDown className="opacity-50" />
            </Button>
          </FacetedTrigger>
          <FacetedContent
            dir={dir}
            id={fieldListboxId}
            className="w-auto max-w-80 min-w-(--radix-popover-trigger-width)"
          >
            <FacetedInput placeholder="Search fields..." />
            <FacetedList>
              <FacetedEmpty>No fields found.</FacetedEmpty>
              <FacetedGroup>
                {A.map(columns, (column) => (
                  <FacetedItem key={column.id} value={column.id} keywords={[column.label]}>
                    <bdi className="truncate">{column.label}</bdi>
                    <FacetedItemIndicator />
                  </FacetedItem>
                ))}
              </FacetedGroup>
            </FacetedList>
          </FacetedContent>
        </Faceted>
        <Select
          open={showDirectionSelector}
          onOpenChange={setShowDirectionSelector}
          value={sort.desc ? "desc" : "asc"}
          onValueChange={(value: SortDirection) => onSortUpdate(sort.id, { desc: value === "desc" })}
        >
          <SelectTrigger
            aria-controls={directionListboxId}
            aria-label={`${label} sort direction`}
            className="w-24 shrink-0"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent id={directionListboxId} className="min-w-(--radix-select-trigger-width)">
            <SelectGroup>
              {A.map(SORT_ORDERS, (order) => (
                <SelectItem key={order.value} value={order.value}>
                  {order.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <Button
          aria-controls={sortItemId}
          aria-label={`Remove ${label} sort`}
          variant="outline"
          size="icon"
          className="shrink-0"
          onClick={() => onSortRemove(sort.id)}
        >
          <Trash2 />
        </Button>
        <SortableItemHandle aria-label={`Reorder ${label} sort`} asChild>
          <Button variant="outline" size="icon" className="shrink-0">
            <GripVertical />
          </Button>
        </SortableItemHandle>
      </div>
    </SortableItem>
  )
}
