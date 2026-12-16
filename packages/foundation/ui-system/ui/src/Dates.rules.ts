/**
 * Dates as the person reads them. A module of its own, with nothing else in it, so a screen that shows one date (the
 * upload screen's "Continue" card) does not load the table code that the other formatting helpers bring in.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

const BrowserDateText = S.DateFromString.pipe(
  S.decodeTo(S.DateTimeUtcFromDate),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

/**
 * Decode text from a browser date control or clipboard using the browser's legacy date grammar.
 * An unzoned time is read in the browser's local timezone.
 *
 * @category converting
 */
export const readBrowserDateText = (text: string): O.Option<DateTime.Utc> => BrowserDateText.decodeOption(text)

const padded = (length: number) => (value: number) => Str.padStart(length, "0")(String(value))

/**
 * The day a `Date` falls on in the browser's local calendar, written `YYYY-MM-DD`: what a calendar's value holds.
 * Read from the local year, month and day, so an evening in a zone west of UTC keeps its own day.
 *
 * @category converting
 */
export const isoDayOf = (date: Date): string =>
  `${padded(4)(date.getFullYear())}-${padded(2)(date.getMonth() + 1)}-${padded(2)(date.getDate())}`

const IsoDay = /^\d{4}-\d{2}-\d{2}$/

/**
 * Local midnight of a `YYYY-MM-DD` day, as a calendar's value hands it back; none for text that is not a real day
 * (`2026-02-30`, `2026-3-8`). The day is read in the browser's local calendar, never as UTC.
 *
 * @category converting
 */
export const dateOfIsoDay = (iso: string): O.Option<Date> =>
  IsoDay.test(iso)
    ? readBrowserDateText(`${iso}T00:00:00`).pipe(
        O.map(DateTime.toDateUtc),
        O.filter((date) => isoDayOf(date) === iso)
      )
    : O.none()

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" })

/**
 * A moment from the server, decoded where its payload is read, as the person's own date and time.
 *
 * @category formatting
 */
export const when = (at: DateTime.Utc): string => DateTime.formatIntl(at, dateTime)

const dayTime = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit"
})

const isThisYear: {
  (now: DateTime.Utc): (at: DateTime.Utc) => boolean
  (at: DateTime.Utc, now: DateTime.Utc): boolean
} = dual(2, (at: DateTime.Utc, now: DateTime.Utc): boolean => {
  const zone = DateTime.zoneMakeLocal()
  const year = (instant: DateTime.Utc) => instant.pipe(DateTime.setZone(zone), DateTime.getPart("year"))
  return year(at) === year(now)
})

/** A moment written with one format while it is in this year, with the other once it is not. */
const byYear = (formats: {
  readonly thisYear: Intl.DateTimeFormat
  readonly otherYear: Intl.DateTimeFormat
}): {
  (now: DateTime.Utc): (at: DateTime.Utc) => string
  (at: DateTime.Utc, now: DateTime.Utc): string
} =>
  dual(2, (at: DateTime.Utc, now: DateTime.Utc): string =>
    DateTime.formatIntl(at, isThisYear(at, now) ? formats.thisYear : formats.otherYear)
  )

/**
 * A date and time for a table column: the year is left out while it is this year ("Nov 14, 5:28 AM").
 *
 * @category formatting
 */
export const whenShort: {
  /**
   * Data-last. Showing the year for a previous summer.
   *
   * **Example** (Showing the year for a previous summer)
   *
   * ```ts
   * import { whenShort } from "@inventory/ui/Dates.rules"
   * import * as DateTime from "effect/DateTime"
   *
   * const at = DateTime.makeUnsafe("2024-07-15T12:00:00Z")
   *
   * const now = DateTime.makeUnsafe("2025-07-15T12:00:00Z")
   * const expected = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(DateTime.toDateUtc(at))
   * whenShort(now)(at) === expected // => true
   * ```
   */
  (now: DateTime.Utc): (at: DateTime.Utc) => string
  /**
   * Data-first. Using the short format within the same year.
   *
   * **Example** (Using the short format within the same year)
   *
   * ```ts
   * import { whenShort } from "@inventory/ui/Dates.rules"
   * import * as DateTime from "effect/DateTime"
   *
   * const at = DateTime.makeUnsafe("2024-07-15T12:00:00Z")
   *
   * const expected = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(DateTime.toDateUtc(at))
   * whenShort(at, at) === expected // => true
   * ```
   */
  (at: DateTime.Utc, now: DateTime.Utc): string
} = byYear({ thisYear: dayTime, otherYear: dateTime })

const dayOnly = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" })
const dayAndYear = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" })

/**
 * A moment as the person's own date, for a column too narrow for the time. The year shows once it is not this one.
 *
 * @category formatting
 */
export const day: {
  /**
   * Data-last. Showing the year for a previous summer.
   *
   * **Example** (Showing the year for a previous summer)
   *
   * ```ts
   * import { day } from "@inventory/ui/Dates.rules"
   * import * as DateTime from "effect/DateTime"
   *
   * const at = DateTime.makeUnsafe("2024-07-15T12:00:00Z")
   *
   * const now = DateTime.makeUnsafe("2025-07-15T12:00:00Z")
   * const expected = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(DateTime.toDateUtc(at))
   * day(now)(at) === expected // => true
   * ```
   */
  (now: DateTime.Utc): (at: DateTime.Utc) => string
  /**
   * Data-first. Using the short format within the same year.
   *
   * **Example** (Using the short format within the same year)
   *
   * ```ts
   * import { day } from "@inventory/ui/Dates.rules"
   * import * as DateTime from "effect/DateTime"
   *
   * const at = DateTime.makeUnsafe("2024-07-15T12:00:00Z")
   *
   * const expected = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(DateTime.toDateUtc(at))
   * day(at, at) === expected // => true
   * ```
   */
  (at: DateTime.Utc, now: DateTime.Utc): string
} = byYear({ thisYear: dayOnly, otherYear: dayAndYear })
