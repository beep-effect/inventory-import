/**
 * Edits the active table filters. Each condition uses a column, an operator supported by that column and the
 * value that operator requires.
 *
 * @packageDocumentation
 */

"use client"

import { useAtom, useAtomMount, useAtomSet } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import type { Column, ReactTable, RowData } from "@tanstack/react-table"
import { cn } from "cn"
import { CalendarIcon, ChevronsUpDown, GripVertical, ListFilter, Trash2 } from "lucide-react"
import * as React from "react"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { dateOfIsoDay, isoDayOf } from "@inventory/ui/Dates.rules"
import { kitActions } from "@inventory/ui/KitActions.data"
import { tableParts } from "@inventory/ui/components/TableParts.data"
import { Badge } from "@inventory/ui/components/badge"
import { Button } from "@inventory/ui/components/button"
import { Calendar } from "@inventory/ui/components/calendar"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { DataTableRangeFilter } from "@inventory/ui/components/data-table/data-table-range-filter"
import type { ColumnFilterItem, JoinOperator } from "@inventory/ui/components/data-table/data-table-types"
import {
  FilterOperators,
  FilterVariants,
  JOIN_OPERATORS,
  coerceFilterValue,
  getColumnSelectOptions,
  getDateFilterLabel,
  getDefaultFilter,
  getFilterDateValue,
  getFilterDates,
  getFilterOperators,
  getIsEditableTarget,
  getIsTableShortcutTarget,
  getIsValuelessOperator,
  getSelectFilterValue
} from "@inventory/ui/components/data-table/data-table-utils"
import { generateId } from "@inventory/ui/components/data-table/id"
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
  FacetedTrigger,
  FacetedValue
} from "@inventory/ui/components/faceted"
import { Input } from "@inventory/ui/components/input"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@inventory/ui/components/select"
import { Sortable, SortableContent, SortableItem, SortableItemHandle } from "@inventory/ui/components/sortable"

const JoinOperators = LiteralKit(JOIN_OPERATORS)

const FILTER_SHORTCUT_KEY = "f"
const REMOVE_FILTER_SHORTCUTS = ["backspace", "delete"]

type FilterUpdate = Partial<Omit<ColumnFilterItem, "filterId">>
type FilterSelector = "field" | "operator" | "value"

/** Whether one filter menu on screen is open, made for each menu (its `useId`). */
const menuOpen = Atom.family((_instance: string) => Atom.make(false))

/** One filter menu's trigger button, set by the button's ref. */
const menuTrigger = Atom.family((_instance: string) => Atom.make<HTMLButtonElement | null>(null))

/**
 * Ctrl+Shift+F opens and closes one filter menu, from anywhere in its table (or the page, when its table is the
 * first): the listener is on the window while the menu is on screen, and goes with the atom. A disabled trigger takes
 * no shortcut, as upstream's `disabled` prop.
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
      if (getIsEditableTarget(event.target)) return
      if (Str.toLowerCase(event.key) !== FILTER_SHORTCUT_KEY || !(event.ctrlKey || event.metaKey) || !event.shiftKey) {
        return
      }

      event.preventDefault()
      registry.set(menuOpen(instance), !open)
    }

    window.addEventListener("keydown", onKeyDown)
    get.addFinalizer(() => window.removeEventListener("keydown", onKeyDown))
  })
)

/** Which of one filter row's lists is open, made for each row (its `useId`). */
const activeSelectorOf = Atom.family((_instance: string) => Atom.make<FilterSelector | null>(null))

interface DataTableFilterMenuProps<TData extends RowData> extends React.ComponentProps<typeof PopoverContent> {
  table: ReactTable<DataTableFeatures, TData, unknown>
  disabled?: boolean
}

/**
 * Create and manage the conditions used to filter the table.
 *
 * @category constructors
 */
export function DataTableFilterMenu<TData extends RowData>({ table, ...props }: DataTableFilterMenuProps<TData>) {
  return (
    <table.Subscribe
      selector={(state) => ({
        filters: table.getColumnFilterItems(),
        joinOperator: state.joinOperator
      })}
    >
      {({ filters, joinOperator }) => (
        <DataTableFilterMenuContent table={table} filters={filters} joinOperator={joinOperator} {...props} />
      )}
    </table.Subscribe>
  )
}

