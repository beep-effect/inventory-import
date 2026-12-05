/**
 * Dates as the person reads them. A module of its own, with nothing else in it, so a screen that shows one date (the
 * upload screen's "Continue" card) does not load the table code that the other formatting helpers bring in.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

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

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" })

/** A moment from the server, decoded where its payload is read, as the person's own date and time. */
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
  const year = (instant: DateTime.Utc) => DateTime.getPart(DateTime.setZone(instant, zone), "year")
  return year(at) === year(now)
})

/** A date and time for a table column: the year is left out while it is this year ("Nov 14, 5:28 AM"). */
export const whenShort: {
  (now: DateTime.Utc): (at: DateTime.Utc) => string
  (at: DateTime.Utc, now: DateTime.Utc): string
} = dual(2, (at: DateTime.Utc, now: DateTime.Utc): string =>
  DateTime.formatIntl(at, isThisYear(at, now) ? dayTime : dateTime)
)

const dayOnly = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" })
const dayAndYear = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" })

/** A moment as the person's own date, for a column too narrow for the time. The year shows once it is not this one. */
export const day: typeof whenShort = dual(2, (at: DateTime.Utc, now: DateTime.Utc): string =>
  DateTime.formatIntl(at, isThisYear(at, now) ? dayOnly : dayAndYear)
)
