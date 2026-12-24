/**
 * A day on the calendar from year 1000, written year-month-day, and the import's own reading of a year, a month and a
 * day.
 *
 * **Details**
 *
 * decision: 2026-12-03-a-calendar-day-goes-to-beep-schema-upstream-first
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { CalendarDay, calendarDayFromParts } from "@beep/schema/LocalDate"
import { withStatics } from "@beep/schema/SchemaUtils"
import { codecStatics } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"

// CalendarDay validates the calendar itself. The importer also rejects years below 1000 to catch mistyped years.
const firstYear = 1000
const yearOf = (day: string): number => Number(Str.slice(0, 4)(day))
const isCalendarDay = S.is(CalendarDay)
const isDayFromYear1000 = (input: unknown): input is string => isCalendarDay(input) && yearOf(input) >= firstYear

// A day drawn for a test is drawn from `CalendarDay`, and a year before 1000 moves 2000 years on. A year and the year
// 2000 later are leap years alike (2000 divides by 400), so every drawn value is still a day, and none is thrown away:
// nearly half of `CalendarDay`'s draws fall before 1000.
const movedPastYear1000 = (day: string): string =>
  yearOf(day) >= firstYear ? day : `${yearOf(day) + 2000}${Str.slice(4)(day)}`

const DayFromYear1000 = S.declare(isDayFromYear1000).pipe(
  $I.annotate("DayFromYear1000", {
    description: "A day on the calendar from year 1000",
    expected: "a day on the calendar from year 1000, written year-month-day",
    toCodecArbitrary: () =>
      S.link<string>()(CalendarDay, {
        decode: SchemaGetter.transform(movedPastYear1000),
        encode: SchemaGetter.forbiddenEncoding
      })
  })
)

const DayText = CalendarDay.pipe(S.annotate({ format: "date" }), S.decodeTo(DayFromYear1000))
const fromDayText = (day: string): DateTime.Utc => DateTime.makeUnsafe(`${day}T00:00:00.000Z`)
const UtcDay = S.declare(
  (at: unknown): at is DateTime.Utc =>
    DateTime.isDateTime(at) &&
    DateTime.isUtc(at) &&
    DateTime.getPartUtc(at, "year") >= firstYear &&
    DateTime.getPartUtc(at, "year") <= 9999 &&
    DateTime.Equivalence(at, DateTime.startOf(at, "day"))
).pipe(
  $I.annotate("UtcDay", {
    description: "Midnight UTC on a calendar day from year 1000 to 9999",
    toCodecArbitrary: () =>
      S.link<DateTime.Utc>()(DayText, {
        decode: SchemaGetter.transform(fromDayText),
        encode: SchemaGetter.transform(DateTime.formatIsoDateUtc)
      })
  })
)

/**
 * A day on the calendar from year 1000, written year-month-day: a string on the wire and in the database.
 *
 * **Details**
 *
 * The decoded value holds midnight UTC on the written day.
 *
 * @see {@link IsoDate.Encoded} for the iso date supplied as a string
 * @category models
 */
export const IsoDate = DayText.pipe(
  S.decodeTo(
    UtcDay,
    SchemaTransformation.transform({
      decode: fromDayText,
      encode: DateTime.formatIsoDateUtc
    })
  ),
  $I.annotate("IsoDate", {
    description:
      "A day on the calendar from year 1000, written year-month-day: a string on the wire and in the database."
  }),
  withStatics(codecStatics)
)
export type IsoDate = typeof IsoDate.Type
export declare namespace IsoDate {
  /**
   * The encoded value of `IsoDate`, written out.
   *
   * @see {@link IsoDate} for the schema that checks the iso date supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The ISO date for a year, month and day, or none when there is no such day or its year is before 1000.
 *
 * **Example** (Rejecting impossible calendar dates)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 * import { isoDate } from "@inventory/catalog-contract/Item/values/IsoDate.value"
 *
 * O.map(isoDate({ year: 2026, month: 3, day: 4 }), DateTime.formatIsoDateUtc) // => O.some("2026-03-04")
 * isoDate({ year: 2026, month: 2, day: 30 }) // => O.none()
 * isoDate({ year: 24, month: 3, day: 4 }) // => O.none()
 * ```
 *
 * @category constructors
 */
export const isoDate = (input: {
  readonly year: number
  readonly month: number
  readonly day: number
}): O.Option<IsoDate> => O.flatMap(calendarDayFromParts(input), IsoDate.decodeOption)
