/**
 * Today's filter menu (`data-table-filter-menu.tsx`), carried over the table's own query: a Filter button with how
 * many rows it holds, and a popover of rows, each "Where / and / or", a field, a comparison in today's words and a
 * value box for the column's kind, removed with the bin or Backspace and dragged by the grip, then "Add filter" and
 * "Reset filters". Ctrl+Shift+F opens it. Each row is a condition of the query or one still being written
 * (`FilterMenuRow`); the screen keeps them and writes the query (`FilterMenu.rules.ts`).
 *
 * @packageDocumentation
 */
import { useAtom, useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import { cn } from "cn"
import { CalendarIcon, ChevronsUpDown, GripVertical, ListFilter, Trash2 } from "lucide-react"
import * as React from "react"

import type { ConditionKind, ConditionOperator, Join } from "@beep/table-schema/Condition"
import { NoValueOperator, SeveralValueOperator, TwoValueOperator } from "@beep/table-schema/Condition"

import { Badge } from "@inventory/ui/components/badge"
import { Button } from "@inventory/ui/components/button"
import { Calendar } from "@inventory/ui/components/calendar"
import { oneTimer } from "@inventory/ui/components/data-table/data-table-state"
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
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
  SortableOverlay
} from "@inventory/ui/components/sortable"

import { DataTableRangeFilter } from "./DataTableRangeFilter.component.tsx"
import { draftOf, textsFor } from "./FilterMenu.rules.ts"
import { getIsEditableTarget, getIsRemoveKey, getIsTableShortcutTarget } from "./MenuKeys.rules.ts"
import { dateOfDay, dayOfDate, daysLabel } from "./RangeFilter.rules.ts"
import type { FilterMenuRow } from "./values/FilterMenu.value.ts"
import type { RowDraft } from "./values/FilterMenu.value.ts"

const FILTER_SHORTCUT_KEY = "f"

// The pause after the last key before a typed value filters the rows, as today's table waits (`use-data-table.ts`).
const TYPING_PAUSE_MS = 300

type FilterSelector = "field" | "operator" | "value"

const isNoValue = S.is(NoValueOperator)
const isSeveral = S.is(SeveralValueOperator)
const isTwo = S.is(TwoValueOperator)

/** Whether one filter menu on screen is open, made for each menu (its `useId`). */
const menuOpen = Atom.family((_instance: string) => Atom.make(false))

/** One filter menu's trigger button, set by the button's ref. */
const menuTrigger = Atom.family((_instance: string) => Atom.make<HTMLButtonElement | null>(null))

/**
 * Ctrl+Shift+F opens and closes one filter menu, from anywhere in its table (or the page, when its table is the
 * first): the listener is on the window while the menu is on screen, and goes with the atom. A disabled trigger takes
 * no shortcut, as today's `disabled` prop.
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

/**
 * One value a list offers: the key it is picked by, its words and how many rows it would show.
 *
 * @category models
 */
export interface FilterMenuOption {
  readonly value: string
  readonly label: string
  readonly count: number | undefined
}

/**
 * One column the menu filters: its field, the kind of value it holds, the comparisons it offers in today's words,
 * and the values a list offers (for a column read as a list of values, or a list's elements).
 *
 * @category models
 */
export interface FilterMenuColumn {
  readonly id: string
  readonly label: string
  readonly kind: ConditionKind
  readonly operators: A.NonEmptyReadonlyArray<{ readonly value: ConditionOperator; readonly label: string }>
  readonly options: ReadonlyArray<FilterMenuOption>
}

/**
 * What {@link DataTableFilterMenu} takes.
 *
 * @category models
 */
export interface DataTableFilterMenuProps {
  readonly columns: ReadonlyArray<FilterMenuColumn>
  readonly rows: ReadonlyArray<FilterMenuRow>
  readonly join: Join
  /** The reader's language as an Intl locale: a picked day reads in its words on the filter's button. */
  readonly locale: string
  readonly disabled?: boolean
  readonly align?: "start" | "center" | "end"
  readonly onAdd: () => void
  readonly onChange: (key: string, draft: RowDraft) => void
  readonly onRemove: (key: string) => void
  readonly onReorder: (rows: ReadonlyArray<FilterMenuRow>) => void
  readonly onJoin: (join: Join) => void
  readonly onReset: () => void
}

