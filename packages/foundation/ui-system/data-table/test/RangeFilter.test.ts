import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { readerTags } from "@beep/locale/LocaleTag"

import {
  boundText,
  dateOfDay,
  daysLabel,
  facetedRange,
  getRangeFilterBounds,
  getRangeStep,
  getValidRangeFilterBounds
} from "@inventory/data-table/RangeFilter.rules"
import { formatFilterDate } from "@inventory/ui/components/data-table/data-table-utils"

describe("the slider's rules", () => {
  it("steps by 1 up to a span of 100, else by a power of ten", () => {
    expect([getRangeStep(0, 100), getRangeStep(0, 101), getRangeStep(0, 4869), getRangeStep(0, 99_999)]).toEqual([
      1, 1, 10, 100
    ])
  })

  it("spans the column's values, one value to the next whole number, and nothing without values", () => {
    expect([facetedRange(O.some([0, 4869])), facetedRange(O.some([7, 7])), facetedRange(O.none())]).toEqual([
      O.some([0, 4869]),
      O.some([7, 8]),
      O.none()
    ])
  })

  it("commits two boxes held inside the bounds, swapped when the start is after the end", () => {
    expect([
      getRangeFilterBounds(["10", "500"], { bounds: [0, 4869] }),
      getRangeFilterBounds(["-5", "9000"], { bounds: [0, 4869] }),
      getRangeFilterBounds(["600", "10"], {}),
      getRangeFilterBounds(["", "x"], {})
    ]).toEqual([
      [O.some(10), O.some(500)],
      [O.some(0), O.some(4869)],
      [O.some(10), O.some(600)],
      [O.none(), O.none()]
    ])
  })

  it("marks two boxes invalid while one is unreadable, outside the bounds, or the start is after the end", () => {
    expect([
      getValidRangeFilterBounds(["10", "500"], { bounds: [0, 4869] }),
      getValidRangeFilterBounds(["600", "10"], { bounds: [0, 4869] }),
      getValidRangeFilterBounds(["10", "9000"], { bounds: [0, 4869] }),
      getValidRangeFilterBounds(["1e", ""], {}),
      getValidRangeFilterBounds(["", "7"], {})
    ]).toEqual([O.some([O.some(10), O.some(500)]), O.none(), O.none(), O.none(), O.some([O.none(), O.some(7)])])
  })

  it("writes a bound in the reader's language, two decimals at most", () => {
    expect([
      boundText(12_500.5, readerTags.english),
      boundText(12_500.5, readerTags.spanish),
      boundText(4.567, readerTags.english),
      boundText(4.567, readerTags.spanish)
    ]).toEqual(["12,500.5", "12.500,5", "4.57", "4,57"])
  })
})

describe("days on the calendar", () => {
  it("gives the calendar local midnight of a day, and reads the day back", () => {
    const date = O.getOrThrow(dateOfDay("2024-01-03"))
    expect([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), formatFilterDate(date)]).toEqual([
      2024,
      0,
      3,
      0,
      "2024-01-03"
    ])
  })

  it("refuses text that is not a day", () => {
    expect([dateOfDay("2024-02-30"), dateOfDay("03/04/2024"), dateOfDay("0099-01-01")]).toEqual([
      O.none(),
      O.none(),
      O.none()
    ])
  })

  it("reads a picked day in words in the reader's language, a range with ' - ' and both ends, the same day twice as one", () => {
    expect([
      daysLabel("2024-01-03", O.none(), readerTags.english),
      daysLabel("2024-01-03", O.some("2024-02-01"), readerTags.english),
      daysLabel("2024-01-03", O.some("2024-01-03"), readerTags.english),
      daysLabel("2024-01-03", O.some("2024-02-01"), readerTags.spanish)
    ]).toEqual([
      "January 3, 2024",
      "January 3, 2024 - February 1, 2024",
      "January 3, 2024",
      "3 de enero de 2024 - 1 de febrero de 2024"
    ])
  })

  it("reads the day as written in every zone, and text that is not a day as it is", () => {
    // Printed at the day's midnight in UTC, the day cannot slip to the one before west of Greenwich.
    expect([
      daysLabel("2024-01-01", O.none(), readerTags.english),
      daysLabel("2024-02-30", O.none(), readerTags.english)
    ]).toEqual(["January 1, 2024", "2024-02-30"])
  })
})