interface DataTableFilterMenuContentProps<TData extends RowData> extends DataTableFilterMenuProps<TData> {
  filters: ColumnFilterItem[]
  joinOperator: JoinOperator
}

function DataTableFilterMenuContent<TData extends RowData>({
  table,
  filters,
  joinOperator,
  disabled,
  ...props
}: DataTableFilterMenuContentProps<TData>) {
  const dir = useDirection()
  const id = React.useId()
  const labelId = React.useId()
  const descriptionId = React.useId()
  const [open, setOpen] = useAtom(menuOpen(id))
  const setTrigger = useAtomSet(menuTrigger(id))
  const addButtonRef = React.useRef<HTMLButtonElement>(null)
  useAtomMount(menuShortcut(id))

  // Worked out in each draw: the table handed in is a new object in each draw of its owner, so upstream's memo on it
  // never kept anything.
  const columns = A.filter(table.getAllLeafColumns(), (column) => column.getCanFilter())

  const hasFilters = A.isReadonlyArrayNonEmpty(filters)

  function onFilterAdd() {
    const column = columns[0]
    if (column === undefined) return

    table.addColumnFilter({
      ...getDefaultFilter(column),
      filterId: generateId({ length: 8 }, {})
    })
  }

  const onFilterUpdate: {
    (updates: FilterUpdate): (filterId: string) => void
    (filterId: string, updates: FilterUpdate): void
  } = dual(2, (filterId: string, updates: FilterUpdate): void => {
    table.updateColumnFilter(filterId, updates)
  })

  function onFilterRemove(filterId: string) {
    table.removeColumnFilter(filterId)
    addButtonRef.current?.focus()
  }

  function onFiltersReset() {
    table.resetColumnFilters(true)
    table.resetJoinOperator()
  }

  function onTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    const lastFilter = O.getOrUndefined(A.last(filters))
    if (lastFilter === undefined || !getIsRemoveKey(event)) return

    event.preventDefault()
    onFilterRemove(lastFilter.filterId)
  }

  return (
    <Sortable
      value={filters}
      onValueChange={(value) => table.setColumnFilters(value)}
      getItemValue={(item) => item.filterId}
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={<Button variant="outline" ref={setTrigger} onKeyDown={onTriggerKeyDown} disabled={disabled} />}
        >
          <ListFilter className={tableParts.DataTableFilterMenuContent.className} />
          Filter
          {hasFilters && (
            <Badge variant="secondary" className="h-[18.24px] px-[5.12px] font-mono text-[10.4px]">
              {filters.length}
            </Badge>
          )}
        </PopoverTrigger>
        <PopoverContent
          dir={dir}
          aria-describedby={descriptionId}
          aria-labelledby={labelId}
          className="flex w-full max-w-(--available-width) flex-col gap-3.5 p-4 sm:min-w-95"
          {...props}
        >
          <div className="flex flex-col gap-1">
            <h4 id={labelId} className="leading-none font-medium">
              {hasFilters ? "Filters" : "No filters applied"}
            </h4>
            <p id={descriptionId} className={cn("text-sm text-muted-foreground", hasFilters && "sr-only")}>
              {hasFilters ? "Modify filters to refine your rows." : "Add filters to refine your rows."}
            </p>
          </div>
          {hasFilters && (
            <SortableContent
              render={
                <div
                  role="list"
                  className="grid max-h-75 grid-cols-[minmax(4.5rem,auto)_auto_8rem_minmax(10rem,max-content)_auto_auto] gap-x-2 gap-y-2 overflow-y-auto p-1 max-md:max-h-[60svh] max-md:grid-cols-[minmax(4.5rem,auto)_minmax(0,1fr)_auto_auto] max-md:gap-y-4"
                />
              }
            >
              {A.map(filters, (filter, index) => (
                <DataTableFilterItem<TData>
                  key={filter.filterId}
                  filter={filter}
                  index={index}
                  filterItemId={`${id}-filter-${filter.filterId}`}
                  joinOperator={joinOperator}
                  columns={columns}
                  onJoinOperatorChange={(value) => table.setJoinOperator(value)}
                  onFilterUpdate={onFilterUpdate}
                  onFilterRemove={onFilterRemove}
                />
              ))}
            </SortableContent>
          )}
          <div className="flex w-full items-center gap-2">
            <Button ref={addButtonRef} onClick={onFilterAdd}>
              Add filter
            </Button>
            {hasFilters && (
              <Button variant="outline" onClick={onFiltersReset}>
                Reset filters
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </Sortable>
  )
}

function getIsRemoveKey(event: React.KeyboardEvent) {
  return A.contains(REMOVE_FILTER_SHORTCUTS, Str.toLowerCase(event.key))
}

interface DataTableFilterItemProps<TData extends RowData> {
  filter: ColumnFilterItem
  index: number
  filterItemId: string
  joinOperator: JoinOperator
  columns: Column<DataTableFeatures, TData>[]
  onJoinOperatorChange: (value: JoinOperator) => void
  onFilterUpdate: {
    (updates: FilterUpdate): (filterId: string) => void
    (filterId: string, updates: FilterUpdate): void
  }
  onFilterRemove: (filterId: string) => void
}

function DataTableFilterItem<TData extends RowData>({
  filter,
  index,
  filterItemId,
  joinOperator,
  columns,
  onJoinOperatorChange,
  onFilterUpdate,
  onFilterRemove
}: DataTableFilterItemProps<TData>) {
  const [activeSelector, setActiveSelector] = useAtom(activeSelectorOf(React.useId()))

  const column = O.getOrUndefined(A.findFirst(columns, (column) => column.id === filter.id))
  if (column === undefined) return null

  const label = column.columnDef.meta?.label ?? column.id

  function getSelectorProps(selector: FilterSelector) {
    return {
      open: activeSelector === selector,
      onOpenChange: (open: boolean) => setActiveSelector(open ? selector : null)
    }
  }

  function onItemKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (activeSelector !== null || getIsEditableTarget(event.target)) return
    if (!getIsRemoveKey(event)) return

    event.preventDefault()
    onFilterRemove(filter.filterId)
  }

  return (
    <SortableItem
      value={filter.filterId}
      render={
        <div
          id={filterItemId}
          role="listitem"
          tabIndex={-1}
          className={tableParts.DataTableFilterItem.className}
          onKeyDown={onItemKeyDown}
        />
      }
    >
      <div className="min-w-18 text-center">
        <FilterJoinOperator index={index} joinOperator={joinOperator} onJoinOperatorChange={onJoinOperatorChange} />
      </div>
      <FilterFieldSelector
        filter={filter}
        column={column}
        columns={columns}
        onFilterUpdate={onFilterUpdate}
        {...getSelectorProps("field")}
      />
      <FilterOperatorSelector
        filter={filter}
        label={label}
        onFilterUpdate={onFilterUpdate}
        {...getSelectorProps("operator")}
      />
      <div className="w-full min-w-0 max-md:col-span-3 max-md:col-start-2 max-md:row-start-3">
        <FilterValueInput
          filter={filter}
          column={column}
          inputId={`${filterItemId}-input`}
          onFilterUpdate={onFilterUpdate}
          {...getSelectorProps("value")}
        />
      </div>
      <Button
        aria-controls={filterItemId}
        aria-label={`Remove ${label} filter`}
        variant="outline"
        size="icon"
        className="max-md:col-start-3 max-md:row-start-1"
        onClick={() => onFilterRemove(filter.filterId)}
      >
        <Trash2 />
      </Button>
      <SortableItemHandle
        aria-label={`Reorder ${label} filter`}
        render={<Button variant="outline" size="icon" className="max-md:col-start-4 max-md:row-start-1" />}
      >
        <GripVertical />
      </SortableItemHandle>
    </SortableItem>
  )
}

