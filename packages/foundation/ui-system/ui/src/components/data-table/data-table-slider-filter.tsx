/**
 * Filters a numeric column by selecting bounds on a slider.
 *
 * @packageDocumentation
 */

"use client"

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableHashSet from "effect/MutableHashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"
import * as Atom from "effect/reactivity/Atom"

import type { Column, RowData } from "@tanstack/react-table"
import { Subscribe } from "@tanstack/react-table"
import { PlusCircle, XCircle } from "lucide-react"
import * as React from "react"

import { pageRuntime } from "@beep/browser/PageRuntime"

import { tableParts } from "@inventory/ui/components/TableParts.data"
import { Button } from "@inventory/ui/components/button"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { boundsDraft, oneTimer } from "@inventory/ui/components/data-table/data-table-state"
import {
  getColumnNumberOptions,
  getRangeFilterBounds,
  getValidRangeFilterBounds
} from "@inventory/ui/components/data-table/data-table-utils"
import { useDirection } from "@inventory/ui/components/direction"
import { InputGroup, InputGroupInput } from "@inventory/ui/components/input-group"
import { Label } from "@inventory/ui/components/label"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"
import { Separator } from "@inventory/ui/components/separator"
import { Slider } from "@inventory/ui/components/slider"

const INVALID_RING_DELAY = Duration.millis(500)

type RangeValue = [number, number]

/**
 * The range of the column's values as the filter keeps it: read again and kept each time the filter opens, and read
 * as the filter is drawn until it first opens (upstream read it once, when the filter was first drawn).
 */
const facetedRangeOf = Atom.family((_instance: string) => Atom.make<O.Option<RangeValue | null>>(O.none()))

// The columns already warned of in development: once a column, while the page is open.
const warnedOf = MutableHashSet.empty<string>()

interface DataTableSliderFilterProps<TData extends RowData> {
  column: Column<DataTableFeatures, TData>
  title?: string
}

/**
 * Adjust the numeric filter bounds using a slider.
 *
 * @category constructors
 */
export function DataTableSliderFilter<TData extends RowData>({ column, ...props }: DataTableSliderFilterProps<TData>) {
  return (
    <Subscribe source={column.table.atoms.columnFilters} selector={() => column.getFilterValue()}>
      {(filterValue) => <DataTableSliderFilterContent column={column} columnFilterValue={filterValue} {...props} />}
    </Subscribe>
  )
}

