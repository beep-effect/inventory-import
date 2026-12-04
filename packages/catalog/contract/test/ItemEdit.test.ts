/**
 * The wire contract for an item edit requires a current revision, a description field and an aisle label field, even
 * when they are null.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as SchemaIssue from "effect/SchemaIssue"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { Stocking } from "@inventory/catalog-contract/Item/values/Stocking.value"

const withoutDescription: Omit<ItemEdit.Encoded, "description"> = {
  revision: 1,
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
const { aisleLabel: _aisleLabel, ...withoutAisleLabel } = wire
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
    "reads an aisle label trimmed, and null as none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SchemaIssue.Issue> {
      const none = yield* decoding.decodeUnknownEffect(wire)
      assertNone(none.aisleLabel)

      const labelled = yield* decoding.decodeUnknownEffect({ ...wire, aisleLabel: "  A-12 " })
      assertSome(labelled.aisleLabel, "A-12")

      const longest = Str.repeat(40)("a")
      const atLimitLabel = yield* decoding.decodeUnknownEffect({ ...wire, aisleLabel: longest })
      assertSome(atLimitLabel.aisleLabel, longest)
    })
  )

  for (const [name, input, field] of [
    ["revision 0", { ...wire, revision: 0 }, "revision"],
    ["a 32,768-character description", { ...wire, description: `${atLimit}x` }, "description"],
    ["an omitted description", withoutDescription, "description"],
    ["an aisle label of only spaces", { ...wire, aisleLabel: "   " }, "aisleLabel"],
    ["a 41-character aisle label", { ...wire, aisleLabel: Str.repeat(41)("a") }, "aisleLabel"],
    ["an omitted aisle label", withoutAisleLabel, "aisleLabel"]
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