interface FilterJoinOperatorProps {
  index: number
  joinOperator: JoinOperator
  onJoinOperatorChange: (value: JoinOperator) => void
}

function FilterJoinOperator({ index, joinOperator, onJoinOperatorChange }: FilterJoinOperatorProps) {
  if (index === 0) {
    return <span className={tableParts.FilterJoinOperator.className}>{tableParts.FilterJoinOperator.text}</span>
  }

  if (index > 1) {
    return <span className="text-sm text-muted-foreground">{joinOperator}</span>
  }

  return (
    <Select
      value={joinOperator}
      items={[...JOIN_OPERATORS]}
      onValueChange={(value) => {
        if (JoinOperators.is(value)) onJoinOperatorChange(value)
      }}
    >
      <SelectTrigger aria-label={kitActions.SelectJoinOperator.label} className="lowercase">
        <SelectValue placeholder={joinOperator} />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} className="min-w-(--anchor-width) lowercase">
        <SelectGroup>
          {A.map(JOIN_OPERATORS, (joinOperator) => (
            <SelectItem key={joinOperator} value={joinOperator}>
              {joinOperator}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

interface FilterSelectorProps {
  filter: ColumnFilterItem
  open: boolean
  onOpenChange: (open: boolean) => void
  onFilterUpdate: {
    (updates: FilterUpdate): (filterId: string) => void
    (filterId: string, updates: FilterUpdate): void
  }
}

interface FilterFieldSelectorProps<TData extends RowData> extends FilterSelectorProps {
  column: Column<DataTableFeatures, TData>
  columns: Column<DataTableFeatures, TData>[]
}

function FilterFieldSelector<TData extends RowData>({
  filter,
  column,
  columns,
  open,
  onOpenChange,
  onFilterUpdate
}: FilterFieldSelectorProps<TData>) {
  const dir = useDirection()
  const label = column.columnDef.meta?.label ?? "Select field"
  return (
    <Faceted
      open={open}
      onOpenChange={onOpenChange}
      value={filter.id}
      items={A.map(columns, (column) => ({ value: column.id, label: column.columnDef.meta?.label ?? column.id }))}
      onValueChange={(columnId) => {
        const column = O.getOrUndefined(A.findFirst(columns, (column) => column.id === columnId))
        if (column !== undefined) {
          onFilterUpdate(filter.filterId, getDefaultFilter(column))
        }
      }}
    >
      <FacetedTrigger
        aria-label={`${label} filter field`}
        render={
          <Button
            variant="outline"
            title={column.columnDef.meta?.label}
            className={tableParts.FilterFieldSelector.className}
          />
        }
      >
        <bdi className="truncate">{label}</bdi>
        <ChevronsUpDown className="opacity-50" />
      </FacetedTrigger>
      <FacetedContent dir={dir} className="w-auto max-w-80 min-w-40">
        <FacetedInput placeholder="Search fields..." />
        <FacetedEmpty>No fields found.</FacetedEmpty>
        <FacetedList>
          <FacetedGroup>
            {A.map(columns, (column) => (
              <FacetedItem key={column.id} value={column.id}>
                <bdi className="truncate">{column.columnDef.meta?.label ?? column.id}</bdi>
                <FacetedItemIndicator />
              </FacetedItem>
            ))}
          </FacetedGroup>
        </FacetedList>
      </FacetedContent>
    </Faceted>
  )
}

interface FilterOperatorSelectorProps extends FilterSelectorProps {
  label: string
}

function FilterOperatorSelector({ filter, label, open, onOpenChange, onFilterUpdate }: FilterOperatorSelectorProps) {
  return (
    <Select
      open={open}
      onOpenChange={onOpenChange}
      value={filter.operator}
      items={A.map(getFilterOperators(filter.variant), ({ value, label: operatorLabel }) => ({
        value,
        label: operatorLabel
      }))}
      onValueChange={(operator) => {
        if (!FilterOperators.is(operator)) return
        onFilterUpdate(filter.filterId, {
          operator,
          value: coerceFilterValue(filter.value, operator)
        })
      }}
    >
      <SelectTrigger aria-label={`${label} filter operator`} className={tableParts.FilterOperatorSelector.className}>
        <div className="truncate">
          <SelectValue placeholder={filter.operator} />
        </div>
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {A.map(getFilterOperators(filter.variant), (operator) => (
            <SelectItem key={operator.value} value={operator.value} className="lowercase">
              {operator.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

interface FilterValueInputProps<TData extends RowData> extends FilterSelectorProps {
  column: Column<DataTableFeatures, TData>
  inputId: string
}

function FilterValueInput<TData extends RowData>(props: FilterValueInputProps<TData>) {
  const { filter, column, inputId, onFilterUpdate } = props
  const columnMeta = column.columnDef.meta

  if (getIsValuelessOperator(filter.operator)) {
    return (
      <div
        id={inputId}
        role="status"
        aria-label={`${columnMeta?.label ?? column.id} filter is ${
          filter.operator === "isEmpty" ? "empty" : "not empty"
        }`}
        aria-live="polite"
        className={tableParts.FilterValueInput.className}
      />
    )
  }

  // Text and numbers share one box (or two, for a range).
  const typed = () => {
    if (filter.operator === "isBetween") {
      return <DataTableRangeFilter filter={filter} column={column} inputId={inputId} onFilterUpdate={onFilterUpdate} />
    }

    return (
      <Input
        // Local change: keyed by the column, so choosing another field starts with an empty box. The box is
        // uncontrolled, and without the key it kept showing the old field's text after that value was cleared.
        key={filter.id}
        id={inputId}
        type={filter.variant === "text" ? "text" : "number"}
        aria-label={`${columnMeta?.label ?? column.id} filter value`}
        inputMode={filter.variant === "text" ? undefined : "numeric"}
        placeholder={columnMeta?.placeholder ?? "Enter a value..."}
        {...(typeof filter.value === "string" ? { defaultValue: filter.value } : {})}
        onChange={(event) => onFilterUpdate(filter.filterId, { value: event.target.value })}
      />
    )
  }

  return FilterVariants.match(filter.variant, {
    text: typed,
    number: typed,
    boolean: () => <BooleanFilterValue {...props} />,
    select: () => <SelectFilterValue {...props} />,
    date: () => <DateFilterValue {...props} />
  })
}

function BooleanFilterValue<TData extends RowData>({
  filter,
  column,
  inputId,
  open,
  onOpenChange,
  onFilterUpdate
}: FilterValueInputProps<TData>) {
  return (
    <Select
      open={open}
      onOpenChange={onOpenChange}
      value={typeof filter.value === "string" ? filter.value : null}
      items={booleanItems}
      onValueChange={(value) => {
        if (P.isString(value)) onFilterUpdate(filter.filterId, { value })
      }}
    >
      <SelectTrigger
        id={inputId}
        aria-label={`${column.columnDef.meta?.label ?? column.id} boolean filter`}
        className={tableParts.BooleanFilterValue.className}
      >
        <SelectValue placeholder="Select value" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {/* Local change: "Yes" and "No", the words this app shows for these values everywhere else. */}
          <SelectItem value="true">Yes</SelectItem>
          <SelectItem value="false">No</SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

function SelectFilterValue<TData extends RowData>({
  filter,
  column,
  inputId,
  open,
  onOpenChange,
  onFilterUpdate
}: FilterValueInputProps<TData>) {
  const dir = useDirection()
  const columnMeta = column.columnDef.meta
  const multiple = filter.operator === "inArray" || filter.operator === "notInArray"

  const selected = getSelectFilterValue(filter)
  // One body for both kinds: ui-sdk's Select types `value` by `multiple`, so each kind gets its own root.
  const facetedBody = (
    <>
      <FacetedTrigger
        render={
          <Button
            id={inputId}
            aria-label={`${columnMeta?.label ?? column.id} filter value${multiple ? "s" : ""}`}
            variant="outline"
            className={tableParts.SelectFilterValue.className}
          />
        }
      >
        <FacetedValue placeholder={columnMeta?.placeholder ?? `Select option${multiple ? "s" : ""}...`} />
      </FacetedTrigger>
      <FacetedContent dir={dir} className="w-50">
        <FacetedInput
          aria-label={`Search ${columnMeta?.label ?? column.id} options`}
          placeholder={columnMeta?.placeholder ?? "Search options..."}
        />
        <FacetedEmpty>No options found.</FacetedEmpty>
        <FacetedList>
          <FacetedGroup>
            {A.map(getColumnSelectOptions(columnMeta), (option) => (
              <FacetedItem key={option.value} value={option.value}>
                {option.icon && <option.icon />}
                <bdi className="flex-1 truncate">{option.label}</bdi>
                <FacetedItemIndicator>{option.count}</FacetedItemIndicator>
              </FacetedItem>
            ))}
          </FacetedGroup>
        </FacetedList>
      </FacetedContent>
    </>
  )

  return multiple ? (
    <Faceted
      multiple
      value={A.isArray(selected) ? selected : []}
      open={open}
      onOpenChange={onOpenChange}
      // An array with `multiple`, one value or `null` without; nothing chosen is the empty text, as before.
      onValueChange={(value: unknown) =>
        onFilterUpdate(filter.filterId, {
          value: A.isArray(value) ? A.filter(value, P.isString) : P.isString(value) ? value : ""
        })
      }
      items={A.map(getColumnSelectOptions(columnMeta), ({ value, label }) => ({ value, label }))}
    >
      {facetedBody}
    </Faceted>
  ) : (
    <Faceted
      value={P.isString(selected) ? selected : null}
      open={open}
      onOpenChange={onOpenChange}
      // An array with `multiple`, one value or `null` without; nothing chosen is the empty text, as before.
      onValueChange={(value: unknown) =>
        onFilterUpdate(filter.filterId, {
          value: A.isArray(value) ? A.filter(value, P.isString) : P.isString(value) ? value : ""
        })
      }
      items={A.map(getColumnSelectOptions(columnMeta), ({ value, label }) => ({ value, label }))}
    >
      {facetedBody}
    </Faceted>
  )
}

function DateFilterValue<TData extends RowData>({
  filter,
  column,
  inputId,
  open,
  onOpenChange,
  onFilterUpdate
}: FilterValueInputProps<TData>) {
  const dir = useDirection()
  const label = column.columnDef.meta?.label ?? column.id
  const [startDate, endDate] = getFilterDates(filter.value)

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <Button
            id={inputId}
            aria-label={`${label} date filter`}
            variant="outline"
            className={cn(tableParts.DateFilterValue.className, startDate === undefined && "text-muted-foreground")}
          />
        }
      >
        <CalendarIcon />
        <bdi className="truncate">{getDateFilterLabel(filter) ?? "Pick a date"}</bdi>
      </PopoverTrigger>
      <PopoverContent
        dir={dir}
        align="start"
        className="w-auto p-0"
        // The calendar's day with the tab stop (the chosen day, else today) takes focus on open, as `autoFocus` did.
        initialFocus="[data-slot=calendar-day][tabindex='0']"
      >
        {filter.operator === "isBetween" ? (
          <Calendar
            aria-label={`Select ${label} date range`}
            captionLayout="dropdown"
            mode="range"
            value={startDate === undefined ? null : [isoDayOf(startDate), isoDayOf(endDate ?? startDate)]}
            onValueChange={(range) =>
              onFilterUpdate(filter.filterId, {
                value: A.isArray(range) ? A.map(range, (day) => getFilterDateValue(dateOfDay(day))) : []
              })
            }
          />
        ) : (
          <Calendar
            aria-label={`Select ${label} date`}
            captionLayout="dropdown"
            mode="single"
            value={startDate === undefined ? null : isoDayOf(startDate)}
            onValueChange={(day) => {
              onFilterUpdate(filter.filterId, {
                value: getFilterDateValue(dateOfDay(day))
              })
              onOpenChange(false)
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  )
}

// The local date of a calendar's ISO day; anything else (`null`, text that is not a day) is no date.
function dateOfDay(day: unknown): Date | undefined {
  return P.isString(day) ? O.getOrUndefined(dateOfIsoDay(day)) : undefined
}

// Local change: "Yes" and "No", the words this app shows for these values everywhere else.
const booleanItems = [
  { value: "true", label: "Yes" },
  { value: "false", label: "No" }
]
