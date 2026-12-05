/**
 * Dates as a workbook holds them: a serial number of days in one of two date systems, and the calendar fields a
 * sheet shows for it. A date cell keeps its serial, since a workbook date has no time zone and one serial names a
 * day no calendar has.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"
import { DAYS_1904, partsOf, serialOf } from "./internal/serial.ts"

/**
 * The day a workbook's date serials count from
 *
 * **Details**
 *
 * Which day a workbook counts from: 1900 (serial 1 is 1 January 1900, and serial 60 is 29 February 1900, a day that
 * never was) or 1904 (serial 0 is 1 January 1904).
 *
 * @category models
 */
export const XlsxDateSystem = LiteralKit(["Date1900", "Date1904"]).pipe(
  $I.annotate("XlsxDateSystem", { description: "The day a workbook's date serials count from" })
)

/**
 * Runtime type of {@link XlsxDateSystem}.
 *
 * @category models
 */
export type XlsxDateSystem = typeof XlsxDateSystem.Type

export declare namespace XlsxDateSystem {
  /**
   * `XlsxDateSystem` on the wire.
   *
   * @category models
   */
  export type Encoded = "Date1900" | "Date1904"
}

/**
 * The last moment Excel shows: the end of 31 December 9999.
 *
 * @category constants
 */
export const MAX_SERIAL = 2_958_465.999

/**
 * The last serial a date system shows a calendar for: the end of 31 December 9999, which is 1,462 days earlier
 * counted from 1904 than from 1900. A serial past it is a number no calendar field can hold.
 *
 * **Example** (The two systems)
 *
 * ```ts
 * import { maxSerialOf } from "@beep/xlsx/XlsxSerial"
 *
 * maxSerialOf("Date1900") // => 2958465.999
 * maxSerialOf("Date1904") // => 2957003.999
 * ```
 *
 * @category getters
 */
export const maxSerialOf = (system: XlsxDateSystem): number =>
  system === "Date1904" ? MAX_SERIAL - DAYS_1904 : MAX_SERIAL

/**
 * A date or time as a count of days; the fraction is the time of day
 *
 * **Details**
 *
 * A date or time as a count of days, the time of day its fraction.
 *
 * @category models
 */
export const XlsxSerial = S.Finite.check(S.isBetween({ minimum: 0, maximum: MAX_SERIAL })).pipe(
  $I.annotate("XlsxSerial", { description: "A date or time as a count of days; the fraction is the time of day" })
)

/**
 * Runtime type of {@link XlsxSerial}.
 *
 * @category models
 */
export type XlsxSerial = typeof XlsxSerial.Type

export declare namespace XlsxSerial {
  /**
   * `XlsxSerial` on the wire.
   *
   * @category models
   */
  export type Encoded = number
}

const field: {
  (maximum: number, description: string): (minimum: number) => S.Int
  (minimum: number, maximum: number, description: string): S.Int
} = dual(3, (minimum: number, maximum: number, description: string): S.Int =>
  S.Int.check(S.isBetween({ minimum, maximum })).pipe(S.annotateKey({ description }))
)

/**
 * The calendar fields a sheet shows for a serial
 *
 * **Details**
 *
 * What a serial means on the sheet's calendar. It is not a `DateTime`: serial 60 in the 1900 system is 29 February
 * 1900 and serial 0 is "January 0", days Excel shows and no calendar has.
 *
 * **Example** (The day that never was)
 *
 * ```ts
 * import { XlsxCalendar } from "@beep/xlsx/XlsxSerial"
 *
 * const leap = XlsxCalendar.fromSerial(60, "Date1900")
 * ;[leap.year, leap.month, leap.day] // => [1900, 2, 29]
 * XlsxCalendar.fromSerial(61, "Date1900").day // => 1
 * ```
 *
 * @category models
 */
export class XlsxCalendar extends S.Opaque<XlsxCalendar, { readonly brand: unique symbol }>()(
  S.Struct({
    year: field(1900, 9999, "The year the sheet shows"),
    month: field(1, 12, "The month, from 1"),
    day: field(0, 31, "The day of the month; 0 only for serial 0 of the 1900 system"),
    hour: field(0, 23, "The hour, from 0"),
    minute: field(0, 59, "The minute"),
    second: field(0, 59, "The whole second")
  }).pipe($I.annotate("XlsxCalendar", { description: "The calendar fields a sheet shows for a serial" }))
) {
  /** The calendar fields of a serial in a date system. */
  static readonly fromSerial: {
    (serial: XlsxSerial, system: XlsxDateSystem): XlsxCalendar
    (system: XlsxDateSystem): (serial: XlsxSerial) => XlsxCalendar
  } = dual(2, (serial: XlsxSerial, system: XlsxDateSystem): XlsxCalendar => {
    const parts = partsOf({ serial, date1904: system === "Date1904" })
    return XlsxCalendar.make({
      year: parts.year,
      month: parts.month,
      day: parts.day,
      hour: parts.hour,
      minute: parts.minute,
      second: parts.second
    })
  })

  /**
   * The calendar fields of a serial in a date system, when the system's calendar has that day: none past
   * `maxSerialOf(system)`, which `fromSerial` cannot hold (a 1904 serial near the end of 9999).
   */
  static readonly fromSerialOption: {
    (serial: XlsxSerial, system: XlsxDateSystem): O.Option<XlsxCalendar>
    (system: XlsxDateSystem): (serial: XlsxSerial) => O.Option<XlsxCalendar>
  } = dual(2, (serial: XlsxSerial, system: XlsxDateSystem): O.Option<XlsxCalendar> =>
    serial <= maxSerialOf(system) ? O.some(XlsxCalendar.fromSerial(serial, system)) : O.none()
  )

  /** The serial of calendar fields in a date system, when the sheet's calendar has that moment. */
  static readonly toSerial: {
    (
      calendar: Pick<XlsxCalendar, "year" | "month" | "day" | "hour" | "minute" | "second">,
      system: XlsxDateSystem
    ): O.Option<XlsxSerial>
    (
      system: XlsxDateSystem
    ): (calendar: Pick<XlsxCalendar, "year" | "month" | "day" | "hour" | "minute" | "second">) => O.Option<XlsxSerial>
  } = dual(
    2,
    (
      calendar: Pick<XlsxCalendar, "year" | "month" | "day" | "hour" | "minute" | "second">,
      system: XlsxDateSystem
    ): O.Option<XlsxSerial> =>
      O.filter(serialOf({ parts: calendar, date1904: system === "Date1904" }), (serial) => serial <= MAX_SERIAL)
  )

  /**
   * The moment a serial names, read as UTC, when a real calendar has it: none for serial 60 and for serials below 1
   * in the 1900 system.
   */
  static readonly toDateTime: {
    (serial: XlsxSerial, system: XlsxDateSystem): O.Option<DateTime.Utc>
    (system: XlsxDateSystem): (serial: XlsxSerial) => O.Option<DateTime.Utc>
  } = dual(2, (serial: XlsxSerial, system: XlsxDateSystem): O.Option<DateTime.Utc> => {
    const parts = partsOf({ serial, date1904: system === "Date1904" })
    if (parts.day === 0 || (parts.year === 1900 && parts.month === 2 && parts.day === 29)) return O.none()
    return DateTime.make({
      year: parts.year,
      month: parts.month,
      day: parts.day,
      hours: parts.hour,
      minutes: parts.minute,
      seconds: parts.second
    })
  })
}

export declare namespace XlsxCalendar {
  /**
   * `XlsxCalendar` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly year: number
    readonly month: number
    readonly day: number
    readonly hour: number
    readonly minute: number
    readonly second: number
  }
}
