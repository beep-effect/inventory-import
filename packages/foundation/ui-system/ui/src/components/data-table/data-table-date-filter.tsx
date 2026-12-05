/**
 * Local change: moved from React's hooks to atoms (goals/atoms, "The kit on atoms", batch 1); no longer as its registry has it.
 *
 * @packageDocumentation
 */

"use client"

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { Column, RowData } from "@tanstack/react-table"
import { Subscribe } from "@tanstack/react-table"
import { CalendarIcon, XCircle } from "lucide-react"
import type * as React from "react"
import type { DateRange } from "react-day-picker"

import { Button } from "@inventory/ui/components/button"
import { Calendar } from "@inventory/ui/components/calendar"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { formatDate } from "@inventory/ui/components/data-table/format"
import { useDirection } from "@inventory/ui/components/direction"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"
import { Separator } from "@inventory/ui/components/separator"

type DateSelection = Date[] | DateRange

interface DataTableDateFilterProps<TData extends RowData> {
  column: Column<DataTableFeatures, TData>
  title?: string
  multiple?: boolean
}

/**
 * Restrict a date column to the selected dates.
 *
 * @category constructors
 */
export function DataTableDateFilter<TData extends RowData>({ column, ...props }: DataTableDateFilterProps<TData>) {
  return (
    <Subscribe source={column.table.atoms.columnFilters} selector={() => column.getFilterValue()}>
      {(filterValue) => <DataTableDateFilterContent column={column} columnFilterValue={filterValue} {...props} />}
    </Subscribe>
  )
}

function DataTableDateFilterContent<TData extends RowData>({
  column,
  title = column.columnDef.meta?.label ?? column.id,
  multiple,
  columnFilterValue
}: DataTableDateFilterProps<TData> & {
  columnFilterValue: unknown
}) {
  const dir = useDirection()
  // Worked out in each draw from the filter's value; nothing here is held between draws.
  const selectedDates = getSelectedDates(columnFilterValue, multiple)

  function onSelect(date: Date | DateRange | undefined) {
    if (date === undefined) {
      column.setFilterValue(undefined)
      return
    }

    if (multiple === true && !("getTime" in date)) {
      const from = date.from ?? date.to
      const to = date.to ?? date.from
      if (from === undefined || to === undefined) {
        column.setFilterValue(undefined)
      } else if (from.toDateString() === to.toDateString()) {
        column.setFilterValue(from.getTime())
      } else {
        column.setFilterValue([from.getTime(), to.getTime()])
      }
    } else if (multiple !== true && "getTime" in date) {
      column.setFilterValue(date.getTime())
    }
  }

  function onReset(event: React.MouseEvent) {
    event.stopPropagation()
    column.setFilterValue(undefined)
  }

  const hasValue = getIsDateRange(selectedDates)
    ? Boolean(selectedDates.from || selectedDates.to)
    : A.isReadonlyArrayNonEmpty(selectedDates)
  const dateText = getIsDateRange(selectedDates) ? formatDateRange(selectedDates) : formatDate(selectedDates[0], {})

  const label = (
    <span className="flex min-w-0 items-center gap-2">
      <bdi className="truncate">{title}</bdi>
      {hasValue && (
        <>
          <Separator orientation="vertical" className="mx-0.5 data-vertical:h-4 data-vertical:self-center" />
          <bdi className="truncate">{dateText}</bdi>
        </>
      )}
    </span>
  )

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="max-w-full shrink">
          {hasValue ? (
            <span
              aria-hidden="true"
              className="rounded-sm opacity-70 transition-opacity hover:opacity-100"
              onClick={onReset}
            >
              <XCircle />
            </span>
          ) : (
            <CalendarIcon />
          )}
          {label}
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label={`${title} filter`} dir={dir} className="w-auto p-0" align="start">
        {multiple === true ? (
          <Calendar
            autoFocus
            captionLayout="dropdown"
            mode="range"
            selected={getIsDateRange(selectedDates) ? selectedDates : { from: undefined, to: undefined }}
            onSelect={onSelect}
          />
        ) : (
          <Calendar
            captionLayout="dropdown"
            mode="single"
            selected={!getIsDateRange(selectedDates) ? selectedDates[0] : undefined}
            onSelect={onSelect}
          />
        )}
        {hasValue && (
          <div className="border-t p-3">
            <Button aria-label={`Clear ${title} filter`} variant="outline" className="w-full" onClick={onReset}>
              Clear
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}

const getSelectedDates: {
  (multiple: boolean | undefined): (columnFilterValue: unknown) => DateSelection
  (columnFilterValue: unknown, multiple: boolean | undefined): DateSelection
} = dual(2, (columnFilterValue: unknown, multiple: boolean | undefined): DateSelection => {
  if (!P.isTruthy(columnFilterValue)) {
    return multiple === true ? { from: undefined, to: undefined } : []
  }

  const timestamps = parseColumnFilterValue(columnFilterValue)
  if (multiple === true) {
    return {
      from: parseAsDate(timestamps[0]),
      to: parseAsDate(timestamps[1])
    }
  }

  const date = parseAsDate(timestamps[0])
  return date === undefined ? [] : [date]
})

function parseColumnFilterValue(value: unknown) {
  if (A.isArray(value)) {
    return A.map(value, (item) => (typeof item === "number" || typeof item === "string" ? item : undefined))
  }
  if (typeof value === "string" || typeof value === "number") return [value]
  return []
}

function parseAsDate(timestamp: number | string | undefined): Date | undefined {
  if (timestamp === undefined || (typeof timestamp === "string" && Str.isEmpty(timestamp)) || timestamp === 0)
    return undefined
  const numericTimestamp = typeof timestamp === "string" ? Number(timestamp) : timestamp
  // An invalid time (NaN included) is None, as `new Date` gave an Invalid Date.
  return O.getOrUndefined(
    O.map(S.decodeOption(S.DateTimeUtcFromMillis)(Math.trunc(numericTimestamp)), DateTime.toDateUtc)
  )
}

function getIsDateRange(value: DateSelection): value is DateRange {
  return !A.isArray(value)
}

function formatDateRange(range: DateRange) {
  if (range.from !== undefined && range.to !== undefined) {
    if (range.from.toDateString() === range.to.toDateString()) {
      return formatDate(range.from, {})
    }
    return `${formatDate(range.from, {})} - ${formatDate(range.to, {})}`
  }
  return formatDate(range.from ?? range.to, {})
}
// Local change: the toolbar loads this module directly with React.lazy.
/**
 * Restrict a date column to the selected dates.
 *
 * @category constructors
 */
export default DataTableDateFilter
