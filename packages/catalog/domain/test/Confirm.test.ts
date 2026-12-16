/**
 * The plan of a confirm is the review's verdict and nothing else: whatever a file holds and whatever was decided,
 * the plan has one row per item of the file, in the review's order, and its statuses add up to the review's.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { OutcomeReason, englishOutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { maxReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import { noHistory, review } from "@inventory/catalog-domain/Review/Review.rules"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"

import { fiveLines, tableOf } from "./support.ts"

class Line extends S.Opaque<Line, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: CSV sku strings from the source file.
    sku: S.Literals(["AAA-0001", "AAA-0002", "aaa-0003", "AAA-0004", ""]),
    // literal-case: CSV item names from the source file.
    name: S.Literals(["Oak Crate", "Steel Bolt", ""]),
    // literal-case: CSV category text from the source file.
    category: S.Literals(["packaging", "components", "Misc"]),
    // literal-case: CSV unit spellings from the source file.
    uom: S.Literals(["EA", "bx", "KG"]),
    // literal-case: CSV money text from the source file.
    unit_cost: S.Literals(["12.50", "3", "-2", "about 4"]),
    // literal-case: CSV quantity text from the source file.
    quantity_on_hand: S.Literals(["10", "1.5", ""]),
    out: S.Boolean
  })
) {}
const draft = ImportId.make("00000000-0000-4000-8000-000000000001")
const writes = new TestSchema.Asserts(ConfirmWrite)

describe("confirmPlan", () => {
  it.prop(
    "has one row per item of the file, and its statuses add up to the review's",
    // A write drawn whole, whose plan and ids the test replaces with the plan of the lines and ids for it.
    [S.Array(Line).check(S.isMaxLength(12)), ConfirmWrite, S.Array(ItemId).check(S.isMinLength(12))],
    ([lines, rest, ids]) => {
      const table = tableOf({ fileName: "any.csv", lines })
      const decisions: SavedDecisions = R.fromEntries(
        A.flatMap(lines, (line, index) =>
          line.out ? [[`row-${index + 2}`, RowDecision.fromFlags({ out: true })] as const] : []
        )
      )
      const current = review({
        formatters: englishReviewFormatters,
        ...noHistory,
        table,
        choices: [],
        decisions,
        storedItems: []
      })
      const plan = confirmPlan({ draft, review: current, authors: {} })
      const count = (status: PlannedRow["status"]) => A.filter(plan.rows, PlannedRow.isAnyOf([status])).length
      const reviewed = (status: (typeof current.rows)[number]["status"]) =>
        A.filter(current.rows, (row) => row.status === status).length
      expect(A.map(plan.rows, (row) => row.rowNumber)).toEqual(A.map(current.rows, (row) => row.rowNumber))
      expect(count("Ready") + count("Update")).toBe(reviewed("Ready"))
      expect(count("Already")).toBe(reviewed("Already"))
      expect(count("NotImported")).toBe(reviewed("Needs") + reviewed("Out"))
      // A row the person left out says who; a row nobody settled says nobody.
      const deciders = A.map(A.filter(plan.rows, PlannedRow.guards.NotImported), (row) => row.decidedBy)
      expect(A.filter(deciders, DecidedBy.guards.Person).length).toBe(reviewed("Out"))
      // No author is recorded for any row here, so none is named: the person who confirms never stands in.
      expect(A.every(A.filter(deciders, DecidedBy.guards.Person), (person) => O.isNone(person.name))).toBe(true)
      // A row that is written carries an item; nothing else does.
      expect(A.every(plan.rows, (row) => PlannedRow.isAnyOf(["Ready", "Update"])(row) === "item" in row)).toBe(true)
      // The plan is one a store can be handed with an id for each row it creates, and with one id short it is not.
      const itemIds = A.take(ids, count("Ready"))
      expect(itemIds.length).toBe(count("Ready"))
      expect(ConfirmWrite.is({ ...rest, plan, itemIds })).toBe(true)
      expect(ConfirmWrite.is({ ...rest, plan, itemIds: A.drop(itemIds, 1) })).toBe(count("Ready") === 0)
    },
    { arbitrary: { runs: 60 } }
  )
})

describe("a confirm plan's stored reason", () => {
  // The outcome a plan row's stored reason keeps, by row number: none for a row with no stored reasons.
  const keptOutcomes = (plan: ConfirmPlan) =>
    A.map(plan.rows, (row) => [
      row.rowNumber,
      "reason" in row && OutcomeReason.guards.RowReasons(row.reason) ? row.reason.unsettled : O.none()
    ])

  it("keeps the outcome the review gave each row nobody settled, and none for a row a person left out", () => {
    const current = review({
      formatters: englishReviewFormatters,
      ...noHistory,
      // Row 7 repeats row 2's SKU with another cost: which of the two to keep is the person's decision.
      table: tableOf({ fileName: "five.csv", lines: [...fiveLines, { ...fiveLines[0], unit_cost: "13" }] }),
      choices: [],
      decisions: { "row-3": RowDecision.fromFlags({ out: true }) },
      storedItems: []
    })
    const plan = confirmPlan({ draft, review: current, authors: {} })
    // Row 5 has no name and row 6's category is not a category (Cannot import); row 3 was left out.
    expect(A.map(current.rows, (row) => row.outcome)).toEqual([
      "Decision",
      "Out",
      "Ready",
      "Cannot",
      "Cannot",
      "Decision"
    ])
    expect(keptOutcomes(plan)).toEqual([
      [2, O.some("Decision")],
      [3, O.none()],
      [4, O.none()],
      [5, O.some("Cannot")],
      [6, O.some("Cannot")],
      [7, O.some("Decision")]
    ])
  })
})

// Generated from the plan's own schema, so a plan the schema lets through is one a store can be handed.
describe("a plan a confirm can be handed", () => {
  it.prop(
    "places every row on a row of the file: the contract's row id can be made from its row and part",
    [ConfirmPlan],
    ([plan]) => {
      for (const row of plan.rows) {
        expect(rowId({ rowNumber: row.rowNumber, part: O.some(row.part) })).toBe(
          row.part === 0 ? `row-${row.rowNumber}` : `row-${row.rowNumber}.${row.part}`
        )
      }
    }
  )

  it.prop(
    "says why for every row it leaves out or skips: no reason is blank, or longer than a store writes",
    [ConfirmPlan],
    ([plan]) => {
      const said = A.filter(plan.rows, PlannedRow.isAnyOf(["NotImported", "Already"]))
      // The store's rule written out by hand, not asked of the plan's schema: the schema drew these plans, so asking
      // it again would hold whatever it said. A reason has a character that is not a space, and at most `maxReason`.
      expect(
        A.filter(
          A.map(said, (row) => englishOutcomeReason(row.reason)),
          (text) => O.isNone(Str.match(/\S/)(text)) || text.length > maxReason
        )
      ).toEqual([])
    }
  )

  it("refuses a reason of spaces alone, and one past what a store writes", () => {
    const at = { status: "Already", rowNumber: 2, part: 0, sku: "AAA-0001", name: "Oak Crate" }
    expect(PlannedRow.is({ ...at, reason: "SKU AAA-0001 is already there." })).toBe(true)
    expect(PlannedRow.is({ ...at, reason: "   " })).toBe(false)
    expect(PlannedRow.is({ ...at, reason: Str.repeat(maxReason)("x") })).toBe(true)
    expect(PlannedRow.is({ ...at, reason: Str.repeat(maxReason + 1)("x") })).toBe(false)
  })
})

// Generated from the write's own schema: every write it draws has one id for each row its plan creates, drawn so and
// never filtered for it.
describe("a confirm a store can be handed", () => {
  it("generates only writes it accepts", () => {
    writes.arbitrary().verifyGeneration({ runs: 50 })
  })

  it.effect("is encoded and decoded back to itself", () => writes.verifyRoundTripEffect({ runs: 50 }))
})

// Generated from the schemas of a write, a plan and a list of item ids, each drawn on its own: nothing makes the
// number of ids agree with the number of rows the plan creates, so they agree only by chance (most often with none
// of either), and the test holds whichever way a draw falls. Both stores pair the rows a plan creates with the ids by `A.zip`, which stops at the shorter
// list: a write with an id missing would leave a ready row out without a word.
describe("a confirm as it is written", () => {
  it.prop(
    "is a write only with one id for each row its plan creates",
    [ConfirmWrite, ConfirmPlan, S.Array(ItemId)],
    ([rest, plan, itemIds]) => {
      const creates = A.filter(plan.rows, PlannedRow.guards.Ready)
      const accepted = ConfirmWrite.is({ ...rest, plan, itemIds })
      expect(accepted).toBe(itemIds.length === creates.length)
    }
  )
})