function DataTableSliderFilterContent<TData extends RowData>({
  column,
  title = column.columnDef.meta?.label ?? column.id,
  columnFilterValue: columnFilterValueProp
}: DataTableSliderFilterProps<TData> & {
  columnFilterValue: unknown
}) {
  const dir = useDirection()
  const id = React.useId()

  const numberMeta = getColumnNumberOptions(column.columnDef.meta)
  const declaredMin = numberMeta?.min
  const declaredMax = numberMeta?.max
  const unit = numberMeta?.unit

  const [facetedRangeKept, setFacetedRange] = useAtom(facetedRangeOf(id))
  const facetedRange = O.getOrElse(facetedRangeKept, () => getFacetedRange(column))
  const min = declaredMin ?? facetedRange?.[0] ?? 0
  const max = declaredMax ?? facetedRange?.[1] ?? 100
  const hasNoValues = (declaredMin === undefined || declaredMax === undefined) && getFacetedRange(column) === null
  const step = getRangeStep(min, max)

  function onOpenChange(open: boolean) {
    if (open) setFacetedRange(O.some(getFacetedRange(column)))
  }

  if (
    import.meta.env.DEV &&
    column.table.options.manualFiltering === true &&
    (declaredMin === undefined || declaredMax === undefined) &&
    !MutableHashSet.has(warnedOf, column.id)
  ) {
    MutableHashSet.add(warnedOf, column.id)
    pageRuntime().runFork(
      Effect.logWarning(
        `DataTableSliderFilter: column "${column.id}" is missing \`meta.min\` or \`meta.max\`, so in server mode its bounds only cover the rows on the current page. Set both to the full range of the data.`
      )
    )
  }

  const bounds = parseRangeBounds(columnFilterValueProp)
  const columnFilterValue: RangeValue | undefined =
    bounds === undefined ? undefined : [bounds[0] ?? min, bounds[1] ?? max]
  const range: RangeValue = columnFilterValue ?? [min, max]
  // The boxes' drafts and the ring's delay are atoms of this filter's own; the delay is cleared when it leaves.
  const [{ drafts, showInvalid }, setBounds] = useAtom(boundsDraft(id))
  const invalidTimer = useAtomValue(oneTimer(id))
  const setDrafts = (next: readonly [string | null, string | null]) =>
    setBounds((previous) => ({ ...previous, drafts: next }))
  const setShowInvalid = (next: boolean) => setBounds((previous) => ({ ...previous, showInvalid: next }))

  function onInvalidChange(isInvalid: boolean) {
    invalidTimer.cancel()
    if (!isInvalid) {
      setShowInvalid(false)
      return
    }
    if (showInvalid) return
    invalidTimer.start(() => setShowInvalid(true), INVALID_RING_DELAY)
  }

  function formatValue(value: number) {
    return value.toLocaleString(undefined, { maximumFractionDigits: 2 })
  }

  function setRangeFilter([start = min, end = max]: [number | undefined, number | undefined]) {
    column.setFilterValue(start <= min && end >= max ? undefined : [start, end])
  }

  function getInputValues(nextDrafts: readonly [string | null, string | null]): [string, string] {
    return [nextDrafts[0] ?? range[0].toString(), nextDrafts[1] ?? range[1].toString()]
  }

  const onDraftChange: {
    (value: string): (index: 0 | 1) => void
    (index: 0 | 1, value: string): void
  } = dual(2, (index: 0 | 1, value: string): void => {
    const nextDrafts: [string | null, string | null] = index === 0 ? [value, drafts[1]] : [drafts[0], value]
    setDrafts(nextDrafts)

    const nextBounds = getValidRangeFilterBounds(getInputValues(nextDrafts), { bounds: [min, max] })
    if (nextBounds !== null) setRangeFilter(nextBounds)
    onInvalidChange(nextBounds === null)
  })

  function onDraftCommit() {
    if (drafts[0] === null && drafts[1] === null) return

    setRangeFilter(getRangeFilterBounds(getInputValues(drafts), { bounds: [min, max] }))
    setDrafts([null, null])
    onInvalidChange(false)
  }

  function onInputsBlur(event: React.FocusEvent<HTMLDivElement>) {
    if (event.currentTarget.contains(event.relatedTarget)) return
    onDraftCommit()
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") onDraftCommit()
  }

  // A range slider hands back both thumbs' numbers; a single number (one thumb) is not this filter's.
  function onSliderValueChange(value: unknown) {
    if (!A.isArray(value) || value.length !== 2) return
    const [start, end] = value
    if (!P.isNumber(start) || !P.isNumber(end)) return
    setDrafts([null, null])
    onInvalidChange(false)
    setRangeFilter([start, end])
  }

  function onReset(event: React.MouseEvent) {
    event.stopPropagation()
    setDrafts([null, null])
    onInvalidChange(false)
    column.setFilterValue(undefined)
  }

  return (
    <Popover onOpenChange={onOpenChange}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            className={tableParts.DataTableSliderFilterContent.className}
            disabled={hasNoValues && columnFilterValue === undefined}
          />
        }
      >
        {columnFilterValue !== undefined ? (
          <span
            aria-hidden="true"
            className="rounded-sm opacity-70 transition-opacity hover:opacity-100"
            onClick={onReset}
          >
            <XCircle />
          </span>
        ) : (
          <PlusCircle />
        )}
        <bdi className="truncate">{title}</bdi>
        {columnFilterValue !== undefined ? (
          <>
            <Separator
              orientation="vertical"
              className="mx-0.5 data-[orientation=vertical]:h-4 data-[orientation=vertical]:self-center"
            />
            <bdi className="truncate">
              {formatValue(columnFilterValue[0])} - {formatValue(columnFilterValue[1])}
              {unit !== undefined && Str.isNonEmpty(unit) ? ` ${unit}` : ""}
            </bdi>
          </>
        ) : null}
      </PopoverTrigger>
      <PopoverContent aria-label={`${title} filter`} dir={dir} align="start" className="flex w-auto flex-col gap-4">
        <div className="flex flex-col gap-3">
          <p className="leading-none font-medium peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
            {title}
            {unit !== undefined && Str.isNonEmpty(unit) ? ` (${unit})` : ""}
          </p>
          <div className="flex items-center gap-4" onBlur={onInputsBlur}>
            <Label htmlFor={`${id}-from`} className="sr-only">
              From
            </Label>
            <InputGroup className="w-24">
              <InputGroupInput
                id={`${id}-from`}
                type="number"
                aria-valuemin={min}
                aria-valuemax={max}
                aria-invalid={(showInvalid && drafts[0] !== null) || undefined}
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder={min.toString()}
                min={min}
                max={max}
                value={drafts[0] ?? range[0].toString()}
                onChange={(event) => onDraftChange(0, event.target.value)}
                onKeyDown={onInputKeyDown}
              />
            </InputGroup>
            <Label htmlFor={`${id}-to`} className="sr-only">
              to
            </Label>
            <InputGroup className="w-24">
              <InputGroupInput
                id={`${id}-to`}
                type="number"
                aria-valuemin={min}
                aria-valuemax={max}
                aria-invalid={(showInvalid && drafts[1] !== null) || undefined}
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder={max.toString()}
                min={min}
                max={max}
                value={drafts[1] ?? range[1].toString()}
                onChange={(event) => onDraftChange(1, event.target.value)}
                onKeyDown={onInputKeyDown}
              />
            </InputGroup>
          </div>
          {/* The slider is a group of two thumbs, named here and each by its own label; a label pointing at the group
              would name nothing. */}
          <Slider
            aria-label={`${title} slider`}
            thumbLabels={["Minimum", "Maximum"]}
            min={min}
            max={max}
            step={step}
            value={range}
            onValueChange={onSliderValueChange}
          />
        </div>
        <Button aria-label={`Clear ${title} filter`} variant="outline" onClick={onReset}>
          Clear
        </Button>
      </PopoverContent>
    </Popover>
  )
}

