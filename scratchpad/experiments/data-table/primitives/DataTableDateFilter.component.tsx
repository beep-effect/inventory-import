/**
 * Today's day filter on the calendar (`data-table-date-filter.tsx`), carried over the table's own query: a button with
 * the column's name and the day or days chosen, a calendar with month and year lists, and Clear under it once a day is
 * chosen. Days are the column's own values (year-month-day), never times. Added above the calendar: quick choices of a
 * range relative to today ("Last 30 days"), each a button that says whether it is chosen; the button names the one
 * chosen, never its days, since they move with today.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"

import { CalendarIcon, XCircle } from "lucide-react"
import type * as React from "react"
import type { DateRange } from "react-day-picker"

import { Button } from "@inventory/ui/components/button"
import { Calendar } from "@inventory/ui/components/calendar"
import { formatFilterDate } from "@inventory/ui/components/data-table/data-table-utils"
import { useDirection } from "@inventory/ui/components/direction"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"
import { Separator } from "@inventory/ui/components/separator"

import { dateOfDay, daysLabel } from "./RangeFilter.rules.ts"
import { readerLocale } from "./ReaderLocale.atoms.ts"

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
  /** The days chosen next, or none when the calendar is cleared (a quick choice is cleared with them). */
  readonly onChange: (days: O.Option<ChosenDays>) => void
  /** Quick choices of a range relative to today, above the calendar; none gives the calendar alone, as today's. */
  readonly quick?: {
    readonly label: string
    readonly options: ReadonlyArray<{ readonly value: string; readonly label: string }>
    readonly chosen: O.Option<string>
    /** The range chosen next, or none when the chosen one is pressed again. */
    readonly onChoose: (value: O.Option<string>) => void
  }
}

/**
 * A column's quick filter on the calendar.
 *
 * @category components
 */
export const DataTableDateFilter = ({ title, multiple, value, onChange, quick }: DataTableDateFilterProps) => {
  const dir = useDirection()
  const locale = useAtomValue(readerLocale)
  // Worked out in each draw from the filter's value; nothing here is held between draws.
  const from = O.flatMap(value, (days) => dateOfDay(days.from))
  const to = O.flatMap(value, (days) => O.flatMap(days.to, dateOfDay))
  // The calendar's selection, as it takes one: a day it marks, or no day marked.
  const selectedEnd = O.match(to, { onNone: () => ({}), onSome: (day) => ({ to: day }) })
  const selectedRange: DateRange = O.match(from, {
    onNone: () => ({ from: undefined, ...selectedEnd }),
    onSome: (day) => ({ from: day, ...selectedEnd })
  })
  const selectedDay = O.match(from, { onNone: () => ({}), onSome: (day) => ({ selected: day }) })

  function onSelect(date: Date | DateRange | undefined) {
    if (P.isUndefined(date)) {
      onChange(O.none())
      return
    }

    if (multiple && !("getTime" in date)) {
      const start = O.fromUndefinedOr(date.from)
      const end = O.fromUndefinedOr(date.to)
      const range = O.all([O.orElse(start, () => end), O.orElse(end, () => start)])
      onChange(
        O.map(range, ([first, last]) => ({
          from: formatFilterDate(first),
          to: first.toDateString() === last.toDateString() ? O.none() : O.some(formatFilterDate(last))
        }))
      )
    } else if (!multiple && "getTime" in date) {
      onChange(O.some({ from: formatFilterDate(date), to: O.none() }))
    }
  }

  function onReset(event: React.MouseEvent) {
    event.stopPropagation()
    onChange(O.none())
  }

  // A quick choice is named by its words: the days it covers move with today.
  const quickText = O.flatMap(O.fromUndefinedOr(quick), (found) =>
    O.flatMap(found.chosen, (chosen) =>
      O.map(
        A.findFirst(found.options, (option) => option.value === chosen),
        (option) => option.label
      )
    )
  )
  const hasValue = O.isSome(value) || O.isSome(quickText)
  const dateText = O.orElse(quickText, () => O.map(value, (days) => daysLabel(days.from, days.to, locale)))

  const label = (
    <span className="flex min-w-0 items-center gap-2">
      <bdi className="truncate">{title}</bdi>
      {hasValue && (
        <>
          <Separator orientation="vertical" className="mx-0.5 data-vertical:h-4 data-vertical:self-center" />
          <bdi className="truncate">{O.toArray(dateText)}</bdi>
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
        {quick === undefined ? null : (
          // Two a row, so the choices are never wider than the calendar under them, on a phone too.
          <div role="group" aria-label={quick.label} className="grid grid-cols-2 gap-1 border-b p-2">
            {A.map(quick.options, (option) => {
              const pressed = O.contains(quick.chosen, option.value)
              return (
                // A ghost button's pressed tint is lost on the popover's own surface in the dark theme: the chosen
                // one is filled as a secondary button.
                <Button
                  key={option.value}
                  variant={pressed ? "secondary" : "ghost"}
                  size="sm"
                  aria-pressed={pressed}
                  onClick={() => quick.onChoose(pressed ? O.none() : O.some(option.value))}
                >
                  {option.label}
                </Button>
              )
            })}
          </div>
        )}
        {multiple ? (
          <Calendar
            autoFocus
            captionLayout="dropdown"
            mode="range"
            selected={hasValue ? selectedRange : { from: undefined, to: undefined }}
            onSelect={onSelect}
          />
        ) : (
          <Calendar captionLayout="dropdown" mode="single" {...selectedDay} onSelect={onSelect} />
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
