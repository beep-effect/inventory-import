/**
 * The number and day filters' rules over plain values, copied from today's `data-table-slider-filter.tsx` and
 * `data-table-utils.ts` where they read a TanStack column: the slider's step, the bounds two boxes give, a day for the
 * calendar and back, and how a chosen day reads.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import { dual, pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as Formatters from "@beep/locale/Formatters"
import type { LocaleTag } from "@beep/locale/LocaleTag"
import { Reader } from "@beep/locale/Reader"

import { saidOf } from "./Said.rules.ts"
import { isBlankText } from "./Text.rules.ts"
import { RangeBoxText } from "./values/BoundsDraft.value.ts"

const CALENDAR_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

// A bound as the slider says it: two decimals at most.
const twoDecimals = Formatters.NumberOptions.make({ maximumFractionDigits: O.some(2) })

// A day's text matched as its whole, its year, month and day, each read as a number.
const readDayParts = S.decodeUnknownOption(S.Tuple([S.Unknown, S.Finite, S.Finite, S.Finite]))

/**
 * The slider's step, as today's: 1 up to a span of 100, else the power of ten a hundredth of the span reaches.
 *
 * @category getters
 */
export const getRangeStep: {
  /**
   * Data-last: the highest value first, for a pipe from the lowest.
   *
   * **Example** (Step over a wide span)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { getRangeStep } from "@inventory/data-table/RangeFilter.rules"
   *
   * pipe(0, getRangeStep(25_000)) // => 100
   * ```
   */
  (max: number): (min: number) => number
  /**
   * Data-first: the lowest and the highest value.
   *
   * **Example** (A narrow span steps by one)
   *
   * ```ts
   * import { getRangeStep } from "@inventory/data-table/RangeFilter.rules"
   *
   * getRangeStep(0, 80) // => 1
   * ```
   */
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
 * @category getters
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

// A number held inside the bounds, where there are any.
const heldIn =
  (options: RangeFilterOptions) =>
  (number: number): number =>
    O.match(O.fromUndefinedOr(options.bounds), {
      onNone: () => number,
      onSome: ([minimum, maximum]) => Num.clamp(number, { minimum, maximum })
    })

// Whether a number lies outside the bounds, where there are any.
const outsideOf =
  (options: RangeFilterOptions) =>
  (number: number): boolean =>
    O.exists(O.fromUndefinedOr(options.bounds), ([minimum, maximum]) => !Num.between(number, { minimum, maximum }))

// Whether a start is after its end, both given.
const isAfter = ([start, end]: readonly [O.Option<number>, O.Option<number>]): boolean =>
  O.exists(start, (from) => O.exists(end, (to) => from > to))

/**
 * The bounds two boxes give when they are committed, as today's: each read as a number and held inside the bounds,
 * an empty or unreadable box none, a start after its end swapped.
 *
 * @category getters
 */
export const getRangeFilterBounds: {
  /**
   * Data-last: the filter's options first, for a reader of each pair of boxes.
   *
   * **Example** (Hold a typed end inside the bounds)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { getRangeFilterBounds } from "@inventory/data-table/RangeFilter.rules"
   *
   * const committed = getRangeFilterBounds({ bounds: [0, 100] })
   * committed(["150", "abc"]) // => [O.some(100), O.none()]
   * ```
   */
  (options: RangeFilterOptions): (values: readonly [string, string]) => readonly [O.Option<number>, O.Option<number>]
  /**
   * Data-first: the two boxes' texts and the filter's options.
   *
   * **Example** (Swap a start typed after its end)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { getRangeFilterBounds } from "@inventory/data-table/RangeFilter.rules"
   *
   * getRangeFilterBounds(["40", "10"], {}) // => [O.some(10), O.some(40)]
   * ```
   */
  (values: readonly [string, string], options: RangeFilterOptions): readonly [O.Option<number>, O.Option<number>]
} = dual(
  2,
  (values: readonly [string, string], options: RangeFilterOptions): readonly [O.Option<number>, O.Option<number>] => {
    const read = (value: string): O.Option<number> =>
      Num.parse(value).pipe(
        O.filter((number) => !Number.isNaN(number)),
        O.map(heldIn(options))
      )
    const ends = [read(values[0]), read(values[1])] as const
    return isAfter(ends) ? [ends[1], ends[0]] : ends
  }
)

/**
 * The bounds two boxes give while they are typed in, as today's: none while a box is unreadable, outside the bounds,
 * or the start is after the end (the box is then marked after a pause).
 *
 * @category getters
 */
export const getValidRangeFilterBounds: {
  /**
   * Data-last: the filter's options first, for a reader of each pair of boxes.
   *
   * **Example** (An end outside the bounds gives nothing yet)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { getValidRangeFilterBounds } from "@inventory/data-table/RangeFilter.rules"
   *
   * const typed = getValidRangeFilterBounds({ bounds: [0, 100] })
   * typed(["150", ""]) // => O.none()
   * ```
   */
  (
    options: RangeFilterOptions
  ): (values: readonly [string, string]) => O.Option<readonly [O.Option<number>, O.Option<number>]>
  /**
   * Data-first: the two boxes' texts and the filter's options.
   *
   * **Example** (An empty box is an open end)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { getValidRangeFilterBounds } from "@inventory/data-table/RangeFilter.rules"
   *
   * getValidRangeFilterBounds(["10", ""], { bounds: [0, 100] }) // => O.some([O.some(10), O.none<number>()] as const)
   * ```
   */
  (
    values: readonly [string, string],
    options: RangeFilterOptions
  ): O.Option<readonly [O.Option<number>, O.Option<number>]>
} = dual(
  2,
  (
    values: readonly [string, string],
    options: RangeFilterOptions
  ): O.Option<readonly [O.Option<number>, O.Option<number>]> => {
    const read = (value: string): O.Option<number> => (isBlankText(value) ? O.none() : O.some(Number(value)))
    const ends = [read(values[0]), read(values[1])] as const
    const outside = (bound: O.Option<number>) =>
      O.exists(bound, (number) => Number.isNaN(number) || outsideOf(options)(number))
    return outside(ends[0]) || outside(ends[1]) || isAfter(ends) ? O.none() : O.some(ends)
  }
)

/**
 * What a box of a range filter shows: the text typed in it, or `held`, the end of the range the filter holds.
 *
 * @category formatting
 */
export const boxText: {
  /**
   * Data-last: the end the filter holds first, for a pipe from a box.
   *
   * **Example** (A settled box shows the held end)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { boxText } from "@inventory/data-table/RangeFilter.rules"
   * import { RangeBoxText } from "@inventory/data-table/values/BoundsDraft.value"
   *
   * pipe(RangeBoxText.cases.Settled.make({}), boxText("100")) // => "100"
   * ```
   */
  (held: string): (box: RangeBoxText) => string
  /**
   * Data-first: the box and the end the filter holds.
   *
   * **Example** (A typed box shows what was typed)
   *
   * ```ts
   * import { boxText } from "@inventory/data-table/RangeFilter.rules"
   * import { RangeBoxText } from "@inventory/data-table/values/BoundsDraft.value"
   *
   * boxText(RangeBoxText.cases.Typed.make({ text: "4" }), "100") // => "4"
   * ```
   */
  (box: RangeBoxText, held: string): string
} = dual(2, (box: RangeBoxText, held: string): string =>
  RangeBoxText.match(box, { Typed: ({ text }) => text, Settled: () => held })
)

/**
 * A bound of the slider as its words say it: in the reader's language, two decimals at most, and as written where no
 * number reads it.
 *
 * @category formatting
 */
export const boundText: {
  /**
   * Data-last: the reader's language first, for a pipe from the bound.
   *
   * **Example** (A Spanish reader's thousands)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import { boundText } from "@inventory/data-table/RangeFilter.rules"
   *
   * pipe(12_500.5, boundText(readerTags.spanish)) // => "12.500,5"
   * ```
   */
  (locale: LocaleTag): (amount: number) => string
  /**
   * Data-first: the bound and the reader's language.
   *
   * **Example** (An English reader's two decimals)
   *
   * ```ts
   * import { readerTags } from "@beep/locale/LocaleTag"
   * import { boundText } from "@inventory/data-table/RangeFilter.rules"
   *
   * boundText(4.567, readerTags.english) // => "4.57"
   * ```
   */
  (amount: number, locale: LocaleTag): string
} = dual(2, (amount: number, locale: LocaleTag): string => {
  const formatters = Formatters.make(Reader.make({ tag: locale, zone: DateTime.zoneMakeNamedUnsafe("UTC") }))
  return saidOf(
    {
      words: O.some((value) =>
        P.isNumber(value)
          ? BigDecimal.fromNumber(value).pipe(O.flatMap((bound) => formatters.number(bound, twoDecimals)))
          : O.none()
      )
    },
    amount
  ).text
})

/**
 * The range a slider filter chooses from two ends over the span the slider is drawn over: an end left empty is the
 * span's own, and the whole span chooses no range (today's `setRangeFilter`).
 *
 * @category getters
 */
export const chosenRange: {
  /**
   * Data-last: the slider's span first, for a pipe from the two ends.
   *
   * **Example** (The whole span chooses no range)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { chosenRange } from "@inventory/data-table/RangeFilter.rules"
   *
   * pipe([O.some(0), O.some(100)] as const, chosenRange([0, 100])) // => O.none()
   * ```
   */
  (
    span: readonly [number, number]
  ): (ends: readonly [O.Option<number>, O.Option<number>]) => O.Option<readonly [number, number]>
  /**
   * Data-first: the two ends and the slider's span.
   *
   * **Example** (An empty end is the span's own)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { chosenRange } from "@inventory/data-table/RangeFilter.rules"
   *
   * chosenRange([O.some(20), O.none()], [0, 100]) // => O.some([20, 100] as const)
   * ```
   */
  (
    ends: readonly [O.Option<number>, O.Option<number>],
    span: readonly [number, number]
  ): O.Option<readonly [number, number]>
} = dual(
  2,
  (
    [start, end]: readonly [O.Option<number>, O.Option<number>],
    [min, max]: readonly [number, number]
  ): O.Option<readonly [number, number]> =>
    O.match(start, {
      onNone: () =>
        O.match(end, {
          onNone: () => O.none(),
          onSome: (to) => (to >= max ? O.none() : O.some([min, to] as const))
        }),
      onSome: (from) =>
        O.match(end, {
          onNone: () => (from <= min ? O.none() : O.some([from, max] as const)),
          onSome: (to) => (from <= min && to >= max ? O.none() : O.some([from, to] as const))
        })
    })
)

/**
 * The span a slider filter is drawn over: the column's lowest and highest value (one value spans to the next whole
 * number), or 0 to 100 when no row has one, as today's.
 *
 * @category getters
 */
export const sliderSpan = (bounds: O.Option<readonly [number, number]>): readonly [number, number] =>
  O.match(bounds, {
    onNone: () => [0, 100] as const,
    onSome: ([min, max]) => (min === max ? ([min, min + 1] as const) : ([min, max] as const))
  })

/**
 * A day as the calendar holds it: local midnight of that day (the calendar draws days in the browser's zone). None
 * for text that is not a day.
 *
 * @category converting
 */
export const dateOfDay = (day: string): O.Option<Date> =>
  O.fromNullishOr(CALENDAR_DATE_PATTERN.exec(day)).pipe(
    O.flatMap((match) => readDayParts(A.map(match, Number))),
    O.filter(([, year]) => year >= 100),
    O.flatMap(([, year, month, date]) => {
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
  )

/**
 * The day the calendar chose, written year-month-day in the browser's zone, as today's `formatFilterDate`.
 *
 * @category converting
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
  (locale: LocaleTag): (day: string) => string
  (day: string, locale: LocaleTag): string
} = dual(2, (day: string, locale: LocaleTag): string =>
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
 * @category formatting
 */
export const daysLabel: {
  /**
   * Data-last: the last day and the locale first, for a pipe from the first day.
   *
   * **Example** (One day picked)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { pipe } from "effect/Function"
   * import { daysLabel } from "@inventory/data-table/RangeFilter.rules"
   *
   * pipe("2024-01-03", daysLabel(O.none(), "en")) // => "January 3, 2024"
   * ```
   */
  (to: O.Option<string>, locale: LocaleTag): (from: string) => string
  /**
   * Data-first: the first day, the last day and the locale.
   *
   * **Example** (Read a picked range in English words)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { daysLabel } from "@inventory/data-table/RangeFilter.rules"
   *
   * daysLabel("2024-01-03", O.some("2024-02-01"), "en") // => "January 3, 2024 - February 1, 2024"
   * ```
   */
  (from: string, to: O.Option<string>, locale: LocaleTag): string
} = dual(3, (from: string, to: O.Option<string>, locale: LocaleTag): string =>
  to.pipe(
    O.filter((last) => last !== from),
    O.match({
      onNone: () => dayInSentence(from, locale),
      onSome: (last) => `${dayInSentence(from, locale)} - ${dayInSentence(last, locale)}`
    })
  )
)
