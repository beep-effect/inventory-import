/**
 * TOML's four date-time types: an offset date-time, a local date-time, a
 * local date and a local time. Effect's DateTime module models none of the
 * local-only variants (no offset, no time zone), so all four land here as
 * Schema.Class value objects with calendar validity, canonical `toString`
 * and structural equality.
 *
 * **Details**
 *
 * Leaf module: imports only `effect`. The scanner constructs these, value
 * stringify prints them, and the corpus harness compares them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $I } from "./internal/identity.ts"

const pad: {
  (value: number, width: number): string
  (width: number): (value: number) => string
} = dual(2, (value: number, width: number): string => Str.padStart(width, "0")(String(value)))

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]

const daysInMonth: {
  (year: number, month: number): number
  (month: number): (year: number) => number
} = dual(2, (year: number, month: number): number => {
  if (month === 2 && isLeapYear(year)) {
    return 29
  }
  return A.getUnsafe(MONTH_LENGTHS, month - 1)
})

const isRealCalendarDate = S.makeFilter(
  ({ year, month, day }: { readonly year: number; readonly month: number; readonly day: number }) => {
    const max = daysInMonth(year, month)
    return day <= max
      ? undefined
      : `day ${day} does not exist in ${pad(year, 4)}-${pad(month, 2)} (month has ${max} days)`
  },
  {
    title: "a real calendar date",
    description: "The day must exist in the given Gregorian month and year, accounting for leap years."
  }
)

const dateFields = {
  year: S.Int.check(
    S.isBetween(
      { minimum: 0, maximum: 9999 },
      {
        description: "The Gregorian calendar year must be from 0 through 9999, inclusive."
      }
    )
  ).pipe(S.annotateKey({ description: "Gregorian calendar year from 0000 through 9999." })),
  month: S.Int.check(
    S.isBetween(
      { minimum: 1, maximum: 12 },
      {
        description: "The Gregorian calendar month must be from 1 (January) through 12 (December), inclusive."
      }
    )
  ).pipe(
    S.annotateKey({
      description: "Gregorian calendar month from 1 (January) through 12 (December)."
    })
  ),
  day: S.Int.check(
    S.isBetween(
      { minimum: 1, maximum: 31 },
      {
        description:
          "The day of the month must be from 1 through 31, inclusive; the calendar filter additionally validates it against the month and year."
      }
    )
  ).pipe(
    S.annotateKey({
      description: "Day of the month from 1 through 31, additionally validated against the month and year."
    })
  )
}

const timeFields = {
  hour: S.Int.check(
    S.isBetween(
      { minimum: 0, maximum: 23 },
      {
        description: "The hour of the local time must be from 0 through 23, inclusive."
      }
    )
  ).pipe(S.annotateKey({ description: "Hour of the local time from 0 through 23." })),
  minute: S.Int.check(
    S.isBetween(
      { minimum: 0, maximum: 59 },
      {
        description: "The minute of the local time must be from 0 through 59, inclusive."
      }
    )
  ).pipe(S.annotateKey({ description: "Minute of the local time from 0 through 59." })),
  second: S.Int.check(
    S.isBetween(
      { minimum: 0, maximum: 60 },
      {
        description:
          "The second of the local time must be from 0 through 60, inclusive, tolerating the RFC 3339 leap second."
      }
    )
  ).pipe(
    S.annotateKey({
      description: "Second of the local time from 0 through 60, tolerating the RFC 3339 leap second."
    })
  ),
  nanosecond: S.Int.check(
    S.isBetween(
      { minimum: 0, maximum: 999_999_999 },
      {
        description: "The fractional second must be from 0 through 999999999 nanoseconds, inclusive."
      }
    )
  ).pipe(
    S.annotateKey({
      description: "Fractional second expressed as nanoseconds from 0 through 999999999."
    })
  )
}

function formatDate(date: { readonly year: number; readonly month: number; readonly day: number }): string {
  return `${pad(date.year, 4)}-${pad(date.month, 2)}-${pad(date.day, 2)}`
}

function formatTime(time: {
  readonly hour: number
  readonly minute: number
  readonly second: number
  readonly nanosecond: number
}): string {
  const base = `${pad(time.hour, 2)}:${pad(time.minute, 2)}:${pad(time.second, 2)}`
  if (time.nanosecond === 0) {
    return base
  }
  const fraction = Str.replace(/0+$/, "")(pad(time.nanosecond, 9))
  return `${base}.${fraction}`
}

function formatOffset(offsetMinutes: number): string {
  if (offsetMinutes === 0) {
    return "Z"
  }
  const sign = offsetMinutes < 0 ? "-" : "+"
  const magnitude = Math.abs(offsetMinutes)
  const hh = Math.trunc(magnitude / 60)
  const mm = magnitude % 60
  return `${sign}${pad(hh, 2)}:${pad(mm, 2)}`
}

/**
 * A TOML local date: `year`-`month`-`day` with no time-of-day or offset, validated against the real Gregorian calendar.
 *
 * **Example** (Format a leap-day date)
 *
 * ```ts
 * import { TomlLocalDate } from "@beep/toml/TomlDateTime";
 *
 * const value = TomlLocalDate.make({ year: 2024, month: 2, day: 29 });
 * value.toString() // => "2024-02-29"
 * ```
 *
 * @see {@link TomlLocalDate.Encoded} for fields such as `year` and `month`
 * @category models
 */
