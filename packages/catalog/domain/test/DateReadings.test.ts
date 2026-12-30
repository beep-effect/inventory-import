import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { ProposalReading } from "@inventory/catalog-contract/Import/values/Proposal.value"
import { ProposalEvidence } from "@inventory/catalog-contract/Import/values/ProposalEvidence.value"
import { DateReadings, dateReadings } from "@inventory/catalog-domain/Review/CellReading.rules"
import { isDateField } from "@inventory/catalog-domain/Review/CellRules.rules"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"

import { stagedTableOf } from "./support.ts"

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

const evidence = ProposalEvidence.cases
const readings = ProposalReading.cases

const dateProposals = (lines: ReadonlyArray<{ readonly received: string; readonly discontinued: string }>) => {
  const reviewed = review({
    formatters: englishReviewFormatters,
    table: stagedTableOf({
      fileName: "dates.csv",
      headings: ["sku", "first_received_on", "discontinued_on"],
      lines: A.map(lines, (line, index) => ({
        sku: `AAA-000${index + 1}`,
        first_received_on: line.received,
        discontinued_on: line.discontinued
      }))
    }),
    choices: [],
    decisions: {},
    storedItems: [],
    createdIds: [],
    itemsOf: itemsOfRow,
    takenKeys: [],
    suggestions: []
  })
  return A.map(reviewed.rows, (row) => A.filter(row.proposals, (proposal) => isDateField(proposal.field)))
}

describe("the review's proposals for date cells", () => {
  it("uses each date column's own evidence when its rows agree on an order", () => {
    const [first] = dateProposals([
      { received: "03/04/2026", discontinued: "03/04/2026" },
      { received: "13/04/2026", discontinued: "04/13/2026" },
      { received: "14/04/2026", discontinued: "" }
    ])
    expect(first).toMatchObject([
      {
        field: "firstReceivedOn",
        to: "2026-04-03",
        basis: evidence.DayFirst.make({ dates: 2 }),
        reading: readings.Likely.make({})
      },
      {
        field: "discontinuedOn",
        to: "2026-03-04",
        basis: evidence.MonthFirst.make({ dates: 1 }),
        reading: readings.Likely.make({})
      }
    ])
  })

  it.each([
    { order: "unsettled", others: [] },
    { order: "conflicting", others: ["13/04/2026", "04/13/2026"] }
  ])("offers both labelled choices when the column order is $order", ({ others }) => {
    const [first] = dateProposals(A.map(["03/04/2026", ...others], (received) => ({ received, discontinued: "" })))
    expect(first).toMatchObject([
      {
        field: "firstReceivedOn",
        to: "2026-03-04",
        basis: evidence.AmbiguousDate.make({ cell: "03/04/2026", monthFirst: "2026-03-04", dayFirst: "2026-04-03" }),
        reading: readings.Question.make({
          alternatives: ["2026-04-03"],
          labels: [
            evidence.MonthFirstLabel.make({ date: "2026-03-04" }),
            evidence.DayFirstLabel.make({ date: "2026-04-03" })
          ]
        })
      }
    ])
  })

  it("leaves a two-digit year for the person even in a day-first column, and skips empty, ISO and invalid cells", () => {
    const dates = ["03/04/26", "", "2026-03-04", "31/02/2026", "13/04/2026"]
    const [shortYear, empty, iso, invalid, unambiguous] = dateProposals(
      A.map(dates, (received) => ({ received, discontinued: "" }))
    )
    expect([shortYear, empty, iso, invalid]).toEqual([[], [], [], []])
    expect(unambiguous).toMatchObject([{ to: "2026-04-13", reading: readings.Form.make({}) }])
  })
})
