/**
 * The arithmetic between a date serial and the calendar a sheet shows for it (ECMA-376 part 1, 18.17.4.1).
 * The 1900 system counts 1 as 1 January 1900 and keeps 29 February 1900, a day that never was, as serial 60, so
 * every later serial is one more than the true day count. The 1904 system counts 0 as 1 January 1904 and has no
 * such day. Serial 0 in the 1900 system is shown as "January 0, 1900". Nothing here has a time zone.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { $I } from "./identity.ts"

/** What a serial means on the sheet's calendar, with what rendering needs beside the six calendar fields. */
class SerialParts extends S.Opaque<SerialParts, { readonly brand: unique symbol }>()(
  S.Struct({
    days: S.Int.annotateKey({ description: "Whole serial days after any carry at midnight" }),
    year: S.Int.annotateKey({ description: "Calendar year before the public calendar bounds are applied" }),
    month: S.Int.annotateKey({ description: "Calendar month, starting at 1" }),
    day: S.Int.annotateKey({ description: "Day of the month, including January day zero in the 1900 system" }),
    hour: S.Int.annotateKey({ description: "Hour of the day, starting at 0" }),
    minute: S.Int.annotateKey({ description: "Minute within the hour" }),
    second: S.Int.annotateKey({ description: "Whole second within the minute" }),
    fraction: S.Finite.annotateKey({ description: "The fraction of a second, zero below one millionth" }),
    weekday: S.Int.annotateKey({ description: "Excel weekday, from Sunday at 0 through Saturday at 6" })
  }).pipe($I.annotate("SerialParts", { description: "Calendar arithmetic result used to render a serial" }))
) {}

/** Days from 1970-01-01 to a civil date (proleptic Gregorian). */
const daysFromCivil: {
  (month: number, day: number): (year: number) => number
  (year: number, month: number, day: number): number
} = dual(3, (year: number, month: number, day: number): number => {
  const y = month <= 2 ? year - 1 : year
  const era = Math.floor(y / 400)
  const yoe = y - era * 400
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy
  return era * 146_097 + doe - 719_468
})

/** The civil date a count of days from 1970-01-01 is. */
const civilFromDays = (days: number): readonly [year: number, month: number, day: number] => {
  const z = days + 719_468
  const era = Math.floor(z / 146_097)
  const doe = z - era * 146_097
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36_524) - Math.floor(doe / 146_096)) / 365)
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100))
  const mp = Math.floor((5 * doy + 2) / 153)
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1
  const month = mp < 10 ? mp + 3 : mp - 9
  return [month <= 2 ? yoe + era * 400 + 1 : yoe + era * 400, month, day]
}

const EPOCH_1900 = daysFromCivil(1900, 1, 1)

/**
 * The gap between the two date systems, in 1900-system serials.
 *
 * @category constants
 */
export const DAYS_1904 = 1462

/** A serial cut to the 15 significant digits a workbook stores, so 0.6041666666666666 is 14:30 and not 14:29:59. */
const cut = (serial: number): number => {
  const text = serial.toPrecision(16)
  return Str.includes("e")(text) || !Str.includes(".")(text) ? serial : Number(Str.slice(0, -1)(text))
}

/** Split the stored fraction into clock fields, carrying a rounded midnight into the next serial day. */
const serialTime = (serial: number) => {
  const value = cut(serial)
  let days = Math.trunc(value)
  let seconds = Math.floor(86_400 * (value - days))
  let fraction = 86_400 * (value - days) - seconds
  if (Math.abs(fraction) < 1e-6) fraction = 0
  if (fraction > 0.9999) {
    fraction = 0
    seconds += 1
    if (seconds === 86_400) {
      seconds = 0
      days += 1
    }
  }
  const second = seconds % 60
  const minute = Math.floor(seconds / 60) % 60
  const hour = Math.floor(seconds / 3600)
  return { days, hour, minute, second, fraction }
}

/** The calendar fields of a serial in a date system. `serial` is 0 or more.
 *
 * @category converting
 */
export const partsOf = (input: { readonly serial: number; readonly date1904: boolean }): SerialParts => {
  const time = serialTime(input.serial)
  const count = input.date1904 ? time.days + DAYS_1904 : time.days
  if (count === 60) return SerialParts.make({ ...time, year: 1900, month: 2, day: 29, weekday: 3 })
  if (count === 0) return SerialParts.make({ ...time, year: 1900, month: 1, day: 0, weekday: 6 })
  const real = count > 60 ? count - 1 : count
  const [year, month, day] = civilFromDays(EPOCH_1900 + real - 1)
  const weekday = ((((real % 7) + 7) % 7) + (count < 60 ? 6 : 0)) % 7
  return SerialParts.make({ ...time, year, month, day, weekday })
}

type CivilDate = Pick<SerialParts, "year" | "month" | "day">

/** The 1900-system day number for a Gregorian date. Reject dates the arithmetic rolls into another month. */
const gregorianSerialDay = (parts: CivilDate): O.Option<number> => {
  if (parts.day < 1) return O.none()
  const days = daysFromCivil(parts.year, parts.month, parts.day)
  const [year, month, day] = civilFromDays(days)
  if (year !== parts.year || month !== parts.month || day !== parts.day) return O.none()
  const real = days - EPOCH_1900 + 1
  return O.some(real >= 60 ? real + 1 : real)
}

/** Excel retained two non-Gregorian dates in its 1900 system. */
const serialDay = (parts: CivilDate): O.Option<number> => {
  if (parts.year === 1900) {
    if (parts.month === 2 && parts.day === 29) return O.some(60)
    if (parts.month === 1 && parts.day === 0) return O.some(0)
  }
  return gregorianSerialDay(parts)
}

/** The serial of calendar fields in a date system, or None when the sheet's calendar has no such moment.
 *
 * @category converting
 */
export const serialOf = (input: {
  readonly parts: CivilDate & Pick<SerialParts, "hour" | "minute" | "second">
  readonly date1904: boolean
}): O.Option<number> => {
  const { parts, date1904 } = input
  const count = serialDay(parts)
  if (O.isNone(count)) return O.none()
  const days = date1904 ? count.value - DAYS_1904 : count.value
  const time = (parts.hour * 3600 + parts.minute * 60 + parts.second) / 86_400
  return days < 0 ? O.none() : O.some(days + time)
}

/**
 * Round calendar parts to a whole second for display, carrying across midnight when needed.
 *
 * @category converting
 */
export const roundedParts = (input: { readonly parts: SerialParts; readonly date1904: boolean }): SerialParts => {
  const { parts, date1904 } = input
  if (parts.fraction < 0.5) return parts
  let { hour, minute, second } = parts
  second += 1
  if (second >= 60) {
    second = 0
    minute += 1
  }
  if (minute >= 60) {
    minute = 0
    hour += 1
  }
  if (hour < 24) return SerialParts.make(Struct.assign(parts, { hour, minute, second, fraction: 0 }))
  return SerialParts.make(
    Struct.assign(partsOf({ serial: parts.days + 1, date1904 }), { hour: 0, minute, second, fraction: 0 })
  )
}
