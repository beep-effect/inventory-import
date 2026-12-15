/**
 * Lets a person select or clear a date filter for a table column using the calendar.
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

import { dateOfIsoDay, isoDayOf } from "@inventory/ui/Dates.rules"
import { tableParts } from "@inventory/ui/components/TableParts.data"
import { Button } from "@inventory/ui/components/button"
import { Calendar } from "@inventory/ui/components/calendar"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { formatDate } from "@inventory/ui/components/data-table/format"
import { useDirection } from "@inventory/ui/components/direction"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"
import { Separator } from "@inventory/ui/components/separator"

// The two ends of a range filter as dates; the calendar itself reads and writes ISO days (`isoDayOf`, `dateOfIsoDay`).
interface DateRange {
  readonly from: Date | undefined
  readonly to: Date | undefined
}

type DateSelection = ReadonlyArray<Date> | DateRange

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

  // The filter keeps millisecond timestamps (what the address holds); the calendar hands back ISO days, read as local
  // midnight. A day that does not read leaves the filter as it was.
  function onRangeChange(value: unknown) {
    if (!A.isArray(value)) {
      column.setFilterValue(undefined)
      return
    }
    const [start, end] = value
    if (!P.isString(start) || !P.isString(end)) {
      column.setFilterValue(undefined)
      return
    }
    O.match(O.all([dateOfIsoDay(start), dateOfIsoDay(end)]), {
      onNone: () => undefined,
      onSome: ([from, to]) => column.setFilterValue(start === end ? from.getTime() : [from.getTime(), to.getTime()])
    })
  }

  function onDayChange(value: unknown) {
    if (!P.isString(value)) {
      column.setFilterValue(undefined)
      return
    }
    O.match(dateOfIsoDay(value), {
      onNone: () => undefined,
      onSome: (date) => column.setFilterValue(date.getTime())
    })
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
    <span className={tableParts.DataTableDateFilterContent.className}>
      <bdi className="truncate">{title}</bdi>
      {hasValue && (
        <>
          <Separator
            orientation="vertical"
            className="mx-0.5 data-[orientation=vertical]:h-4 data-[orientation=vertical]:self-center"
          />
          <bdi className="truncate">{dateText}</bdi>
        </>
      )}
    </span>
  )

  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" className="max-w-full shrink" />}>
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
      </PopoverTrigger>
      <PopoverContent
        aria-label={`${title} filter`}
        dir={dir}
        className="w-auto p-0"
        align="start"
        // The calendar's day with the tab stop (the chosen day, else today) takes focus on open, as the old
        // calendar's `autoFocus` did.
        initialFocus="[data-slot=calendar-day][tabindex='0']"
      >
        {multiple === true ? (
          <Calendar
            captionLayout="dropdown"
            mode="range"
            value={getIsDateRange(selectedDates) ? isoDayRange(selectedDates) : null}
            onValueChange={onRangeChange}
          />
        ) : (
          <Calendar
            captionLayout="dropdown"
            mode="single"
            value={!getIsDateRange(selectedDates) ? A.head(selectedDates).pipe(O.map(isoDayOf), O.getOrNull) : null}
            onValueChange={onDayChange}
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
  return S.decodeOption(S.DateTimeUtcFromMillis)(Math.trunc(numericTimestamp)).pipe(
    O.map(DateTime.toDateUtc),
    O.getOrUndefined
  )
}

function getIsDateRange(value: DateSelection): value is DateRange {
  return !A.isArray(value)
}

// The calendar's range value: both ends as ISO days, one end standing for both when the filter holds a single day.
function isoDayRange(range: DateRange): [string, string] | null {
  const from = range.from ?? range.to
  const to = range.to ?? range.from
  return from === undefined || to === undefined ? null : [isoDayOf(from), isoDayOf(to)]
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
