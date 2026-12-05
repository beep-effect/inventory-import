/**
 * An item's aisle label on the wire: an edit may leave it out, send null, send an empty text or one of only spaces,
 * and each is no label; a label is trimmed and at most 40 characters. A stored item that has none, written before
 * the label existed, still reads.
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
import { maxAisleLabelLength } from "@inventory/catalog-contract/Item/values/AisleLabel.value"
import { Stocking } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

const edit: ItemEdit.Encoded = {
  revision: 1,
  name: "Steel Coil",
  description: null,
  category: "RawMaterials",
  uom: "KG",
  unitCost: "15.47",
  quantityOnHand: 1952,
  reorderPoint: null,
  stocking: Stocking.cases.Active.make({}),
  lotTracked: false,
  firstReceivedOn: null
}

const stored: StoredItem.Encoded = {
  id: "5b0f8a3e-2c41-4c7e-9a55-0f3c1d2e4b6a",
  sku: "HXB-0616",
  name: "Hex bolt M6",
  description: null,
  category: "Components",
  uom: "BX",
  unitCost: "0.19",
  quantityOnHand: 500,
  reorderPoint: null,
  stocking: Stocking.cases.Active.make({}),
  lotTracked: false,
  tags: [],
  firstReceivedOn: null,
  dimensions: null,
  vendors: [],
  createdAt: "2026-11-19T05:06:15.445Z",
  createdBy: "Dana Whitfield",
  revision: 1
}

const editDecoding = new TestSchema.Asserts(ItemEdit).decoding()
const storedDecoding = new TestSchema.Asserts(StoredItem).decoding()
const editEncoding = new TestSchema.Asserts(ItemEdit).encoding()
const atLimit = Str.repeat(maxAisleLabelLength)("a")

describe("an item edit's aisle label", () => {
  it.effect(
    "reads a left-out, null, empty or only-spaces label as none",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SchemaIssue.Issue> {
      const left = yield* editDecoding.decodeUnknownEffect(edit)
      assertNone(left.aisleLabel)
      for (const aisleLabel of [null, "", "   "]) {
        const blank = yield* editDecoding.decodeUnknownEffect({ ...edit, aisleLabel })
        assertNone(blank.aisleLabel)
      }
    })
  )

  it.effect(
    "trims a label, keeps one at the limit, and sends none as null",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SchemaIssue.Issue> {
      const trimmed = yield* editDecoding.decodeUnknownEffect({ ...edit, aisleLabel: "  A-12  " })
      assertSome(trimmed.aisleLabel, "A-12")
      const full = yield* editDecoding.decodeUnknownEffect({ ...edit, aisleLabel: ` ${atLimit} ` })
      assertSome(full.aisleLabel, atLimit)
      const sent = yield* editEncoding.encodeUnknownEffect(ItemEdit.make({ ...trimmed, aisleLabel: O.none() }))
      expect(sent).toMatchObject({ aisleLabel: null })
    })
  )

  it.effect(
    "refuses a label longer than 40 characters at the aisle label's value",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, ItemEdit> {
      const issue = yield* Effect.flip(editDecoding.decodeUnknownEffect({ ...edit, aisleLabel: `${atLimit}a` }))
      expect(A.map(SchemaIssue.makeFormatterStandardSchemaV1()(issue).issues, (entry) => entry.path)).toEqual([
        ["aisleLabel", "value"]
      ])
    })
  )
})

describe("a stored item's aisle label", () => {
  it.effect(
    "reads an item sent without one, as before the label existed, and one with a label",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SchemaIssue.Issue> {
      const before = yield* storedDecoding.decodeUnknownEffect(stored)
      assertNone(before.aisleLabel)
      const labelled = yield* storedDecoding.decodeUnknownEffect({ ...stored, aisleLabel: "A-12" })
      assertSome(labelled.aisleLabel, "A-12")
      const none = yield* storedDecoding.decodeUnknownEffect({ ...stored, aisleLabel: null })
      assertNone(none.aisleLabel)
    })
  )
})
