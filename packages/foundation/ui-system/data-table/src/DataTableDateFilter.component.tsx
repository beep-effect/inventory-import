/**
 * Today's day filter on the calendar (`data-table-date-filter.tsx`), carried over the table's own query: a button with
 * the column's name and the day or days chosen, a calendar with month and year lists, and Clear under it once a day is
 * chosen. Days are the column's own values (year-month-day), never times. Added above the calendar: quick choices of a
 * range relative to today ("Last 30 days"), each a button that says whether it is chosen; the button names the one
 * chosen, never its days, since they move with today.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import { CalendarIcon, XCircle } from "lucide-react"
import type * as React from "react"
import type { DateRange } from "react-day-picker"

import type { LocaleTag } from "@beep/locale/LocaleTag"

import { Button } from "@inventory/ui/components/button"
import { Calendar } from "@inventory/ui/components/calendar"
import { formatFilterDate } from "@inventory/ui/components/data-table/data-table-utils"
import { useDirection } from "@inventory/ui/components/direction"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"
import { Separator } from "@inventory/ui/components/separator"

import { dateOfDay, daysLabel } from "./RangeFilter.rules.ts"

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
  /** The reader's language as an Intl locale: the chosen days read in its words on the button. */
  readonly locale: LocaleTag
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
 * @category constructors
 */
export const DataTableDateFilter = ({ title, locale, multiple, value, onChange, quick }: DataTableDateFilterProps) => {
  const dir = useDirection()
  // Worked out in each draw from the filter's value; nothing here is held between draws.
  const from = O.flatMap(value, (days) => dateOfDay(days.from))
  const to = O.flatMap(value, (days) => O.flatMap(days.to, dateOfDay))
  // The calendar's range: its start, and its end where it has one.
  const selectedRange: DateRange = {
    ...O.match(from, { onNone: () => ({ from: undefined }), onSome: (day) => ({ from: day }) }),
    ...O.match(to, { onNone: () => ({ to: undefined }), onSome: (day) => ({ to: day }) })
  }

  // A range picked from either end: its first day and its last, one day when both are the same.
  const onRange = (range: DateRange) =>
    O.match(
      O.all([
        O.orElse(O.fromUndefinedOr(range.from), () => O.fromUndefinedOr(range.to)),
        O.orElse(O.fromUndefinedOr(range.to), () => O.fromUndefinedOr(range.from))
      ]),
      {
        onNone: () => onChange(O.none()),
        onSome: ([first, last]) =>
          first.toDateString() === last.toDateString()
            ? onChange(O.some({ from: formatFilterDate(first), to: O.none() }))
            : onChange(O.some({ from: formatFilterDate(first), to: O.some(formatFilterDate(last)) }))
      }
    )

  function onSelect(picked: Date | DateRange | undefined) {
    O.match(O.fromUndefinedOr(picked), {
      onNone: () => onChange(O.none()),
      onSome: (date) => {
        if (multiple && !("getTime" in date)) onRange(date)
        else if (!multiple && "getTime" in date) onChange(O.some({ from: formatFilterDate(date), to: O.none() }))
      }
    })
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
  // The quick choice's words, else the days chosen; none when nothing is chosen.
  const dateText = O.orElse(quickText, () => O.map(value, (days) => daysLabel(days.from, days.to, locale)))
  const hasValue = O.isSome(dateText)

  const label = (
    <span className="flex min-w-0 items-center gap-2">
      <bdi className="truncate">{title}</bdi>
      {O.match(dateText, {
        onNone: () => null,
        onSome: (text) => (
          <>
            <Separator orientation="vertical" className="mx-0.5 data-vertical:h-4 data-vertical:self-center" />
            <bdi className="truncate">{text}</bdi>
          </>
        )
      })}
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
      <PopoverContent aria-label={`${title} filter`} dir={dir} size="flush" className="w-auto" align="start">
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
          <Calendar
            captionLayout="dropdown"
            mode="single"
            {...O.match(from, { onNone: () => ({}), onSome: (day) => ({ selected: day }) })}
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
