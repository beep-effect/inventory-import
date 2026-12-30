/**
 * What the question of a row whose SKU is already there with other values says: every field that differs, as Items
 * holds it beside the file's value, so the person sees what a replace writes over before choosing. The rule that would
 * hurt if wrong: a question that names only the fields asks the person to replace values they cannot see.
 *
 * @packageDocumentation
 */

import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { expect, it } from "vitest"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { ComparedValue } from "@inventory/catalog-contract/Import/values/ComparedValue.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import {
  StoredDifference,
  differenceLine,
  itemsOfRow,
  review,
  shownDifferences
} from "@inventory/catalog-domain/Review/Review.rules"

import { stagedTableOf } from "./support.ts"

const headings = ["SKU", "Name", "Category", "Unit", "Cost", "Vendors"]

const reviewOf = (input: {
  readonly headings: ReadonlyArray<string>
  readonly lines: ReadonlyArray<R.ReadonlyRecord<string, string>>
  readonly decisions: R.ReadonlyRecord<string, RowDecision>
  readonly storedItems: ReadonlyArray<StoredItem>
}) =>
  review({
    formatters: englishReviewFormatters,
    table: stagedTableOf({ fileName: "stored.csv", headings: input.headings, lines: input.lines }),
    itemsOf: itemsOfRow,
    choices: [],
    createdIds: [],
    takenKeys: [],
    suggestions: [],
    decisions: input.decisions,
    storedItems: A.map(input.storedItems, fieldsOf)
  })

/** An item as Items holds it: the item a file line reads as, stored before this import. */
const storedAs = (line: R.ReadonlyRecord<string, string>): StoredItem =>
  StoredItem.make(
    A.getUnsafe(reviewOf({ decisions: {}, headings, lines: [line], storedItems: [] }).rows, 0).item.pipe(
      O.getOrThrow,
      Struct.assign({
        id: ItemId.make("00000000-0000-4000-8000-000000000001"),
        revision: 1,
        createdAt: DateTime.makeUnsafe("2026-01-01T00:00:00Z"),
        createdBy: "Member ana"
      })
    )
  )

const questionOf = (current: ReturnType<typeof reviewOf>) =>
  O.getOrThrow(A.findFirst(A.getUnsafe(current.rows, 0).problems, (problem) => problem.kind === "Changed")).reason

it("holds both rows when two replacements target the same stored SKU", () => {
  const file = { SKU: "AAA-0001", Name: "Crate", Category: "packaging", Unit: "EA", Cost: "3" }
  const storedItems = [storedAs(file)]
  const first = { ...file, Name: "Oak crate" }
  const second = { ...file, Name: "Pine crate" }
  const replace = RowDecision.fromFlags({ stored: "Replace" })
  const decisions = { "row-2": replace, "row-3": replace }
  const alone = reviewOf({ headings, lines: [first], storedItems, decisions })
  expect(alone.counts).toMatchObject({ ready: 1, updates: 1 })
  const together = reviewOf({ headings, lines: [first, second], storedItems, decisions })
  expect(together.counts).toMatchObject({ ready: 0, decision: 2 })
  expect(A.map(together.rows, (row) => A.map(row.problems, (problem) => problem.kind))).toEqual([["Clash"], ["Clash"]])
})

it("names one field that differs as Items holds it and as the file has it", () => {
  const file = { SKU: "SHH-9574", Name: "Oak Foam Insert XL", Category: "packaging", Unit: "EA", Cost: "12.33" }
  const current = reviewOf({
    decisions: {},
    headings,
    lines: [file],
    storedItems: [storedAs({ ...file, Name: "Oak Foam Insert, edited" })]
  })
  expect(questionOf(current)).toMatchObject(
    RowReason.cases.StoredDiffers.make({
      sku: "SHH-9574",
      differences: [
        {
          field: "name",
          stored: ComparedValue.cases.Text.make({ text: "Oak Foam Insert, edited" }),
          file: ComparedValue.cases.Text.make({ text: "Oak Foam Insert XL" })
        }
      ]
    })
  )
})