/**
 * The table's filter menu.
 *
 * @category components
 */
export const DataTableFilterMenu = ({
  columns,
  rows: filters,
  join: joinOperator,
  locale,
  disabled,
  align,
  onAdd,
  onChange,
  onRemove,
  onReorder,
  onJoin,
  onReset
}: DataTableFilterMenuProps) => {
  const dir = useDirection()
  const id = React.useId()
  const labelId = React.useId()
  const descriptionId = React.useId()
  const [open, setOpen] = useAtom(menuOpen(id))
  const setTrigger = useAtomSet(menuTrigger(id))
  const addButtonRef = React.useRef<HTMLButtonElement>(null)
  useAtomMount(menuShortcut(id))

  const hasFilters = A.isReadonlyArrayNonEmpty(filters)

  function onFilterRemove(filterId: string) {
    onRemove(filterId)
    addButtonRef.current?.focus()
  }

  function onTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    const lastFilter = O.getOrUndefined(A.last(filters))
    if (lastFilter === undefined || !getIsRemoveKey(event)) return

    event.preventDefault()
    onFilterRemove(lastFilter.key)
  }

  return (
    <Sortable<FilterMenuRow>
      value={A.fromIterable(filters)}
      onValueChange={onReorder}
      getItemValue={(item: FilterMenuRow) => item.key}
    >
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button variant="outline" ref={setTrigger} onKeyDown={onTriggerKeyDown} disabled={disabled}>
            <ListFilter className="text-muted-foreground" />
            Filter
            {hasFilters && (
              <Badge variant="secondary" className="h-[18.24px] px-[5.12px] font-mono text-[10.4px]">
                {filters.length}
              </Badge>
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent
          dir={dir}
          aria-describedby={descriptionId}
          aria-labelledby={labelId}
          className="flex w-full max-w-(--radix-popover-content-available-width) flex-col gap-3.5 p-4 sm:min-w-95"
          align={align}
          collisionPadding={16}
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
            <SortableContent asChild>
              <div
                role="list"
                className="grid max-h-75 grid-cols-[minmax(4.5rem,auto)_auto_8rem_minmax(10rem,max-content)_auto_auto] gap-x-2 gap-y-2 overflow-y-auto p-1 max-md:max-h-[60svh] max-md:grid-cols-[minmax(4.5rem,auto)_minmax(0,1fr)_auto_auto] max-md:gap-y-4"
              >
                {A.map(filters, (filter, index) => (
                  <DataTableFilterItem
                    key={filter.key}
                    filter={filter}
                    index={index}
                    filterItemId={`${id}-filter-${filter.key}`}
                    joinOperator={joinOperator}
                    columns={columns}
                    locale={locale}
                    onJoinOperatorChange={onJoin}
                    onFilterUpdate={onChange}
                    onFilterRemove={onFilterRemove}
                  />
                ))}
              </div>
            </SortableContent>
          )}
          <div className="flex w-full items-center gap-2">
            <Button ref={addButtonRef} onClick={onAdd}>
              Add filter
            </Button>
            {hasFilters && (
              <Button variant="outline" onClick={onReset}>
                Reset filters
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
      <SortableOverlay>
        <div
          dir={dir}
          className="grid size-full grid-cols-[minmax(4.5rem,auto)_8rem_8rem_minmax(10rem,1fr)_auto_auto] items-center gap-2"
        >
          <div className="h-8 rounded-lg bg-primary/10" />
          <div className="h-8 rounded-lg bg-primary/10" />
          <div className="h-8 rounded-lg bg-primary/10" />
          <div className="h-8 rounded-lg bg-primary/10" />
          <div className="size-8 rounded-lg bg-primary/10" />
          <div className="size-8 rounded-lg bg-primary/10" />
        </div>
      </SortableOverlay>
    </Sortable>
  )
}

interface DataTableFilterItemProps {
  readonly filter: FilterMenuRow
  readonly index: number
  readonly filterItemId: string
  readonly joinOperator: Join
  readonly columns: ReadonlyArray<FilterMenuColumn>
  readonly locale: string
  readonly onJoinOperatorChange: (value: Join) => void
  readonly onFilterUpdate: (key: string, draft: RowDraft) => void
  readonly onFilterRemove: (key: string) => void
}

function DataTableFilterItem({
  filter,
  index,
  filterItemId,
  joinOperator,
  columns,
  locale,
  onJoinOperatorChange,
  onFilterUpdate,
  onFilterRemove
}: DataTableFilterItemProps) {
  const [activeSelector, setActiveSelector] = useAtom(activeSelectorOf(React.useId()))

  const draft = O.getOrUndefined(draftOf(filter))
  const column =
    draft === undefined ? undefined : O.getOrUndefined(A.findFirst(columns, (column) => column.id === draft.property))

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
    onFilterRemove(filter.key)
  }

  const joinCell = (
    <div className="min-w-18 text-center">
      <FilterJoinOperator
        index={index}
        joinOperator={joinOperator}
        listboxId={`${filterItemId}-join-operator-listbox`}
        onJoinOperatorChange={onJoinOperatorChange}
      />
    </div>
  )

  // A condition no row of this menu writes (a quick filter's value with "Not set"): said, and removed only.
  if (draft === undefined || column === undefined) {
    return (
      <SortableItem id={filterItemId} value={filter.key} asChild>
        <div
          role="listitem"
          tabIndex={-1}
          className="col-span-full grid grid-cols-subgrid items-center gap-y-2"
          onKeyDown={onItemKeyDown}
        >
          {joinCell}
          <span className="col-span-3 text-sm text-muted-foreground max-md:col-span-1">
            Set by a quick filter; change it there.
          </span>
          <Button
            aria-controls={filterItemId}
            aria-label="Remove filter"
            variant="outline"
            size="icon"
            className="max-md:col-start-3 max-md:row-start-1"
            onClick={() => onFilterRemove(filter.key)}
          >
            <Trash2 />
          </Button>
          <SortableItemHandle aria-label="Reorder filter" asChild>
            <Button variant="outline" size="icon" className="max-md:col-start-4 max-md:row-start-1">
              <GripVertical />
            </Button>
          </SortableItemHandle>
        </div>
      </SortableItem>
    )
  }

  const label = column.label

  return (
    <SortableItem id={filterItemId} value={filter.key} asChild>
      <div
        role="listitem"
        tabIndex={-1}
        className="col-span-full grid grid-cols-subgrid items-center gap-y-2"
        onKeyDown={onItemKeyDown}
      >
        {joinCell}
        <FilterFieldSelector
          filterKey={filter.key}
          column={column}
          columns={columns}
          listboxId={`${filterItemId}-field-listbox`}
          onFilterUpdate={onFilterUpdate}
          {...getSelectorProps("field")}
        />
        <FilterOperatorSelector
          filterKey={filter.key}
          draft={draft}
          column={column}
          label={label}
          listboxId={`${filterItemId}-operator-listbox`}
          onFilterUpdate={onFilterUpdate}
          {...getSelectorProps("operator")}
        />
        <div className="w-full min-w-0 max-md:col-span-3 max-md:col-start-2 max-md:row-start-3">
          <FilterValueInput
            filterKey={filter.key}
            draft={draft}
            column={column}
            locale={locale}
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
          onClick={() => onFilterRemove(filter.key)}
        >
          <Trash2 />
        </Button>
        <SortableItemHandle aria-label={`Reorder ${label} filter`} asChild>
          <Button variant="outline" size="icon" className="max-md:col-start-4 max-md:row-start-1">
            <GripVertical />
          </Button>
        </SortableItemHandle>
      </div>
    </SortableItem>
  )
}

