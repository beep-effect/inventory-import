import { describe, expect, it } from "@effect/vitest"

import { DateReadings, dateReadings } from "@inventory/catalog-domain/Review/CellReading.rules"

describe("the readings of a date written another way than year-month-day", () => {
  it("reads a date with one reading by which comes first", () => {
    expect(dateReadings("13/04/2026")).toEqual(DateReadings.dayFirst({ date: "2026-04-13" }))
    expect(dateReadings("04/13/2026")).toEqual(DateReadings.monthFirst({ date: "2026-04-13" }))
    expect(dateReadings("4 Mar 2026")).toEqual(DateReadings.dayFirst({ date: "2026-03-04" }))
    expect(dateReadings("Jun 19, 2024")).toEqual(DateReadings.dayFirst({ date: "2024-06-19" }))
  })

  it("reads both orders when either day could come first, and one when both say the same", () => {
    expect(dateReadings("03/04/2026")).toEqual(DateReadings.both({ dayFirst: "2026-04-03", monthFirst: "2026-03-04" }))
    expect(dateReadings("04/04/2026")).toEqual(DateReadings.dayFirst({ date: "2026-04-04" }))
  })

  it("reads nothing in text that is not a date", () => {
    expect(dateReadings("soon")).toEqual(DateReadings.none())
    expect(dateReadings("13/13/2026")).toEqual(DateReadings.none())
  })
})