it("names every field that differs, however many, each with both values", () => {
  const file = { SKU: "BBB-0001", Name: "Oak Crate", Category: "packaging", Unit: "EA", Cost: "2" }
  const current = reviewOf({
    decisions: {},
    headings,
    lines: [file],
    storedItems: [storedAs({ SKU: "BBB-0001", Name: "Pine Crate", Category: "components", Unit: "BX", Cost: "3" })]
  })
  const differences = A.getUnsafe(current.rows, 0).stored
  expect(differences.length).toBeGreaterThanOrEqual(4)
  const reason = questionOf(current)
  assertTrue(RowReason.guards.StoredDiffers(reason), "expected a stored item comparison")
  expect(A.map(reason.differences, (diff) => diff.field)).toEqual(A.map(differences, (diff) => diff.field))
  expect(A.findFirst(reason.differences, (diff) => diff.field === "unitCost")).toMatchObject(
    O.some({
      stored: ComparedValue.cases.Dollars.make({ amount: BigDecimal.make(3n, 0) }),
      file: ComparedValue.cases.Dollars.make({ amount: BigDecimal.make(2n, 0) })
    })
  )
})

it("keeps each quantity's unit and each tracking flag when comparing a file to the stored item", () => {
  const line = { SKU: "BBB-0001", Name: "Oak Crate", Category: "packaging", Unit: "BX", Cost: "2" }
  const current = reviewOf({
    decisions: {},
    headings: [...headings, "Quantity on hand", "Lot tracked"],
    lines: [{ ...line, Unit: "EA", "Quantity on hand": "12", "Lot tracked": "true" }],
    storedItems: [storedAs(line)]
  })
  const reason = questionOf(current)
  assertTrue(RowReason.guards.StoredDiffers(reason), "expected a stored item comparison")
  expect(reason.differences).toEqual(
    expect.arrayContaining([
      {
        field: "quantityOnHand",
        stored: ComparedValue.cases.Quantity.make({ count: 0, unit: "BX" }),
        file: ComparedValue.cases.Quantity.make({ count: 12, unit: "EA" })
      },
      {
        field: "lotTracked",
        stored: ComparedValue.cases.No.make({}),
        file: ComparedValue.cases.Yes.make({})
      }
    ])
  )
})

it("says an empty value as empty, and a long one by its start and its length", () => {
  expect(differenceLine({ field: "name", stored: "", file: "Oak Crate" })).toBe(
    "Name is empty in Items, “Oak Crate” in this file"
  )
  expect(differenceLine({ field: "name", stored: Str.repeat(5000)("x"), file: "Oak Crate" })).toBe(
    `Name is “${Str.repeat(80)("x")}…” (5,000 characters) in Items, “Oak Crate” in this file`
  )
})

it("compares both vendor costs exactly even if they would become the same float", () => {
  const line = { SKU: "BBB-0001", Name: "Oak Crate", Category: "packaging", Unit: "EA", Cost: "2" }
  const file = { ...line, Vendors: '[{"vendor_name":"Acme","unit_cost":999999999999.0003}]' }
  const storedAsText = { ...line, Vendors: '[{"vendor_name":"Acme","unit_cost":"999999999999.0002"}]' }
  const current = reviewOf({ decisions: {}, headings, lines: [file], storedItems: [storedAs(storedAsText)] })
  expect(questionOf(current)).toEqual(
    RowReason.cases.StoredDiffers.make({
      sku: file.SKU,
      differences: [
        {
          field: "vendors",
          stored: ComparedValue.cases.Text.make({
            text: '[{"vendor_name":"Acme","unit_cost":999999999999.0002,"is_preferred":false}]'
          }),
          file: ComparedValue.cases.Text.make({
            text: '[{"vendor_name":"Acme","unit_cost":999999999999.0003,"is_preferred":false}]'
          })
        }
      ]
    })
  )
})

it("says each side as Items shows it: money in dollars and cents, a count with its own unit, Yes and No", () => {
  const shown = shownDifferences(
    [
      StoredDifference.make({ field: "unitCost", stored: "9.5", file: "8.03" }),
      StoredDifference.make({ field: "uom", stored: "BX", file: "EA" }),
      StoredDifference.make({ field: "quantityOnHand", stored: "3845", file: "295" }),
      StoredDifference.make({ field: "reorderPoint", stored: "", file: "10" }),
      StoredDifference.make({ field: "lotTracked", stored: "true", file: "false" }),
      StoredDifference.make({ field: "firstReceivedOn", stored: "2019-03-18", file: "2019-03-19" })
    ],
    "EA"
  )
  expect(A.map(shown, differenceLine)).toStrictEqual([
    "Unit cost is “$9.50” in Items, “$8.03” in this file",
    "Unit of measure is “BX” in Items, “EA” in this file",
    "Quantity on hand is “3,845 BX” in Items, “295 EA” in this file",
    "Reorder point is empty in Items, “10 EA” in this file",
    "Lot tracked is “Yes” in Items, “No” in this file",
    "First received is “2019-03-18” in Items, “2019-03-19” in this file"
  ])
})
