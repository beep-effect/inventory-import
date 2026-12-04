/**
 * A day on the calendar from year 1000, written year-month-day, and the import's own reading of a year, a month and a
 * day.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { CalendarDay, calendarDayFromParts } from "@beep/schema/LocalDate"

import { $I } from "../../internal/identity.ts"

// `CalendarDay` (@beep/schema) decides which days exist, from year 1 to 9999. The import also refuses a year before
// 1000: a file's 0024-03-04 is a typo, not a day of the first century (2026-12-03, "a calendar day goes to @beep/schema
// upstream first").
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

/** A day on the calendar from year 1000, written year-month-day: a string on the wire and in the database. */
export const IsoDate = CalendarDay.pipe(
  S.decodeTo(DayFromYear1000),
  $I.annotate("IsoDate", {
    description:
      "A day on the calendar from year 1000, written year-month-day: a string on the wire and in the database."
  })
)
/** The decoded value of `IsoDate`. */
export type IsoDate = typeof IsoDate.Type
/** The encoded value of `IsoDate`, written out. */
export declare namespace IsoDate {
  export type Encoded = string
}

const decodeIsoDate = S.decodeOption(IsoDate)

/**
 * The ISO date for a year, month and day, or none when there is no such day or its year is before 1000.
 *
 * @example isoDate({ year: 2026, month: 3, day: 4 }) // O.some("2026-03-04")
 * @example isoDate({ year: 2026, month: 2, day: 30 }) // O.none()
 * @example isoDate({ year: 24, month: 3, day: 4 }) // O.none()
 */
export const isoDate = (input: {
  readonly year: number
  readonly month: number
  readonly day: number
}): O.Option<IsoDate> => O.flatMap(calendarDayFromParts(input), decodeIsoDate)
