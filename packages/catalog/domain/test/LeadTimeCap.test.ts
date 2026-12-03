/**
 * A vendor lead time above the stored cap cannot be imported, and its reason names the column, the value and the cap
 * (decisions/2026-12-01-a-lead-time-over-the-cap-cannot-be-imported-and-the-reason-names-the-cap.md). Before, review
 * checked only a whole number of days, 0 or more, so such a row read Ready and the stored item schema refused it after
 * Confirm.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import { maxCount } from "@inventory/catalog-contract/Item/values/Count.value"
import { costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { Read, readVendors, wasRead, withPreferred } from "@inventory/catalog-domain/Review/CellReading.rules"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"

import { stagedTableOf } from "./support.ts"

const vendors = (lead: string): string => `[{"vendor_name":"Acme","unit_cost":1.25,"lead_time_days":${lead}}]`
const line = (input: { readonly sku: string; readonly lead: string }) => ({
  sku: input.sku,
  name: "Bracket",
  category: "components",
  uom: "EA",
  unit_cost: "1.25",
  quantity_on_hand: "2",
  vendors: vendors(input.lead)
})

const reviewed = review({
  formatters: englishReviewFormatters,
  table: stagedTableOf({
    fileName: "vendors.csv",
    headings: ["sku", "name", "category", "uom", "unit_cost", "quantity_on_hand", "vendors"],
    lines: [
      line({ sku: "AAA-0001", lead: "14" }),
      line({ sku: "AAA-0002", lead: String(maxCount) }),
      line({ sku: "AAA-0003", lead: String(maxCount + 1) })
    ]
  }),
  choices: [],
  decisions: {},
  storedItems: [],
  createdIds: [],
  itemsOf: itemsOfRow,
  suggestions: []
})

describe("a vendor lead time over the cap", () => {
  it("reads the cap itself as a lead time", () => {
    expect(A.map(reviewed.rows, (row) => row.outcome)).toEqual(["Ready", "Ready", "Cannot"])
  })

  it("puts the row over the cap in Cannot import, counted before Confirm", () => {
    expect(reviewed.counts).toMatchObject({ rows: 3, ready: 2, cannot: 1, decision: 0 })
  })

  it("names the column, the value and the cap in the reason", () => {
    expect(reviewed.rows[2]?.reasons).toEqual([
      RowReason.cases.VendorLeadTooLong.make({ position: 1, name: "Acme", days: maxCount + 1, maximum: maxCount })
    ])
  })

  it("keeps the sentence for a lead time that is not a whole number of days", () => {
    expect(readVendors(vendors("2.5"))).toMatchObject({
      reason: RowReason.cases.VendorLeadInvalid.make({ position: 1, name: "Acme", days: 2.5 })
    })
  })
})

describe("a vendor cost in a JSON cell", () => {
  it("reads either spelling from the digits and keeps numeric digits through a preferred-vendor fix", () => {
    const numeric = '[{"vendor_name":"Acme","unit_cost":999999999999.0003}]'
    const quoted = '[{"vendor_name":"Acme","unit_cost":"999999999999.0003"}]'
    for (const cell of [numeric, quoted]) {
      const read = readVendors(cell)
      expect(wasRead(read) && costDigits(A.getUnsafe(read.value, 0).unitCost)).toBe("999999999999.0003")
    }
    expect(withPreferred({ text: numeric, keep: 0 })).toEqual(
      O.some('[{"vendor_name":"Acme","unit_cost":999999999999.0003,"is_preferred":true}]')
    )
  })

  it("names the exact rejected numeric spelling", () => {
    expect(readVendors('[{"vendor_name":"Acme","unit_cost":-999999999999.0003}]')).toMatchObject({
      reason: RowReason.cases.VendorCostInvalid.make({ name: "Acme", position: 1, written: "-999999999999.0003" })
    })
  })

  it("reads exponent notation exactly when it fits and retains the rejected token when it cannot fit", () => {
    const fitting = readVendors('[{"vendor_name":"Acme","unit_cost":2.5e-3}]')
    expect(wasRead(fitting) && costDigits(A.getUnsafe(fitting.value, 0).unitCost)).toBe("0.0025")
    for (const written of ["1e900000", "1e-900000"]) {
      expect(readVendors(`[{"vendor_name":"Acme","unit_cost":${written}}]`)).toMatchObject({
        reason: RowReason.cases.VendorCostInvalid.make({ name: "Acme", position: 1, written })
      })
    }
  })

  it("recognizes an escaped cost key and refuses a real array in its place", () => {
    expect(wasRead(readVendors('[{"vendor_name":"Acme","unit_\\u0063ost":999999999999.0003}]'))).toBe(true)
    const unreadable = Read.Bad({ reason: RowReason.cases.UnreadableVendors.make({}) })
    expect(readVendors('[{"vendor_name":"Acme","unit_cost":["999999999999.0003"]}]')).toEqual(unreadable)
    expect(readVendors('[{"vendor_name":"Acme","unit_cost":012}]')).toEqual(unreadable)
  })
})
