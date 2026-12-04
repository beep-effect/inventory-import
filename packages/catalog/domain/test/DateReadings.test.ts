import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"

import { DateReadings, dateReadings } from "@inventory/catalog-domain/Review/CellReading.rules"

describe("the readings of a date written another way than year-month-day", () => {
  it("reads a date with one reading by which comes first", () => {
    expect(dateReadings("13/04/2026")).toEqual(DateReadings.DayFirst({ date: DateTime.makeUnsafe("2026-04-13") }))
    expect(dateReadings(" 13.04.26 ")).toEqual(DateReadings.DayFirst({ date: DateTime.makeUnsafe("2026-04-13") }))
    expect(dateReadings("04/13/2026")).toEqual(DateReadings.MonthFirst({ date: DateTime.makeUnsafe("2026-04-13") }))
    expect(dateReadings("4 Mar 2026")).toEqual(DateReadings.DayFirst({ date: DateTime.makeUnsafe("2026-03-04") }))
    expect(dateReadings("Jun 19, 2024")).toEqual(DateReadings.DayFirst({ date: DateTime.makeUnsafe("2024-06-19") }))
  })

  it("reads both orders when either day could come first, and one when both say the same", () => {
    expect(dateReadings("03/04/2026")).toEqual(
      DateReadings.Both({ dayFirst: DateTime.makeUnsafe("2026-04-03"), monthFirst: DateTime.makeUnsafe("2026-03-04") })
    )
    expect(dateReadings("04/04/2026")).toEqual(DateReadings.DayFirst({ date: DateTime.makeUnsafe("2026-04-04") }))
  })

  it("reads nothing in text that is not a date", () => {
    expect(dateReadings("soon")).toEqual(DateReadings.None())
    expect(dateReadings("13/13/2026")).toEqual(DateReadings.None())
    expect(dateReadings("Feb. 30, 2026")).toEqual(DateReadings.None())
    expect(dateReadings("4 Nonesuch 2026")).toEqual(DateReadings.None())
  })
})
