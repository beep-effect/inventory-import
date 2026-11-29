/**
 * The item row as SQLite stores it reads into an item, and its two stocking columns into one value. The first row
 * below is the `item` row the local database held after an import and an edit (captured, not written by hand); the
 * second is the same row as a discontinued item is stored. The row's codec reads that row into exactly the value it
 * holds, writes the value back as the same columns, round-trips every row it can generate, and refuses a switch that
 * is not a bit and a list that is not JSON.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { ItemRow, storedItem } from "@inventory/catalog-host/ItemRow"

import { decodedCost } from "./support/cost.ts"

const stored = {
  id: "bd396c6e-2445-4c71-a4da-fbf509369ee5",
  sku: "AAT-7076",
  name: "Brass Washer M6",
  description: "Brass washer m6 for general use.",
  category: "components",
  uom: "BX",
  unitCost: "12.5",
  quantityOnHand: 2455,
  reorderPoint: null,
  isActive: 1,
  lotTracked: 0,
  tags: '["rohs"]',
  firstReceivedOn: null,
  discontinuedOn: null,
  dimensions: '{"length":69,"width":27.3,"height":45.4,"unit":"cm"}',
  vendors: "[]",
  createdAt: "2026-11-19T05:06:15.445Z",
  createdBy: "Dana Whitfield",
  revision: 2
}

/** The captured row as the codec reads it, written out field by field. */
const read = ItemRow.make(
  {
    ...stored,
    description: O.some("Brass washer m6 for general use."),
    unitCost: decodedCost("12.5"),
    reorderPoint: O.none(),
    isActive: true,
    lotTracked: false,
    tags: ["rohs"],
    firstReceivedOn: O.none(),
    discontinuedOn: O.none(),
    dimensions: O.some({ length: 69, width: 27.3, height: 45.4, unit: "cm" }),
    vendors: [],
    createdAt: DateTime.makeUnsafe("2026-11-19T05:06:15.445Z")
  }
)

const rows = new TestSchema.Asserts(ItemRow)

describe("an item row", () => {
  it.effect("reads into the item it stores, and a discontinued row into a discontinued item", () =>
    Effect.gen(function* () {
      const row = yield* S.decodeUnknownEffect(ItemRow)(stored)
      const item = storedItem(row)
      expect([item.sku, item.name, costDigits(item.unitCost), item.tags, item.stocking, item.revision]).toEqual([
        "AAT-7076",
        "Brass Washer M6",
        "12.5",
        ["rohs"],
        { kind: "active" },
        2
      ])
      expect([item.reorderPoint, item.firstReceivedOn, O.isSome(item.dimensions)]).toEqual([O.none(), O.none(), true])
      expect(DateTime.formatIso(item.createdAt)).toBe("2026-11-19T05:06:15.445Z")
      const gone = yield* S.decodeUnknownEffect(ItemRow)({ ...stored, isActive: 0, discontinuedOn: "2025-02-26" })
      expect(storedItem(gone).stocking).toEqual({ kind: "discontinued", on: "2025-02-26" })
      const paused = yield* S.decodeUnknownEffect(ItemRow)({ ...stored, isActive: 0 })
      expect(storedItem(paused).stocking).toEqual({ kind: "inactive" })
    })
  )

  it.effect("reads the captured row into exactly the value it holds", () => rows.decoding().succeedEffect(stored, read))

  it.effect("writes that value back as the same columns", () => rows.encoding().succeedEffect(read, stored))

  it.effect("writes every row it can hold and reads it back as itself", () => rows.verifyRoundTripEffect())

  it.effect.each([
    { refused: "a switch of 2", row: { ...stored, isActive: 2 } },
    { refused: "lot tracking of 2", row: { ...stored, lotTracked: 2 } },
    { refused: "tags that are not JSON", row: { ...stored, tags: "rohs" } },
    { refused: "dimensions that are not JSON", row: { ...stored, dimensions: "69 x 27.3 x 45.4 cm" } },
    { refused: "vendors that are not a JSON list", row: { ...stored, vendors: '{"vendorName":"Acme"}' } }
  ])("refuses a row with $refused", ({ row }) =>
    Effect.gen(function* () {
      expect(yield* Effect.isFailure(S.decodeUnknownEffect(ItemRow)(row))).toBe(true)
    })
  )
})
