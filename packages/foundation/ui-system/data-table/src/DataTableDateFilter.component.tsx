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
import * as P from "effect/Predicate"

import { CalendarIcon, XCircle } from "lucide-react"
import type * as React from "react"

import type { LocaleTag } from "@beep/locale/LocaleTag"

import { Button } from "@inventory/ui/components/button"
import { Calendar } from "@inventory/ui/components/calendar"
import { useDirection } from "@inventory/ui/components/direction"
import { Popover, PopoverContent, PopoverTrigger } from "@inventory/ui/components/popover"
import { Separator } from "@inventory/ui/components/separator"

import { daysLabel } from "./RangeFilter.rules.ts"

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
  // The calendar reads and writes year-month-day strings, the column's own days: the filter's value is its value.
  const selectedRange = O.match(value, {
    onNone: () => null,
    onSome: (days) =>
      O.match(days.to, {
        onNone: (): [string, string] => [days.from, days.from],
        onSome: (to): [string, string] => [days.from, to]
      })
  })
  const selectedDay = O.match(value, { onNone: () => null, onSome: (days) => days.from })

  // A range comes back as its first and last day, or `null` once cleared; one day is the same day twice.
  function onRangeChange(next: unknown) {
    if (!A.isArray(next)) {
      onChange(O.none())
      return
    }
    const [first, last] = next
    if (!P.isString(first) || !P.isString(last)) {
      onChange(O.none())
      return
    }
    onChange(O.some({ from: first, to: first === last ? O.none() : O.some(last) }))
  }

  function onDayChange(next: unknown) {
    onChange(P.isString(next) ? O.some({ from: next, to: O.none() }) : O.none())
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
        size="flush"
        className="w-auto"
        align="start"
        // The calendar's day with the tab stop (the chosen day, else today) takes focus on open, as the old
        // calendar's `autoFocus` did.
        initialFocus="[data-slot=calendar-day][tabindex='0']"
      >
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
          <Calendar captionLayout="dropdown" mode="range" value={selectedRange} onValueChange={onRangeChange} />
        ) : (
          <Calendar captionLayout="dropdown" mode="single" value={selectedDay} onValueChange={onDayChange} />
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
