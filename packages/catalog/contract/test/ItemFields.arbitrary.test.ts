/**
 * An item's values are generated for every test that needs an item, a plan or a stored row, so each schema of an
 * item draws only values it accepts: a generator that throws most draws away runs out before a property sees a cost,
 * a discontinued item or a received date. Each schema here draws 100 values with no discard at all, and what it draws
 * is what an item may hold, read off the value itself.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { IsoDate, isoDate } from "@inventory/catalog-contract/Item/values/IsoDate.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { discontinuedOn } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"

const readIsoDate = S.decodeOption(IsoDate)
const isIsoDate = (text: string): boolean => O.isSome(readIsoDate(text))
const twoDigits = Str.padStart(2, "0")
// Twelve whole digits at most: a cost is below 10^12 dollars.
const trillion = BigDecimal.fromBigInt(1_000_000_000_000n)

/** A hundred values of a schema, drawn with no discard: a discard fails the draw. */
const draw = <T>(schema: S.Codec<T, unknown>) =>
  Arbitrary.sampleEffect(Arbitrary.schema(schema), { count: 100, maxDiscards: 0 })

/**
 * Whether a year-month-day text names a day the clock's calendar has, from year 1000 to 9999: read back through
 * `DateTime`, not through the item's own reading of a day, so the two can be told apart.
 */
const onTheCalendar = (day: string): boolean => {
  const parts = A.map(Str.split("-")(day), Number)
  return O.exists(O.all([A.get(parts, 0), A.get(parts, 1), A.get(parts, 2)]), ([year, month, date]) => {
    const landed = DateTime.toPartsUtc(DateTime.makeUnsafe({ year, month, day: date }))
    const written = `${year}-${twoDigits(`${month}`)}-${twoDigits(`${date}`)}`
    return written === day && year >= 1000 && year <= 9999 && landed.month === month && landed.day === date
  })
}

// A year, a month and a day of the month up to 31: about one in twenty is no day (the 31st of a 30-day month, the 29th
// of February outside a leap year), which is the case the pattern must refuse.
class DayParts extends S.Opaque<DayParts, { readonly brand: unique symbol }>()(
  S.Struct({
    year: S.Int.check(S.isBetween({ minimum: 1000, maximum: 9999 })),
    month: S.Int.check(S.isBetween({ minimum: 1, maximum: 12 })),
    day: S.Int.check(S.isBetween({ minimum: 1, maximum: 31 }))
  })
) {}

// The 29th of February is a day in a year that divides by 4, except a century that does not divide by 400. A year drawn
// from 1000 to 9999 is a century one time in a hundred, so these years are drawn on purpose: a century, a year that
// divides by 400, one that divides by 4, and any year.
class LeapYears extends S.Opaque<LeapYears, { readonly brand: unique symbol }>()(
  S.Struct({
    century: S.Int.check(S.isBetween({ minimum: 10, maximum: 99 })),
    fourCenturies: S.Int.check(S.isBetween({ minimum: 3, maximum: 24 })),
    fourYears: S.Int.check(S.isBetween({ minimum: 250, maximum: 2499 })),
    year: DayParts.fields.year
  })
) {}

/** Whether the pattern accepts a day exactly when the clock's calendar has it and the import's reading does. */
const agrees = (parts: DayParts): void => {
  const text = `${parts.year}-${twoDigits(`${parts.month}`)}-${twoDigits(`${parts.day}`)}`
  // The clock's calendar rolls the 31st of April over into May: the day it lands on is the day only on the calendar.
  const landsOn = DateTime.getPartUtc(DateTime.makeUnsafe(parts), "day")
  expect(isIsoDate(text)).toBe(landsOn === parts.day)
  // The import reads a file's dates with `isoDate`: an edit may store a day exactly when a file may.
  expect(isoDate(parts)).toEqual(landsOn === parts.day ? O.some(DateTime.makeUnsafe(text)) : O.none())
}

const schemas: Readonly<Record<string, S.Codec<unknown, unknown>>> = {
  UnitCost,
  Vendor,
  ItemFields,
  ...ItemFields.fields
}

