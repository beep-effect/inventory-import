/**
 * Today's sort menu (`data-table-sort-menu.tsx`), carried over the table's own query: a Sort button with how many
 * keys sort the rows, and a popover of keys, each a field and Asc or Desc, removed with the bin or Backspace and
 * dragged by the grip, then "Add sort" and "Reset sorting". Ctrl+Shift+S opens it. The keys are the query's own
 * (`orderBy`); the screen writes them back.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomMount, useAtomSet } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { cn } from "cn"
import { ArrowDownUp, ChevronsUpDown, GripVertical, Trash2 } from "lucide-react"
import * as React from "react"

import { Badge } from "@inventory/ui/components/badge"
import { Button } from "@inventory/ui/components/button"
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

import { sortItemListsOf, sortMenuOpenOf, sortMenuShortcutOf, sortMenuTriggerOf } from "./DataTableSortMenu.atoms.ts"
import { focusAfterDraw } from "./FocusAfterDraw.runtime.ts"
import { getIsEditableTarget, getIsRemoveKey } from "./MenuKeys.rules.ts"
import { Said } from "./values/Said.value.ts"

/** The two directions in today's words (`SORT_ORDERS`). */
const sortOrders = [
  { value: "Asc", label: "Asc" },
  { value: "Desc", label: "Desc" }
] as const

/**
 * Which way one key sorts.
 *
 * @category models
 */
export type SortMenuDirection = (typeof sortOrders)[number]["value"]

/**
 * One key of the sort: the column it sorts by and which way.
 *
 * @category models
 */
export interface SortMenuKey {
  readonly id: string
  readonly direction: SortMenuDirection
}

/**
 * What {@link DataTableSortMenu} takes.
 *
 * @category models
 */
export interface DataTableSortMenuProps {
  /** Every column the rows can be sorted by, with its name, in the table's order. */
  readonly columns: ReadonlyArray<{ readonly id: string; readonly label: string }>
  readonly keys: ReadonlyArray<SortMenuKey>
  readonly disabled?: boolean
  readonly align?: "start" | "center" | "end"
  /** The keys as the menu lists them next (added, changed, dragged or removed). */
  readonly onChange: (keys: ReadonlyArray<SortMenuKey>) => void
  /** "Reset sorting": the table's own sort again. */
  readonly onReset: () => void
}

/**
 * The table's sort menu.
 *
 * @category constructors
 */
