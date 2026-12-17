/**
 * Rows that share a SKU (decision 14 of the alchemy-domain brief): a keep is one decision, on the kept row, and
 * `review` leaves the others out by rule. Nothing is written on a rival, so each case here gives the review only the
 * decisions people made and reads what every row then is. Held by tests: no proof reads `review`.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { OutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { RowLocation, RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import type { ReviewedRow } from "@inventory/catalog-domain/Review/Review.rules"
import {
  RowItem,
  RowPart,
  amongRivals,
  leftOutForKept,
  noHistory,
  review,
  rivalsNamed,
  standingOf
} from "@inventory/catalog-domain/Review/Review.rules"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"

import type { Line } from "./support.ts"
import { tableOf } from "./support.ts"

const line: {
  (uom: string): (name: string) => Line
  (name: string, uom: string): Line
} = dual(2, (name: string, uom: string): Line => ({
  sku: "AAA-0001",
  name,
  category: "packaging",
  uom,
  unit_cost: "12.50",
  quantity_on_hand: "10"
}))
// Rows 2 and 3 are copies of each other; row 4 has their SKU with another name; row 5 is its own item.
const lines: ReadonlyArray<Line> = [
  line("Oak Crate", "EA"),
  line("Oak Crate", "EA"),
  line("Pine Crate", "EA"),
  { ...line("Steel Bolt", "EA"), sku: "AAA-0002" }
]
const table = tableOf({ fileName: "rivals.csv", lines })
const reviewed = (decisions: SavedDecisions) =>
  review({ formatters: englishReviewFormatters, ...noHistory, table, choices: [], decisions, storedItems: [] })
const statuses = (decisions: SavedDecisions) => A.map(reviewed(decisions).rows, (row) => row.status)
const rowOf: {
  (id: string): (decisions: SavedDecisions) => ReviewedRow
  (decisions: SavedDecisions, id: string): ReviewedRow
} = dual(2, (decisions: SavedDecisions, id: string): ReviewedRow =>
  O.getOrThrow(A.findFirst(reviewed(decisions).rows, (row) => row.id === id))
)
const kept = RowDecision.fromFlags({ kept: true })
const row2 = RowLocation.make({ rowNumber: 2, label: O.none() })
const copyOfRow2 = RowReason.cases.KeptCopy.make({ kept: row2 })
const clashWithRow2 = RowReason.cases.KeptClash.make({ sku: "AAA-0001", kept: row2 })

describe("a keep and its rivals", () => {
  it("carries the file label separately from the row number in all four reasons", () => {
    const run = ({
      inputTable,
      decisions
    }: {
      readonly inputTable: typeof table
      readonly decisions: SavedDecisions
    }) =>
      review({
        formatters: englishReviewFormatters,
        ...noHistory,
        table: inputTable,
        choices: [],
        decisions,
        storedItems: [],
        itemsOf: ({ row, file }) => [
          RowItem.make({ part: O.some(RowPart.make({ number: 1, label: row.rowNumber === 2 ? "Feb" : "Mar" })), file })
        ]
      })
    const place = RowLocation.make({ rowNumber: 2, label: O.some("Feb") })
    const copies = run({ inputTable: tableOf({ fileName: "copies.csv", lines: A.take(lines, 2) }), decisions: {} })
    expect(A.getUnsafe(copies.rows, 1).reasons).toMatchObject([
      RowReason.cases.CopyOfRows.make({ rivals: { places: [place], remaining: 0 } })
    ])
    const rivals = run({ inputTable: table, decisions: {} })
    expect(A.getUnsafe(rivals.rows, 2).reasons).toMatchObject([
      RowReason.cases.ClashingRows.make({
        sku: "AAA-0001",
        rivals: { places: [place, RowLocation.make({ rowNumber: 3, label: O.some("Mar") })], remaining: 0 }
      })
    ])
    const chosen = run({ inputTable: table, decisions: { "row-2.1": kept } })
    expect(A.getUnsafe(chosen.rows, 1).reasons).toEqual([RowReason.cases.KeptCopy.make({ kept: place })])
    expect(A.getUnsafe(chosen.rows, 2).reasons).toEqual([
      RowReason.cases.KeptClash.make({ sku: "AAA-0001", kept: place })
    ])
  })
  it("with no keep every row that shares the SKU waits, and the counts add up to the file", () => {
    expect(statuses({})).toEqual(["Needs", "Needs", "Needs", "Ready"])
    const { counts } = reviewed({})
    expect(counts.ready + counts.needs + counts.out + counts.already).toBe(4)
  })

  it("a keep is the kept row's decision alone: its undecided rivals are left out, each naming the kept row", () => {
    const decisions = { "row-2": kept }
    expect(statuses(decisions)).toEqual(["Ready", "Out", "Out", "Ready"])
    expect(A.map(reviewed(decisions).rows, (row) => row.leftOutFor)).toEqual([
      O.none(),
      O.some("row-2"),
      O.some("row-2"),
      O.none()
    ])
    expect(rowOf(decisions, "row-3").reason).toEqual(O.some(copyOfRow2))
    expect(rowOf(decisions, "row-3").reasons).toEqual([copyOfRow2])
    expect(rowOf(decisions, "row-4").reason).toEqual(O.some(clashWithRow2))
    expect(leftOutForKept({ sku: "AAA-0001", kept: row2, copy: true })).toEqual(copyOfRow2)
    expect(leftOutForKept({ sku: "aaa-0001", kept: row2, copy: false })).toEqual(clashWithRow2)
    const { counts } = reviewed(decisions)
    expect([counts.ready, counts.needs, counts.out, counts.already]).toEqual([2, 0, 2, 0])
  })

  it("a rival with only an accepted fix is left out all the same, whenever the fix was accepted", () => {
    // The review reads decisions, never their order: an accept made before the keep and one made after are the same.
    const rival = tableOf({ fileName: "fix.csv", lines: [line("Oak Crate", "EA"), line("Oak Crate", "ea")] })
    const current = review({
      formatters: englishReviewFormatters,
      ...noHistory,
      table: rival,
      choices: [],
      decisions: { "row-2": kept, "row-3": RowDecision.fromFlags({ accepted: ["uom"] }) },
      storedItems: []
    })
    expect(A.map(current.rows, (row) => [row.status, row.leftOutFor])).toEqual([
      ["Ready", O.none()],
      ["Out", O.some("row-2")]
    ])
    expect(standingOf(RowDecision.fromFlags({ accepted: ["uom"], reverted: ["name"] }))).toBe("Undecided")
  })

  it("a rival someone kept or typed a value on keeps its decision: it and the kept row both wait", () => {
    const typed = { "row-2": kept, "row-3": RowDecision.fromFlags({ edits: { name: "Oak Crate, large" } }) }
    expect(statuses(typed)).toEqual(["Needs", "Needs", "Out", "Ready"])
    // The kept row names the row it still has to be told from, not the one left out for it.
    expect(
      A.map(rowOf(typed, "row-2").problems, (problem) =>
        rivalsNamed({ rivals: problem.rivals, groups: reviewed(typed).rivalGroups, rowId: "row-2" })
      )
    ).toEqual([["row-3"]])
    const twoKeeps = { "row-2": kept, "row-4": kept }
    expect(statuses(twoKeeps)).toEqual(["Needs", "Out", "Needs", "Ready"])
    expect(A.map(rowOf(twoKeeps, "row-2").problems, (problem) => problem.kind)).toEqual(["Clash"])
    expect(rowOf(twoKeeps, "row-3").leftOutFor).toEqual(O.some("row-2"))
    expect(A.map(reviewed(twoKeeps).rows, (row) => row.item)).toEqual([
      O.none(),
      O.none(),
      O.none(),
      rowOf({}, "row-5").item
    ])
  })

  it("a rival the person left out stays out in their words, and is no clash", () => {
    const decisions = { "row-2": kept, "row-3": RowDecision.fromFlags({ out: true }) }
    expect(statuses(decisions)).toEqual(["Ready", "Out", "Out", "Ready"])
    expect([rowOf(decisions, "row-3").reason, rowOf(decisions, "row-3").leftOutFor]).toEqual([
      O.some(RowReason.cases.LeftOut.make({})),
      O.none()
    ])
  })

  it("a keep replaced or left out lets each rival read from its own decision again", () => {
    expect(statuses({ "row-2": RowDecision.fromFlags({ out: true, kept: true }) })).toEqual([
      "Out",
      "Needs",
      "Needs",
      "Ready"
    ])
    expect(statuses({ "row-2": RowDecision.fromFlags({ out: true, kept: true }), "row-3": kept })).toEqual([
      "Out",
      "Ready",
      "Out",
      "Ready"
    ])
  })

  it("the confirm's plan says who left a rival out: whoever decided the kept row", () => {
    const plan = confirmPlan({
      draft: ImportId.make("00000000-0000-4000-8000-000000000001"),
      review: reviewed({ "row-2": kept }),
      authors: { "row-2": "Ana Ruiz" }
    })
    expect(
      A.map(A.filter(plan.rows, PlannedRow.guards.NotImported), (row) => [
        row.rowNumber,
        row.reason,
        DecidedBy.guards.Person(row.decidedBy) ? row.decidedBy.name : O.none()
      ])
    ).toEqual([
      [3, OutcomeReason.cases.RowReasons.make({ reasons: [copyOfRow2] }), O.some("Ana Ruiz")],
      [4, OutcomeReason.cases.RowReasons.make({ reasons: [clashWithRow2] }), O.some("Ana Ruiz")]
    ])
  })
})

describe("amongRivals", () => {
  const rival = (standing: "LeftOut" | "Kept" | "Decided" | "Undecided") => ({ standing })
  it("leaves an undecided row out for the first kept rival, and no other", () => {
    expect(amongRivals({ own: "Undecided", rivals: [rival("Undecided"), rival("Kept")] }).leftOutFor).toEqual(
      O.some(rival("Kept"))
    )
    for (const own of ["Kept", "Decided", "LeftOut"] as const)
      expect(amongRivals({ own, rivals: [rival("Kept")] }).leftOutFor).toEqual(O.none())
    expect(amongRivals({ own: "Undecided", rivals: [rival("Decided"), rival("LeftOut")] }).leftOutFor).toEqual(O.none())
  })
  it("names as contenders the rivals a row still has to be told from", () => {
    expect(amongRivals({ own: "Kept", rivals: [rival("Undecided"), rival("LeftOut")] }).contenders).toEqual([])
    expect(amongRivals({ own: "Kept", rivals: [rival("Decided"), rival("Kept")] }).contenders.length).toBe(2)
    expect(amongRivals({ own: "Decided", rivals: [rival("Kept"), rival("Undecided")] }).contenders).toEqual([
      rival("Kept")
    ])
    expect(amongRivals({ own: "Undecided", rivals: [rival("Undecided"), rival("LeftOut")] }).contenders).toEqual([
      rival("Undecided")
    ])
  })
})
