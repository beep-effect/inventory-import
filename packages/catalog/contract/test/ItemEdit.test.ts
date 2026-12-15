/**
 * The wire contract for an item edit requires a current revision and a description field, even when it is null.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { maxShelfCodeLength } from "@inventory/catalog-contract/Item/values/ShelfCode.value"
import { Stocking } from "@inventory/catalog-contract/Item/values/Stocking.value"

const withoutDescription: Omit<ItemEdit.Encoded, "description"> = {
  revision: 1,
  sku: "STL-0001",
  name: "Steel Coil",
  category: "RawMaterials",
  uom: "KG",
  unitCost: "15.47",
  quantityOnHand: 1952,
  reorderPoint: null,
  stocking: Stocking.cases.Active.make({}),
  lotTracked: false,
  firstReceivedOn: null,
  aisleLabel: null
}

const wire: ItemEdit.Encoded = { ...withoutDescription, description: null }
const atLimit = Str.repeat(32_767)("x")
const decoding = new TestSchema.Asserts(ItemEdit).decoding()

describe("the item edit request", () => {
  it.effect(
    "accepts revision 1 with a null description or one at the length limit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SchemaIssue.Issue> {
      const empty = yield* decoding.decodeUnknownEffect(wire)
      expect(empty.revision).toBe(1)
      assertNone(empty.description)

      const described = yield* decoding.decodeUnknownEffect({ ...wire, description: atLimit })
      assertSome(described.description, atLimit)
    })
  )

  it.effect(
    "reads a null aisle label as none, and a given one trimmed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SchemaIssue.Issue> {
      assertNone((yield* decoding.decodeUnknownEffect(wire)).aisleLabel)
      const labelled = yield* decoding.decodeUnknownEffect({ ...wire, aisleLabel: "  Aisle 12, bay 4 " })
      assertSome(labelled.aisleLabel, "Aisle 12, bay 4")
      const atAisleLimit = Str.repeat(64)("a")
      assertSome((yield* decoding.decodeUnknownEffect({ ...wire, aisleLabel: atAisleLimit })).aisleLabel, atAisleLimit)
    })
  )

  it.effect(
    "distinguishes an omitted shelf code from clearing or setting one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SchemaIssue.Issue> {
      assertNone((yield* decoding.decodeUnknownEffect(wire)).shelfCode)
      expect((yield* decoding.decodeUnknownEffect({ ...wire, shelfCode: null })).shelfCode).toEqual(O.some(O.none()))
      const code = yield* decoding.decodeUnknownEffect({ ...wire, shelfCode: "  B-04-2  " })
      expect(code.shelfCode).toEqual(O.some(O.some("B-04-2")))
    })
  )

  for (const [name, input, field] of [
    ["revision 0", { ...wire, revision: 0 }, "revision"],
    ["a SKU not in the item's form", { ...wire, sku: "steel coil" }, "sku"],
    ["a 32,768-character description", { ...wire, description: `${atLimit}x` }, "description"],
    ["an omitted description", withoutDescription, "description"],
    ["a 65-character aisle label", { ...wire, aisleLabel: Str.repeat(65)("a") }, "aisleLabel"],
    ["an aisle label of only spaces", { ...wire, aisleLabel: "   " }, "aisleLabel"],
    ["a shelf code of only spaces", { ...wire, shelfCode: "   " }, "shelfCode"],
    ["an overlong shelf code", { ...wire, shelfCode: Str.repeat(maxShelfCodeLength + 1)("x") }, "shelfCode"]
  ] as const) {
    it.effect(
      `refuses ${name} at ${field}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ItemEdit> {
        const issue = yield* Effect.flip(decoding.decodeUnknownEffect(input))
        expect(A.map(SchemaIssue.makeFormatterStandardSchemaV1()(issue).issues, (entry) => entry.path)).toEqual([
          [field]
        ])
      })
    )
  }
})