// The join's words as today's menu shows them.
const joinWords: { readonly [K in Join]: string } = { And: "and", Or: "or" }

interface FilterJoinOperatorProps {
  readonly index: number
  readonly joinOperator: Join
  readonly listboxId: string
  readonly onJoinOperatorChange: (value: Join) => void
}

function FilterJoinOperator({ index, joinOperator, listboxId, onJoinOperatorChange }: FilterJoinOperatorProps) {
  if (index === 0) {
    return <span className="text-sm text-muted-foreground">Where</span>
  }

  if (index > 1) {
    return <span className="text-sm text-muted-foreground">{joinWords[joinOperator]}</span>
  }

  return (
    <Select value={joinOperator} onValueChange={(value: Join) => onJoinOperatorChange(value)}>
      <SelectTrigger aria-label="Select join operator" aria-controls={listboxId} className="lowercase">
        <SelectValue placeholder={joinWords[joinOperator]} />
      </SelectTrigger>
      <SelectContent id={listboxId} position="popper" className="min-w-(--radix-select-trigger-width) lowercase">
        <SelectGroup>
          {A.map(["And", "Or"] as const, (join) => (
            <SelectItem key={join} value={join}>
              {joinWords[join]}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

interface FilterSelectorProps {
  readonly filterKey: string
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  readonly onFilterUpdate: (key: string, draft: RowDraft) => void
}

interface FilterFieldSelectorProps extends FilterSelectorProps {
  readonly column: FilterMenuColumn
  readonly columns: ReadonlyArray<FilterMenuColumn>
  readonly listboxId: string
}

// The row a column starts with, as today's `getDefaultFilter`: its first comparison and no value.
const defaultDraft = (column: FilterMenuColumn): RowDraft => ({
  property: column.id as RowDraft["property"],
  operator: A.headNonEmpty(column.operators).value,
  texts: []
})

function FilterFieldSelector({
  filterKey,
  column,
  columns,
  listboxId,
  open,
  onOpenChange,
  onFilterUpdate
}: FilterFieldSelectorProps) {
  const dir = useDirection()
  return (
    <Faceted
      open={open}
      onOpenChange={onOpenChange}
      value={column.id}
      onValueChange={(columnId) => {
        const next = O.getOrUndefined(A.findFirst(columns, (candidate) => candidate.id === columnId))
        if (next !== undefined) {
          onFilterUpdate(filterKey, defaultDraft(next))
        }
      }}
    >
      <FacetedTrigger asChild>
        <Button
          aria-controls={listboxId}
          variant="outline"
          title={column.label}
          className="w-full max-w-48 min-w-32 max-md:min-w-0"
        >
          <bdi className="truncate">{column.label}</bdi>
          <ChevronsUpDown className="opacity-50" />
        </Button>
      </FacetedTrigger>
      <FacetedContent dir={dir} id={listboxId} className="w-auto max-w-80 min-w-40">
        <FacetedInput placeholder="Search fields..." />
        <FacetedList>
          <FacetedEmpty>No fields found.</FacetedEmpty>
          <FacetedGroup>
            {A.map(columns, (candidate) => (
              <FacetedItem key={candidate.id} value={candidate.id}>
                <bdi className="truncate">{candidate.label}</bdi>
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
  readonly draft: RowDraft
  readonly column: FilterMenuColumn
  readonly label: string
  readonly listboxId: string
}

function FilterOperatorSelector({
  filterKey,
  draft,
  column,
  label,
  listboxId,
  open,
  onOpenChange,
  onFilterUpdate
}: FilterOperatorSelectorProps) {
  const chosen = O.getOrUndefined(A.findFirst(column.operators, (operator) => operator.value === draft.operator))
  return (
    <Select
      open={open}
      onOpenChange={onOpenChange}
      value={draft.operator}
      onValueChange={(operator: ConditionOperator) =>
        onFilterUpdate(filterKey, { ...draft, operator, texts: textsFor(draft.texts, operator) })
      }
    >
      <SelectTrigger
        aria-controls={listboxId}
        aria-label={`${label} filter operator`}
        className="w-32 lowercase max-md:col-span-3 max-md:col-start-2 max-md:row-start-2 max-md:w-full"
      >
        <div className="truncate">
          <SelectValue placeholder={chosen?.label ?? draft.operator} />
        </div>
      </SelectTrigger>
      <SelectContent id={listboxId}>
        <SelectGroup>
          {A.map(column.operators, (operator) => (
            <SelectItem key={operator.value} value={operator.value} className="lowercase">
              {operator.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

interface FilterValueInputProps extends FilterSelectorProps {
  readonly draft: RowDraft
  readonly column: FilterMenuColumn
  readonly locale: string
  readonly inputId: string
}

function FilterValueInput(props: FilterValueInputProps) {
  const { filterKey, draft, column, inputId, onFilterUpdate } = props

  if (isNoValue(draft.operator)) {
    return (
      <div
        id={inputId}
        role="status"
        aria-label={`${column.label} filter is ${draft.operator === "IsNotSet" ? "empty" : "not empty"}`}
        aria-live="polite"
        className="h-8 w-full rounded-lg border border-dashed border-input bg-transparent dark:bg-input/30"
      />
    )
  }

  // Text and numbers share one box (or two, for a range).
  const typed = () => {
    if (isTwo(draft.operator)) {
      return (
        <DataTableRangeFilter
          label={column.label}
          inputId={inputId}
          bounds={O.none()}
          value={[O.getOrElse(A.get(draft.texts, 0), () => ""), O.getOrElse(A.get(draft.texts, 1), () => "")]}
          onChange={(value) => onFilterUpdate(filterKey, { ...draft, texts: value })}
        />
      )
    }

    // Made again for each field and each comparison: a value still waiting out the pause is dropped with its timer
    // (its row would otherwise be written back with the field or comparison it was typed under), and another field
    // starts with an empty box, as today's.
    return <TypedFilterValue key={`${column.id}:${draft.operator}`} {...props} />
  }

  const kinds: { readonly [K in ConditionKind]: () => React.ReactNode } = {
    Text: typed,
    Number: typed,
    Boolean: () => <BooleanFilterValue {...props} />,
    Select: () => <SelectFilterValue {...props} />,
    List: () => <SelectFilterValue {...props} />,
    Date: () => <DateFilterValue {...props} />,
    // A group of fields is only empty or not: it never reaches a value box.
    Fields: () => null
  }
  return kinds[column.kind]()
}

// One typed value, filtering after today's pause; keyed by its field and comparison where it is drawn.
function TypedFilterValue({ filterKey, draft, column, inputId, onFilterUpdate }: FilterValueInputProps) {
  const pause = useAtomValue(oneTimer(React.useId()))
  const isText = column.kind === "Text"
  return (
    <Input
      id={inputId}
      type={isText ? "text" : "number"}
      aria-label={`${column.label} filter value`}
      inputMode={isText ? undefined : "numeric"}
      placeholder="Enter a value..."
      defaultValue={O.getOrUndefined(A.get(draft.texts, 0))}
      onChange={(event) => {
        const text = event.target.value
        pause.start(() => onFilterUpdate(filterKey, { ...draft, texts: [text] }), TYPING_PAUSE_MS)
      }}
    />
  )
}

function BooleanFilterValue({
  filterKey,
  draft,
  column,
  inputId,
  open,
  onOpenChange,
  onFilterUpdate
}: FilterValueInputProps) {
  const listboxId = `${inputId}-listbox`

  return (
    <Select
      open={open}
      onOpenChange={onOpenChange}
      // Controlled from the start: "" shows the placeholder, where today's undefined made the select uncontrolled
      // until a value was chosen (React warned of the change).
      value={O.getOrElse(A.get(draft.texts, 0), () => "")}
      onValueChange={(value) => onFilterUpdate(filterKey, { ...draft, texts: [value] })}
    >
      <SelectTrigger
        id={inputId}
        aria-controls={listboxId}
        aria-label={`${column.label} boolean filter`}
        className="w-full"
      >
        <SelectValue placeholder="Select value" />
      </SelectTrigger>
      <SelectContent id={listboxId}>
        <SelectGroup>
          {/* "Yes" and "No", the words this app shows for these values everywhere else. */}
          <SelectItem value="true">Yes</SelectItem>
          <SelectItem value="false">No</SelectItem>
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

function SelectFilterValue({
  filterKey,
  draft,
  column,
  inputId,
  open,
  onOpenChange,
  onFilterUpdate
}: FilterValueInputProps) {
  const dir = useDirection()
  const listboxId = `${inputId}-listbox`
  const multiple = isSeveral(draft.operator)
  const items = A.map(column.options, (option) => ({ label: option.label, value: option.value }))

  const faceted = (control: React.ReactNode) => (
    <>
      <FacetedTrigger asChild>
        <Button
          id={inputId}
          aria-controls={listboxId}
          aria-label={`${column.label} filter value${multiple ? "s" : ""}`}
          variant="outline"
          className="w-full hover:bg-muted/50 aria-expanded:bg-background dark:aria-expanded:bg-input/30"
        >
          <FacetedValue placeholder={`Select option${multiple ? "s" : ""}...`} />
        </Button>
      </FacetedTrigger>
      <FacetedContent dir={dir} id={listboxId} className="w-50">
        <FacetedInput aria-label={`Search ${column.label} options`} placeholder="Search options..." />
        <FacetedList>
          <FacetedEmpty>No options found.</FacetedEmpty>
          <FacetedGroup>{control}</FacetedGroup>
        </FacetedList>
      </FacetedContent>
    </>
  )

  const options = A.map(column.options, (option) => (
    <FacetedItem key={option.value} value={option.value}>
      <bdi className="flex-1 truncate">{option.label}</bdi>
      <FacetedItemIndicator>
        {option.count === undefined ? undefined : option.count.toLocaleString()}
      </FacetedItemIndicator>
    </FacetedItem>
  ))

  return multiple ? (
    <Faceted
      open={open}
      onOpenChange={onOpenChange}
      value={A.fromIterable(draft.texts)}
      onValueChange={(value) => onFilterUpdate(filterKey, { ...draft, texts: value ?? [] })}
      items={items}
      multiple
    >
      {faceted(options)}
    </Faceted>
  ) : (
    <Faceted
      open={open}
      onOpenChange={onOpenChange}
      // Controlled when empty too, as today's (its value is then ""): undefined made the list keep its own last pick,
      // so a value unticked showed again.
      value={O.getOrElse(A.get(draft.texts, 0), () => "")}
      onValueChange={(value) => onFilterUpdate(filterKey, { ...draft, texts: value === undefined ? [] : [value] })}
      items={items}
    >
      {faceted(options)}
    </Faceted>
  )
}

function DateFilterValue({
  filterKey,
  draft,
  column,
  locale,
  inputId,
  open,
  onOpenChange,
  onFilterUpdate
}: FilterValueInputProps) {
  const dir = useDirection()
  const listboxId = `${inputId}-listbox`
  const label = column.label
  const startDay = O.filter(A.get(draft.texts, 0), Str.isNonEmpty)
  const endDay = O.filter(A.get(draft.texts, 1), Str.isNonEmpty)
  const startDate = startDay.pipe(O.flatMap(dateOfDay), O.getOrUndefined)
  const endDate = endDay.pipe(O.flatMap(dateOfDay), O.getOrUndefined)
  const dayText = O.map(startDay, (from) => daysLabel(from, isTwo(draft.operator) ? endDay : O.none(), locale))

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          id={inputId}
          aria-controls={listboxId}
          aria-label={`${label} date filter`}
          variant="outline"
          className={cn("w-full justify-start text-start", startDate === undefined && "text-muted-foreground")}
        >
          <CalendarIcon />
          <bdi className="truncate">{O.getOrElse(dayText, () => "Pick a date")}</bdi>
        </Button>
      </PopoverTrigger>
      <PopoverContent dir={dir} id={listboxId} align="start" className="w-auto p-0">
        {isTwo(draft.operator) ? (
          <Calendar
            aria-label={`Select ${label} date range`}
            autoFocus
            captionLayout="dropdown"
            mode="range"
            selected={startDate === undefined ? undefined : { from: startDate, to: endDate }}
            onSelect={(range) =>
              onFilterUpdate(filterKey, {
                ...draft,
                texts:
                  range === undefined
                    ? []
                    : [
                        range.from === undefined ? "" : dayOfDate(range.from),
                        range.to === undefined ? "" : dayOfDate(range.to)
                      ]
              })
            }
          />
        ) : (
          <Calendar
            aria-label={`Select ${label} date`}
            autoFocus
            captionLayout="dropdown"
            mode="single"
            selected={startDate}
            onSelect={(date) => {
              onFilterUpdate(filterKey, { ...draft, texts: date === undefined ? [] : [dayOfDate(date)] })
              onOpenChange(false)
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  )
}