describe("an item's values", () => {
  for (const [name, schema] of R.toEntries(schemas)) {
    it.effect(
      `${name} draws 100 values without a discard`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Arbitrary.SampleError> {
        const drawn = yield* draw(schema)
        expect(drawn.length).toBe(100)
        expect(A.every(drawn, S.is(schema))).toBe(true)
      })
    )
  }

  it.prop(
    "the calendar's pattern accepts a day exactly when the clock's calendar has it, as the import's reading does",
    [Arbitrary.schema(DayParts)],
    ([parts]) => agrees(parts),
    { arbitrary: { runs: 2000 } }
  )

  it.prop(
    "the calendar's pattern has the 29th of February in a century only when it divides by 400, and in every fourth year",
    [Arbitrary.schema(LeapYears)],
    ([drawn]) => {
      const years = [100 * drawn.century, 400 * drawn.fourCenturies, 4 * drawn.fourYears, drawn.year]
      for (const year of years) agrees(DayParts.make({ year, month: 2, day: 29 }))
      // A century is a leap year exactly when it divides by 400: 2000 is, 1900 is not.
      expect(isIsoDate(`${100 * drawn.century}-02-29`)).toBe(drawn.century % 4 === 0)
      expect(isIsoDate(`${400 * drawn.fourCenturies}-02-29`)).toBe(true)
    },
    { arbitrary: { runs: 300 } }
  )

  it("pads valid calendar dates and refuses out-of-range parts", () => {
    expect(isoDate({ year: 2024, month: 3, day: 4 })).toEqual(O.some(DateTime.makeUnsafe("2024-03-04")))
    expect(isoDate({ year: 2000, month: 2, day: 29 })).toEqual(O.some(DateTime.makeUnsafe("2000-02-29")))
    for (const invalid of [
      { year: 1900, month: 2, day: 29 },
      { year: 999, month: 1, day: 1 },
      { year: 2024, month: 13, day: 1 },
      { year: 2024, month: 1, day: 32 },
      { year: 2024.5, month: 3, day: 4 },
      { year: 2024, month: 3.5, day: 4 },
      { year: 2024, month: 3, day: 1.5 },
      { year: Infinity, month: 3, day: 4 },
      { year: 2024, month: NaN, day: 4 },
      { year: 2024, month: 3, day: -Infinity }
    ]) {
      assertNone(isoDate(invalid))
    }
  })

  it.effect(
    "a drawn day is a day from year 1000, drawn from the calendar with none thrown away",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Arbitrary.SampleError> {
      // Nearly half the calendar's own draws fall before year 1000; each moves 2000 years on, still a day.
      const days = yield* Arbitrary.sampleEffect(Arbitrary.schema(IsoDate), { count: 1000, maxDiscards: 0 })
      expect(
        A.every(
          days,
          (day) =>
            DateTime.Equivalence(day, DateTime.startOf(day, "day")) &&
            day.pipe(DateTime.formatIsoDateUtc, onTheCalendar)
        )
      ).toBe(true)
      expect(isIsoDate("1000-01-01")).toBe(true)
      expect(isIsoDate("0999-12-31")).toBe(false)
      expect(isIsoDate("0400-02-29")).toBe(false)
    })
  )

  it.effect(
    "a drawn cost is never negative, with at most four decimals and twelve whole digits",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Arbitrary.SampleError> {
      const costs = yield* draw(UnitCost)
      for (const cost of costs) {
        // Read off the decimal itself, not through the cost's own pattern.
        expect(BigDecimal.isNegative(cost)).toBe(false)
        expect(BigDecimal.normalize(cost).scale).toBeLessThanOrEqual(4)
        expect(BigDecimal.isLessThan(cost, trillion)).toBe(true)
      }
    })
  )

  it.effect(
    "reads and writes only a valid UTC calendar day",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const leapDay = yield* S.decodeEffect(IsoDate)("2024-02-29")
      expect(DateTime.toPartsUtc(leapDay)).toMatchObject({ year: 2024, month: 2, day: 29, hour: 0, minute: 0 })
      const written = yield* S.encodeEffect(IsoDate)(leapDay)
      expect(written).toBe("2024-02-29")
      assertNone(readIsoDate("2023-02-29"))
      assertNone(readIsoDate("2024-02-29T00:00:00.000Z"))
      const afterMidnight = leapDay.pipe(DateTime.add({ hours: 1 }), S.encodeOption(IsoDate))
      assertNone(afterMidnight)
    })
  )

  it.effect(
    "a drawn item's dates are days on the calendar",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Arbitrary.SampleError> {
      const items = yield* draw(ItemFields)
      for (const item of items) {
        const days = [...O.toArray(item.firstReceivedOn), ...O.toArray(discontinuedOn(item.stocking))]
        expect(
          A.every(
            days,
            (day) =>
              DateTime.Equivalence(day, DateTime.startOf(day, "day")) &&
              day.pipe(DateTime.formatIsoDateUtc, onTheCalendar)
          )
        ).toBe(true)
      }
    })
  )
})
