/**
 * Dates as the person reads them. A module of its own, with nothing else in it, so a screen that shows one date (the
 * upload screen's "Continue" card) does not load the table code that the other formatting helpers bring in.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

const readInstant = S.decodeOption(S.DateTimeUtcFromString)
const instantOf = (at: string | DateTime.Utc) => (P.isString(at) ? readInstant(at) : O.some(at))

const dateTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" })

/** A moment from the server (an instant, or its ISO text) as the person's own date and time. */
export const when = (at: string | DateTime.Utc): string =>
  O.match(instantOf(at), {
    onNone: () => String(at),
    onSome: (date) => dateTime.format(DateTime.toDateUtc(date))
  })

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
  (now: DateTime.Utc): (at: string | DateTime.Utc) => string
  (at: string | DateTime.Utc, now: DateTime.Utc): string
} = dual(2, (at: string | DateTime.Utc, now: DateTime.Utc): string =>
  O.match(instantOf(at), {
    onNone: () => String(at),
    onSome: (parsed) => (isThisYear(parsed, now) ? dayTime : dateTime).format(DateTime.toDateUtc(parsed))
  })
)

const dayOnly = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" })
const dayAndYear = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" })

/** A moment as the person's own date, for a column too narrow for the time. The year shows once it is not this one. */
export const day: typeof whenShort = dual(2, (at: string | DateTime.Utc, now: DateTime.Utc): string =>
  O.match(instantOf(at), {
    onNone: () => String(at),
    onSome: (parsed) => (isThisYear(parsed, now) ? dayOnly : dayAndYear).format(DateTime.toDateUtc(parsed))
  })
)
