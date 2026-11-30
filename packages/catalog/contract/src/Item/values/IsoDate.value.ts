/**
 * A day on the calendar, written year-month-day, as a pattern and as the import's own reading of a year, a month and
 * a day.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

// A day on the calendar as one pattern: the 31-day months, the 30-day months, February to the 28th, and the 29th of
// February in a leap year (every fourth year, a century only when it divides by 400). 2024-02-30 and 2024-13-45 have
// the form and are no day. It accepts exactly the days the import's own reading does (`isoDate`, a test holds the two
// together), so an edit cannot store a day a file could not; and it is what a test draws from, so every drawn day is
// a day.
const yearDigits = "[1-9][0-9]{3}"
const leapYear = "([1-9][0-9](0[48]|[2468][048]|[13579][26])|([2468][048]|[13579][26])00)"
/** A year-month-day that is on the calendar, from year 1000 to 9999: what `isoDate` accepts, as a pattern. */
export const calendarDayPattern = new RegExp(
  `^(${yearDigits}-((0[13578]|1[02])-(0[1-9]|[12][0-9]|3[01])|(0[469]|11)-(0[1-9]|[12][0-9]|30)|02-(0[1-9]|1[0-9]|2[0-8]))` +
    `|${leapYear}-02-29)$`
)

/** A day on the calendar, written year-month-day. */
export const IsoDate = S.String.check(
  S.isPattern(calendarDayPattern, { expected: "a day on the calendar, written year-month-day" })
)
/** The decoded value of `IsoDate`. */
export type IsoDate = typeof IsoDate.Type
/** The encoded value of `IsoDate`, written out. */
export declare namespace IsoDate {
  export type Encoded = string
}

const daysIn: {
  (year: number): (month: number) => number
  (month: number, year: number): number
} = dual(2, (month: number, year: number): number =>
  month === 2
    ? year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
      ? 29
      : 28
    : A.contains([4, 6, 9, 11], month)
      ? 30
      : 31
)

/**
 * The ISO date for a year, month and day, or none when there is no such day.
 *
 * @example isoDate({ year: 2026, month: 3, day: 4 }) // O.some("2026-03-04")
 * @example isoDate({ year: 2026, month: 2, day: 30 }) // O.none()
 */
export const isoDate = (input: { readonly year: number; readonly month: number; readonly day: number }) => {
  const { year, month, day } = input
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > daysIn(month, year)) {
    return O.none<string>()
  }
  return O.some(`${year}-${Str.padStart(2, "0")(`${month}`)}-${Str.padStart(2, "0")(`${day}`)}`)
}
