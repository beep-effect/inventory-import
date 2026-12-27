/**
 * An item's row as `itemRow` answers it reads into the item it holds: the values, the flag and the date of its stocking
 * as one value, its tags in lower case, and the version they are on. It refuses a switch that is not a bit and a list
 * that is not JSON.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { ItemPageRow } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { itemIdOf } from "@inventory/catalog-domain/Item/ItemPage.rules"
import { ItemInstance } from "@inventory/catalog-domain/Item/values/ItemInstance.value"

import { StoredItemFromItemRow } from "../src/internal/itemRowReads.ts"

const stored: StoredItemFromItemRow.Encoded = {
  item: "org_prairie/AAT-7076",
  version: "c-1/2/0",
  sku: "AAT-7076",
  name: "Brass Washer M6",
  description: "Brass washer m6 for general use.",
  category: "Components",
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
  aisleLabel: null,
  createdAt: "2026-11-19T05:06:15.445Z",
  createdBy: "Dana Whitfield",
  revision: 2
}

const dimensions = Dimensions.makeOption({ length: 69, width: 27.3, height: 45.4, unit: "cm" })
assertTrue(O.isSome(dimensions), "the dimensions must satisfy the schema")

/** The item the row holds. Add newly required decoded fields here even when encoded rows may omit them. */
const read = ItemPageRow.make({
  id: itemIdOf(ItemInstance.make("org_prairie/AAT-7076")),
  version: "c-1/2/0",
  sku: "AAT-7076",
  name: "Brass Washer M6",
  description: O.some("Brass washer m6 for general use."),
  category: "Components",
  uom: "BX",
  unitCost: BigDecimal.fromStringUnsafe("12.5"),
  quantityOnHand: 2455,
  reorderPoint: O.none(),
  stocking: { kind: "Active" },
  lotTracked: false,
  tags: ["rohs"],
  firstReceivedOn: O.none(),
  dimensions,
  vendors: [],
  aisleLabel: O.none(),
  createdAt: DateTime.makeUnsafe("2026-11-19T05:06:15.445Z"),
  createdBy: "Dana Whitfield",
  revision: 2
})

// Two rows are the same when their values are, field by field, as the schema's own equivalence says: a cost by its
// value, never by the fields a decimal happens to keep inside it.
const sameRow = S.toEquivalence(ItemPageRow)
const decodeRow = S.decodeEffect(StoredItemFromItemRow)
const decodeUnknownRow = S.decodeUnknownEffect(StoredItemFromItemRow)

describe("an item row", () => {
  it.effect(
    "reads into the item it stores, and a discontinued row into a discontinued item",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const item = yield* decodeRow(stored)
      expect([item.sku, item.name, costDigits(item.unitCost), item.tags, item.stocking, item.revision]).toEqual([
        "AAT-7076",
        "Brass Washer M6",
        "12.5",
        ["rohs"],
        { kind: "Active" },
        2
      ])
      assertNone(item.reorderPoint)
      assertNone(item.firstReceivedOn)
      assertSome(item.dimensions, dimensions.value)
      expect(DateTime.formatIso(item.createdAt)).toBe("2026-11-19T05:06:15.445Z")
      const gone = yield* decodeRow({ ...stored, isActive: 0, discontinuedOn: "2025-02-26" })
      expect(gone.stocking).toEqual({ kind: "Discontinued", on: DateTime.makeUnsafe("2025-02-26") })
      const paused = yield* decodeRow({ ...stored, isActive: 0 })
      expect(paused.stocking).toEqual({ kind: "Inactive" })
    })
  )

  it.effect("reads the row into exactly the value it holds", () =>
    Effect.map(decodeRow(stored), (row) =>
      assertTrue(sameRow(row, read), "the row reads as the value written out above")
    )
  )

  it.effect(
    "reads tags stored before they were checked in lower case, each once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const row = yield* decodeRow({ ...stored, tags: '["RoHS","rohs","Zinc"]' })
      expect(row.tags).toEqual(["rohs", "zinc"])
    })
  )

  it.effect.each([
    { refused: "a switch of 2", row: { ...stored, isActive: 2 } },
    { refused: "lot tracking of 2", row: { ...stored, lotTracked: 2 } },
    { refused: "tags that are not JSON", row: { ...stored, tags: "rohs" } },
    { refused: "dimensions that are not JSON", row: { ...stored, dimensions: "69 x 27.3 x 45.4 cm" } },
    { refused: "vendors that are not a JSON list", row: { ...stored, vendors: '{"vendorName":"Acme"}' } }
  ])("refuses a row with $refused", ({ row }) => decodeUnknownRow(row).pipe(Effect.flip))
})
