/**
 * Today's day filter on the calendar (`data-table-date-filter.tsx`), carried over the table's own query: a button with
 * the column's name and the day or days chosen, a calendar with month and year lists, and Clear under it once a day is
 * chosen. Days are the column's own values (year-month-day), never times.
 *
 * @packageDocumentation
 */
import * as O from "effect/Option"

import { CalendarIcon, XCircle } from "lucide-react"
import type * as React from "react"
import type { DateRange } from "react-day-picker"

import { Button } from "@inventory/ui/components/button"
import { Calendar } from "@inventory/ui/components/calendar"
import { useDirection } from "@inventory/ui/components/direction"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"
import { Separator } from "@inventory/ui/components/separator"

import { dateOfDay, dayOfDate, daysLabel } from "./RangeFilter.rules.ts"

/**
 * The days chosen: one, or a first and a last.
 *
 * @category models
 */
export interface ChosenDays {
  readonly from: string
  readonly to: O.Option<string>
}

/**
 * What {@link DataTableDateFilter} takes.
 *
 * @category models
 */
export interface DataTableDateFilterProps {
  readonly title: string
  /** A first and a last day (today's `multiple`), or one day. */
  readonly multiple: boolean
  readonly value: O.Option<ChosenDays>
  /** The days chosen next, or none when the calendar is cleared. */
  readonly onChange: (days: O.Option<ChosenDays>) => void
}

/**
 * A column's quick filter on the calendar.
 *
 * @category components
 */
export const DataTableDateFilter = ({ title, multiple, value, onChange }: DataTableDateFilterProps) => {
  const dir = useDirection()
  // Worked out in each draw from the filter's value; nothing here is held between draws.
  const from = O.flatMap(value, (days) => dateOfDay(days.from))
  const to = O.flatMap(value, (days) => O.flatMap(days.to, dateOfDay))
  const selectedRange: DateRange = { from: O.getOrUndefined(from), to: O.getOrUndefined(to) }

  function onSelect(date: Date | DateRange | undefined) {
    if (date === undefined) {
      onChange(O.none())
      return
    }

    if (multiple && !("getTime" in date)) {
      const first = date.from ?? date.to
      const last = date.to ?? date.from
      if (first === undefined || last === undefined) {
        onChange(O.none())
      } else if (first.toDateString() === last.toDateString()) {
        onChange(O.some({ from: dayOfDate(first), to: O.none() }))
      } else {
        onChange(O.some({ from: dayOfDate(first), to: O.some(dayOfDate(last)) }))
      }
    } else if (!multiple && "getTime" in date) {
      onChange(O.some({ from: dayOfDate(date), to: O.none() }))
    }
  }

  function onReset(event: React.MouseEvent) {
    event.stopPropagation()
    onChange(O.none())
  }

  const hasValue = O.isSome(value)
  const dateText = O.match(value, { onNone: () => "", onSome: (days) => daysLabel(days.from, days.to) })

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
        {multiple ? (
          <Calendar
            autoFocus
            captionLayout="dropdown"
            mode="range"
            selected={hasValue ? selectedRange : { from: undefined, to: undefined }}
            onSelect={onSelect}
          />
        ) : (
          <Calendar captionLayout="dropdown" mode="single" selected={O.getOrUndefined(from)} onSelect={onSelect} />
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