export class TomlLocalDate extends S.Class<TomlLocalDate, { readonly brand: unique symbol }>($I.id("TomlLocalDate"))(
  S.Struct(dateFields).check(isRealCalendarDate),
  {
    description:
      "A TOML local date: `year`-`month`-`day` with no time-of-day or offset, validated against the real Gregorian calendar."
  }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeResult = S.decodeResult(this)
  static readonly is = S.is(this)

  /**
   * Formats this calendar date as `YYYY-MM-DD`.
   *
   * **Example** (Format a leap-day date)
   *
   * ```ts
   * import { TomlLocalDate } from "@beep/toml/TomlDateTime";
   *
   * const value = TomlLocalDate.make({ year: 2024, month: 2, day: 29 });
   * value.toString() // => "2024-02-29"
   * ```
   *
   * @category formatting
   */
  override toString(): string {
    return formatDate(this)
  }
}
export declare namespace TomlLocalDate {
  /**
   * `TomlLocalDate` as it is encoded.
   *
   * @see {@link TomlLocalDate} for the schema that checks fields such as `year` and `month`
   * @category models
   */
  export interface Encoded {
    readonly year: number
    readonly month: number
    readonly day: number
  }
}

/**
 * A TOML local time: `hour`:`minute`:`second`[.`nanosecond`] with no date or offset. `second` tolerates the RFC 3339 leap second (0-60).
 *
 * **Example** (Format fractional local seconds)
 *
 * ```ts
 * import { TomlLocalTime } from "@beep/toml/TomlDateTime";
 *
 * const value = TomlLocalTime.make({ hour: 7, minute: 32, second: 0, nanosecond: 120_000_000 });
 * value.toString() // => "07:32:00.12"
 * ```
 *
 * @see {@link TomlLocalTime.Encoded} for fields such as `hour` and `minute`
 * @category models
 */
export class TomlLocalTime extends S.Class<TomlLocalTime, { readonly brand: unique symbol }>($I.id("TomlLocalTime"))(
  timeFields,
  {
    description:
      "A TOML local time: `hour`:`minute`:`second`[.`nanosecond`] with no date or offset. `second` tolerates the RFC 3339 leap second (0-60)."
  }
) {
  static readonly is = S.is(this)

  /**
   * Formats this time with seconds and an optional fraction trimmed to the shortest exact representation.
   *
   * **Example** (Format fractional local seconds)
   *
   * ```ts
   * import { TomlLocalTime } from "@beep/toml/TomlDateTime";
   *
   * const value = TomlLocalTime.make({ hour: 7, minute: 32, second: 0, nanosecond: 120_000_000 });
   * value.toString() // => "07:32:00.12"
   * ```
   *
   * @category formatting
   */
  override toString(): string {
    return formatTime(this)
  }
}
export declare namespace TomlLocalTime {
  /**
   * `TomlLocalTime` as it is encoded.
   *
   * @see {@link TomlLocalTime} for the schema that checks fields such as `hour` and `minute`
   * @category models
   */
  export interface Encoded {
    readonly hour: number
    readonly minute: number
    readonly second: number
    readonly nanosecond: number
  }
}

/**
 * A TOML local date-time: a TomlLocalDate and a TomlLocalTime combined, with no offset.
 *
 * **Example** (Format a date-time without an offset)
 *
 * ```ts
 * import { TomlLocalDateTime } from "@beep/toml/TomlDateTime";
 *
 * const value = TomlLocalDateTime.make({ year: 1979, month: 5, day: 27, hour: 7, minute: 32, second: 0, nanosecond: 0 });
 * value.toString() // => "1979-05-27T07:32:00"
 * ```
 *
 * @see {@link TomlLocalDateTime.Encoded} for fields such as `year` and `month`
 * @see {@link TomlLocalTime} for the time of day
 * @see {@link TomlLocalDate} for the calendar date
 * @category models
 */
