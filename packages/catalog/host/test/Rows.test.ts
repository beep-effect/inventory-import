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
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"

import { ItemRow, storedItem } from "../src/internal/itemRow.ts"

const stored: ItemRow.Encoded = {
  id: "bd396c6e-2445-4c71-a4da-fbf509369ee5",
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
  // The column came after the capture: the row as every item stored before it reads, with no country of origin.
  countryOfOrigin: null,
  createdAt: "2026-11-19T05:06:15.445Z",
  createdBy: "Dana Whitfield",
  revision: 2
}

const dimensions = Dimensions.makeOption({ length: 69, width: 27.3, height: 45.4, unit: "cm" })
assertTrue(O.isSome(dimensions), "the captured dimensions must satisfy the schema")

/** The captured row as the codec reads it. Add newly required decoded fields here even when encoded rows may omit them. */
const read = ItemRow.make({
  id: ItemId.make("bd396c6e-2445-4c71-a4da-fbf509369ee5"),
  sku: "AAT-7076",
  name: "Brass Washer M6",
  description: O.some("Brass washer m6 for general use."),
  category: "Components",
  uom: "BX",
  unitCost: BigDecimal.fromStringUnsafe("12.5"),
  quantityOnHand: 2455,
  reorderPoint: O.none(),
  isActive: true,
  lotTracked: false,
  tags: ["rohs"],
  firstReceivedOn: O.none(),
  discontinuedOn: O.none(),
  dimensions,
  vendors: [],
  countryOfOrigin: O.none(),
  createdAt: DateTime.makeUnsafe("2026-11-19T05:06:15.445Z"),
  createdBy: "Dana Whitfield",
  revision: 2
} satisfies Omit<ItemRow, "brand">)

const rows = new TestSchema.Asserts(ItemRow)
// Two rows are the same when their values are, field by field, as the codec's own equivalence says: a cost by its
// value, never by the fields a decimal happens to keep inside it.

describe("an item row", () => {
  it.effect(
    "reads into the item it stores, and a discontinued row into a discontinued item",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const row = yield* ItemRow.decodeEffect(stored)
      const item = storedItem(row)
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
      const gone = yield* ItemRow.decodeEffect({ ...stored, isActive: 0, discontinuedOn: "2025-02-26" })
      expect(storedItem(gone).stocking).toEqual({ kind: "Discontinued", on: DateTime.makeUnsafe("2025-02-26") })
      const paused = yield* ItemRow.decodeEffect({ ...stored, isActive: 0 })
      expect(storedItem(paused).stocking).toEqual({ kind: "Inactive" })
    })
  )

  it.effect(
    "reads no country of origin from a row without one, and the text of a row with one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const none = yield* ItemRow.decodeEffect(stored)
      assertNone(storedItem(none).countryOfOrigin)
      const made = yield* ItemRow.decodeEffect({ ...stored, countryOfOrigin: "Germany" })
      assertSome(storedItem(made).countryOfOrigin, "Germany")
    })
  )

  it.effect("reads the captured row into exactly the value it holds", () =>
    Effect.map(ItemRow.decodeEffect(stored), (row) =>
      assertTrue(ItemRow.equivalence(row, read), "the captured row reads as the value written out above")
    )
  )

  it.effect("writes that value back as the same columns", () => rows.encoding().succeedEffect(read, stored))

  it.effect("writes every row it can hold and reads it back as itself", () => rows.verifyRoundTripEffect())

  it.effect.prop(
    "generates only stocking columns the item table accepts",
    [Arbitrary.schema(ItemRow)],
    Effect.fnUntraced(function* ([row]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* ItemRow.encodeEffect(row)
      const allowed = S.Union([
        S.Struct({ discontinuedOn: S.Null, isActive: S.Literals([0, 1]) }),
        S.Struct({ discontinuedOn: S.String, isActive: S.Literal(0) })
      ]).pipe(withStatics((schema) => ({ is: S.is(schema) })))
      expect(allowed.is(encoded)).toBe(true)
    })
  )

  it.effect.each([
    { refused: "a switch of 2", row: { ...stored, isActive: 2 } },
    { refused: "lot tracking of 2", row: { ...stored, lotTracked: 2 } },
    { refused: "tags that are not JSON", row: { ...stored, tags: "rohs" } },
    { refused: "dimensions that are not JSON", row: { ...stored, dimensions: "69 x 27.3 x 45.4 cm" } },
    { refused: "vendors that are not a JSON list", row: { ...stored, vendors: '{"vendorName":"Acme"}' } },
    { refused: "a country of origin of 101 characters", row: { ...stored, countryOfOrigin: Str.repeat(101)("x") } }
  ])("refuses a row with $refused", ({ row }) => ItemRow.decodeUnknownEffect(row).pipe(Effect.flip))
})