function getFacetedRange<TData extends RowData>(column: Column<DataTableFeatures, TData>): RangeValue | null {
  const values = column.getFacetedMinMaxValues()
  if (A.isArray(values) && values.length === 2) {
    const [min, max] = values
    if (typeof min === "number" && typeof max === "number") {
      return min === max ? [min, min + 1] : [min, max]
    }
  }
  return null
}

const getRangeStep: {
  (max: number): (min: number) => number
  (min: number, max: number): number
} = dual(2, (min: number, max: number): number => {
  const rangeSize = max - min
  if (rangeSize <= 100) return 1
  return 10 ** Math.floor(Math.log10(rangeSize / 100))
})

function parseRangeBounds(value: unknown): [number | undefined, number | undefined] | undefined {
  if (!A.isArray(value) || value.length !== 2) return undefined

  const [start, end] = A.map(value, parseRangeBound)
  if (start === null || end === null) return undefined
  if (start === undefined && end === undefined) return undefined

  return [start, end]
}

function parseRangeBound(value: unknown) {
  if (value === undefined || (P.isString(value) && Str.isEmpty(value))) return undefined
  if (P.isNumber(value)) return Number.isNaN(value) ? null : value
  if (!P.isString(value)) return null
  if (Str.isEmpty(Str.trim(value))) return 0

  return Num.parse(value).pipe(
    O.filter((number) => !Number.isNaN(number)),
    O.getOrNull
  )
}
// Local change: the toolbar loads this module directly with React.lazy.
/**
 * Adjust the numeric filter bounds using a slider.
 *
 * @category constructors
 */
export default DataTableSliderFilter