export class TomlLocalDateTime extends S.Class<TomlLocalDateTime, { readonly brand: unique symbol }>(
  $I.id("TomlLocalDateTime")
)(S.Struct({ ...dateFields, ...timeFields }).check(isRealCalendarDate), {
  description: "A TOML local date-time: a TomlLocalDate and a TomlLocalTime combined, with no offset."
}) {
  static readonly is = S.is(this)

  /**
   * Formats this local date-time with a `T` separator and no offset.
   *
   * **Example** (Format a date-time without an offset)
   *
   * ```ts
   * import { TomlLocalDateTime } from "@beep/toml/TomlDateTime";
   *
   * const value = TomlLocalDateTime.make({ year: 1979, month: 5, day: 27, hour: 7, minute: 32, second: 0, nanosecond: 0 });
   * value.toString() // => "1979-05-27T07:32:00"
   * ```
   *
   * @category formatting
   */
  override toString(): string {
    return `${formatDate(this)}T${formatTime(this)}`
  }
}
export declare namespace TomlLocalDateTime {
  /**
   * `TomlLocalDateTime` as it is encoded.
   *
   * @see {@link TomlLocalDateTime} for the schema that checks fields such as `year` and `month`
   * @category models
   */
  export interface Encoded {
    readonly year: number
    readonly month: number
    readonly day: number
    readonly hour: number
    readonly minute: number
    readonly second: number
    readonly nanosecond: number
  }
}

/**
 * A TOML offset date-time: a TomlLocalDateTime plus `offsetMinutes` (-1439-1439). Parsing enforces `hh <= 23` / `mm <= 59` before construction; this class only bounds the combined minute count.
 *
 * **Example** (Format a negative UTC offset)
 *
 * ```ts
 * import { TomlOffsetDateTime } from "@beep/toml/TomlDateTime";
 *
 * const value = TomlOffsetDateTime.make({ year: 1979, month: 5, day: 27, hour: 7, minute: 32, second: 0, nanosecond: 0, offsetMinutes: -420 });
 * value.toString() // => "1979-05-27T07:32:00-07:00"
 * ```
 *
 * @see {@link TomlOffsetDateTime.Encoded} for fields such as `year` and `month`
 * @see {@link TomlLocalDateTime} for the date and time before adding an offset
 * @category models
 */
export class TomlOffsetDateTime extends S.Class<TomlOffsetDateTime, { readonly brand: unique symbol }>(
  $I.id("TomlOffsetDateTime")
)(
  S.Struct({
    ...dateFields,
    ...timeFields,
    offsetMinutes: S.Int.check(S.isBetween({ minimum: -1439, maximum: 1439 })).pipe(
      S.annotateKey({
        description:
          "Signed UTC offset in minutes from -1439 through 1439, inclusive; positive values are east of UTC, negative values are west, and zero renders as Z."
      })
    )
  }).check(isRealCalendarDate),
  {
    description:
      "A TOML offset date-time: a TomlLocalDateTime plus `offsetMinutes` (-1439-1439). Parsing enforces `hh <= 23` / `mm <= 59` before construction; this class only bounds the combined minute count."
  }
) {
  static readonly is = S.is(this)

  /**
   * Formats this date-time with `Z` for a zero offset or a signed `hh:mm` offset.
   *
   * **Example** (Format a negative UTC offset)
   *
   * ```ts
   * import { TomlOffsetDateTime } from "@beep/toml/TomlDateTime";
   *
   * const value = TomlOffsetDateTime.make({ year: 1979, month: 5, day: 27, hour: 7, minute: 32, second: 0, nanosecond: 0, offsetMinutes: -420 });
   * value.toString() // => "1979-05-27T07:32:00-07:00"
   * ```
   *
   * @category formatting
   */
  override toString(): string {
    return `${formatDate(this)}T${formatTime(this)}${formatOffset(this.offsetMinutes)}`
  }
}
export declare namespace TomlOffsetDateTime {
  /**
   * `TomlOffsetDateTime` as it is encoded.
   *
   * @see {@link TomlOffsetDateTime} for the schema that checks fields such as `year` and `month`
   * @category models
   */
  export interface Encoded {
    readonly year: number
    readonly month: number
    readonly day: number
    readonly hour: number
    readonly minute: number
    readonly second: number
    readonly nanosecond: number
    readonly offsetMinutes: number
  }
}