export const DataTableSortMenu = ({
  columns: sortable,
  keys: sorting,
  disabled,
  align,
  onChange: onSortingChange,
  onReset: onSortingReset
}: DataTableSortMenuProps) => {
  const dir = useDirection()
  const id = React.useId()
  const labelId = React.useId()
  const descriptionId = React.useId()
  const [open, setOpen] = useAtom(sortMenuOpenOf(id))
  const setTrigger = useAtomSet(sortMenuTriggerOf(id))
  useAtomMount(sortMenuShortcutOf(id))

  // Worked out in each draw: the columns not sorting the rows yet, as today's list offers them.
  const columns = A.filter(sortable, (column) => !A.some(sorting, (sort) => sort.id === column.id))
  // A column's label, else its key as written.
  const labelOf = (sortId: string) =>
    A.findFirst(sortable, (column) => column.id === sortId).pipe(
      O.match({
        onNone: () => Said.cases.AsWritten.make({ text: sortId }),
        onSome: (column) => Said.cases.InWords.make({ text: column.label })
      })
    ).text

  function onSortAdd() {
    O.match(A.head(columns), {
      onNone: () => undefined,
      onSome: (firstColumn) => onSortingChange(A.append(sorting, { id: firstColumn.id, direction: "Asc" }))
    })
  }

  const onSortUpdate: {
    (updates: Partial<SortMenuKey>): (sortId: string) => void
    (sortId: string, updates: Partial<SortMenuKey>): void
  } = dual(2, (sortId: string, updates: Partial<SortMenuKey>): void =>
    onSortingChange(A.map(sorting, (sort) => (sort.id === sortId ? { ...sort, ...updates } : sort)))
  )

  // The popover's content, where focus goes once a Remove or "Reset sorting" has left it.
  const contentId = `${id}-content`
  const content = () => document.getElementById(contentId)

  function onSortRemove(sortId: string) {
    const left = A.filter(sorting, (item) => item.id !== sortId)
    // The next key's Remove (the one before when the last went), else "Add sort".
    const after = A.findFirstIndex(sorting, (item) => item.id === sortId)
    const next = after.pipe(
      O.flatMap((at) => A.get(left, at)),
      O.orElse(() => A.last(left))
    )
    onSortingChange(left)
    focusAfterDraw(
      content(),
      A.appendAll(
        O.match(next, { onNone: () => [], onSome: (key) => [`[aria-label="Remove ${labelOf(key.id)} sort"]`] }),
        ["[data-sort-add]"]
      )
    )
  }

  function onReset() {
    onSortingReset()
    focusAfterDraw(content(), ["[data-sort-add]"])
  }

  function onTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (getIsRemoveKey(event) && A.isReadonlyArrayNonEmpty(sorting)) {
      event.preventDefault()
      onSortingReset()
    }
  }

  return (
    <Sortable<SortMenuKey>
      value={A.fromIterable(sorting)}
      onValueChange={onSortingChange}
      getItemValue={(item: SortMenuKey) => item.id}
    >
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
          className="flex w-full max-w-(--radix-popover-content-available-width) flex-col gap-3.5 p-4 sm:min-w-95"
          align={align}
          collisionPadding={16}
          id={contentId}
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
                    label={labelOf(sort.id)}
                    sortItemId={`${id}-sort-${sort.id}`}
                    columns={columns}
                    onSortUpdate={onSortUpdate}
                    onSortRemove={onSortRemove}
                  />
                ))}
              </div>
            </SortableContent>
          )}
          <div className="flex w-full items-center gap-2">
            <Button data-sort-add="" onClick={onSortAdd} disabled={A.isReadonlyArrayEmpty(columns)}>
              Add sort
            </Button>
            {A.isReadonlyArrayNonEmpty(sorting) && (
              <Button variant="outline" onClick={onReset}>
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
  readonly sort: SortMenuKey
  readonly label: string
  readonly sortItemId: string
  readonly columns: ReadonlyArray<{ readonly id: string; readonly label: string }>
  readonly onSortUpdate: {
    (updates: Partial<SortMenuKey>): (sortId: string) => void
    (sortId: string, updates: Partial<SortMenuKey>): void
  }
  readonly onSortRemove: (sortId: string) => void
}

function DataTableSortItem({ sort, label, sortItemId, columns, onSortUpdate, onSortRemove }: DataTableSortItemProps) {
  const dir = useDirection()
  const fieldListboxId = `${sortItemId}-field-listbox`
  const fieldTriggerId = `${sortItemId}-field-trigger`
  const directionListboxId = `${sortItemId}-direction-listbox`

  const [{ field: showFieldSelector, direction: showDirectionSelector }, setSelectors] = useAtom(
    sortItemListsOf(React.useId())
  )
  const setShowFieldSelector = (open: boolean) => setSelectors((previous) => ({ ...previous, field: open }))
  const setShowDirectionSelector = (open: boolean) => setSelectors((previous) => ({ ...previous, direction: open }))

  function onItemKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (getIsEditableTarget(event.target)) return
    if (showFieldSelector || showDirectionSelector) return

    if (getIsRemoveKey(event)) {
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
          onValueChange={(picked) =>
            O.fromUndefinedOr(picked).pipe(
              O.filter(Str.isNonEmpty),
              O.match({
                onNone: () => undefined,
                onSome: (columnId) => onSortUpdate(sort.id, { id: columnId })
              })
            )
          }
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
          value={sort.direction}
          onValueChange={(value: SortMenuDirection) => onSortUpdate(sort.id, { direction: value })}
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
              {A.map(sortOrders, (order) => (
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
