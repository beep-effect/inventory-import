/**
 * The number and day filters' rules over plain values, copied from today's `data-table-slider-filter.tsx` and
 * `data-table-utils.ts` where they read a TanStack column: the slider's step, the bounds two boxes give, a day for the
 * calendar and back, and how a chosen day reads.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual, pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

const UNBOUNDED_RANGE: readonly [number, number] = [-Infinity, Infinity]

const CALENDAR_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * The slider's step, as today's: 1 up to a span of 100, else the power of ten a hundredth of the span reaches.
 *
 * @category rules
 */
export const getRangeStep: {
  (max: number): (min: number) => number
  (min: number, max: number): number
} = dual(2, (min: number, max: number): number => {
  const rangeSize = max - min
  if (rangeSize <= 100) return 1
  return 10 ** Math.floor(Math.log10(rangeSize / 100))
})

/**
 * The range the slider spans from a column's lowest and highest value, as today's `getFacetedRange`: one value
 * spans to the next whole number, none spans nothing.
 *
 * @category rules
 */
export const facetedRange = (bounds: O.Option<readonly [number, number]>): O.Option<readonly [number, number]> =>
  O.map(bounds, ([min, max]) => (min === max ? ([min, min + 1] as const) : ([min, max] as const)))

/**
 * What a range filter may be bounded to: the slider's span; left out, nothing bounds it (today's menu's boxes).
 *
 * @category models
 */
export interface RangeFilterOptions {
  readonly bounds?: readonly [number, number] | undefined
}

const numberText = S.decodeOption(S.Trim.check(S.isNonEmpty()))

const boundsOf = (options: RangeFilterOptions): readonly [number, number] => {
  const bounds = O.fromUndefinedOr(options.bounds)
  return O.isSome(bounds) ? bounds.value : UNBOUNDED_RANGE
}

/**
 * The bounds two boxes give when they are committed, as today's: each read as a number and held inside the bounds,
 * an empty or unreadable box none, a start after its end swapped.
 *
 * @category rules
 */
export const getRangeFilterBounds: {
  (
    options: RangeFilterOptions
  ): (values: readonly [string, string]) => readonly [number | undefined, number | undefined]
  (values: readonly [string, string], options: RangeFilterOptions): readonly [number | undefined, number | undefined]
} = dual(
  2,
  (
    values: readonly [string, string],
    options: RangeFilterOptions
  ): readonly [number | undefined, number | undefined] => {
    const [min, max] = boundsOf(options)
    const [start, end] = A.map(values, (value) =>
      numberText(value).pipe(
        O.flatMap(Num.parse),
        O.filter((number) => !Number.isNaN(number)),
        O.match({ onNone: () => undefined, onSome: Num.clamp({ minimum: min, maximum: max }) })
      )
    )
    return P.isNumber(start) && P.isNumber(end) && start > end ? [end, start] : [start, end]
  }
)

/**
 * The bounds two boxes give while they are typed in, as today's: none while a box is unreadable, outside the bounds,
 * or the start is after the end (the box is then marked after a pause).
 *
 * @category rules
 */
export const getValidRangeFilterBounds: {
  (
    options: RangeFilterOptions
  ): (values: readonly [string, string]) => O.Option<readonly [number | undefined, number | undefined]>
  (
    values: readonly [string, string],
    options: RangeFilterOptions
  ): O.Option<readonly [number | undefined, number | undefined]>
} = dual(
  2,
  (
    values: readonly [string, string],
    options: RangeFilterOptions
  ): O.Option<readonly [number | undefined, number | undefined]> => {
    const [min, max] = boundsOf(options)
    const [start, end] = A.map(values, (value) => {
      const text = numberText(value)
      return O.isSome(text) ? Number(text.value) : undefined
    })
    const outside = (bound: number | undefined) =>
      P.isNumber(bound) && (Number.isNaN(bound) || bound < min || bound > max)
    if (outside(start) || outside(end)) return O.none()
    if (P.isNumber(start) && P.isNumber(end) && start > end) return O.none()
    return O.some([start, end] as const)
  }
)

/**
 * A day as the calendar holds it: local midnight of that day (the calendar draws days in the browser's zone). None
 * for text that is not a day.
 *
 * @category rules
 */
export const dateOfDay = (day: string): O.Option<Date> =>
  O.flatMap(O.fromNullishOr(CALENDAR_DATE_PATTERN.exec(day)), (match) => {
    const [, year, month, date] = A.map(match, Number)
    if (!P.isNumber(year) || !P.isNumber(month) || !P.isNumber(date) || year < 100) return O.none()
    const local = DateTime.makeUnsafe(0).pipe(
      DateTime.mutate((draft) => {
        draft.setHours(0, 0, 0, 0)
        draft.setFullYear(year, month - 1, date)
      }),
      DateTime.toDateUtc
    )
    return local.getFullYear() === year && local.getMonth() === month - 1 && local.getDate() === date
      ? O.some(local)
      : O.none()
  })

/**
 * The day the calendar chose, written year-month-day in the browser's zone, as today's `formatFilterDate`.
 *
 * @category rules
 */
export const dayOfDate = (date: Date): string => {
  const month = pipe(String(date.getMonth() + 1), Str.padStart(2, "0"))
  const day = pipe(String(date.getDate()), Str.padStart(2, "0"))
  return `${date.getFullYear()}-${month}-${day}`
}

// A day in words, printed at its midnight in UTC so it reads as itself in every zone (as `formatValue` prints a day),
// the month in full, day and year, as today's Items button writes it: "January 3, 2024" in English (decision
// a-picked-days-month-is-written-in-full). Text that is not a day reads as written.
const dayInSentence: {
  (locale: string): (day: string) => string
  (day: string, locale: string): string
} = dual(2, (day: string, locale: string): string =>
  dateOfDay(day).pipe(
    O.flatMap(() => DateTime.make(`${day}T00:00:00.000Z`)),
    O.match({
      onNone: () => day,
      onSome: (midnight) => DateTime.formatUtc(midnight, { locale, month: "long", day: "numeric", year: "numeric" })
    })
  )
)

/**
 * How a chosen day or range reads on a filter's button: in words, in the reader's language (decision
 * a-picked-day-reads-in-words-on-its-filter), the month in full as today's button writes it (decision
 * a-picked-days-month-is-written-in-full): "January 3, 2024" in English and "3 de enero de 2024" in Spanish; a range
 * is its first and last day joined by " - ", one day when both are the same, as today's. The cells still read a day as
 * written (decision a-day-in-a-table-reads-as-written). Text that is not a day reads as written.
 *
 * **Example** (Read a picked range in English words)
 *
 * ```ts
 * import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
 * import { daysLabel } from "./RangeFilter.rules.ts"
 *
 * daysLabel("2024-01-03", O.some("2024-02-01"), "en") // => "January 3, 2024 - February 1, 2024"
 * ```
 *
 * @category rules
 */
export const daysLabel: {
  (to: O.Option<string>, locale: string): (from: string) => string
  (from: string, to: O.Option<string>, locale: string): string
} = dual(3, (from: string, to: O.Option<string>, locale: string): string =>
  to.pipe(
    O.filter((last) => last !== from),
    O.match({
      onNone: () => dayInSentence(from, locale),
      onSome: (last) => `${dayInSentence(from, locale)} - ${dayInSentence(last, locale)}`
    })
  )
)
