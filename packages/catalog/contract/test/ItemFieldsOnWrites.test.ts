/**
 * Checks that item edits trim names, writes reject multiple preferred vendors, and stored tags read in canonical
 * form. Writes must already supply tags in the accepted form.
 *
 * **Details**
 *
 * decision: 2026-12-01-item-name-preferred-vendor-and-tags-enforced-on-writes
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { ItemEdit } from "@inventory/catalog-contract/Item/Item.read"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { Stocking } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"

const edit: ItemEdit.Encoded = {
  revision: 1,
  sku: "STL-0001",
  name: "Steel Coil",
  description: null,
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

const vendor = (options: { readonly vendorName: string; readonly isPreferred: boolean }): Vendor.Encoded => ({
  vendorName: options.vendorName,
  vendorSku: null,
  unitCost: "4.1",
  leadTimeDays: null,
  isPreferred: options.isPreferred
})

/** An item as it is stored, as an older build may have written it. */
const stored: ItemFields.Encoded = {
  sku: "SHH-9574",
  name: "Bolt",
  description: null,
  category: "Components",
  uom: "EA",
  unitCost: "0.25",
  quantityOnHand: 40,
  reorderPoint: null,
  stocking: Stocking.cases.Active.make({}),
  lotTracked: false,
  tags: ["fragile"],
  firstReceivedOn: null,
  dimensions: null,
  vendors: [vendor({ vendorName: "Acme Industrial", isPreferred: true })]
}

describe("an item edit", () => {
  it.effect(
    "trims the name it is given",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* ItemEdit.decodeEffect({ ...edit, name: "  Bolt " })
      expect(decoded.name).toBe("Bolt")
    })
  )

  it.effect.each([
    { refused: "a name of only spaces", name: "   " },
    { refused: "a name longer than 120 characters once trimmed", name: ` ${Str.repeat(121)("x")} ` }
  ])("refuses $refused", ({ name }) => ItemEdit.decodeEffect({ ...edit, name }).pipe(Effect.flip))
})

describe("an item's tags", () => {
  it.effect(
    "read lower case, each once, the empty ones dropped, from an item stored before they were checked",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const item = yield* ItemFields.decodeEffect({ ...stored, tags: ["Fragile", "Fragile", "", " Metal "] })
      expect(item.tags).toStrictEqual(["fragile", "metal"])
    })
  )

  it.effect.each([
    { refused: "a capital", tags: ["Fragile"] },
    { refused: "a tag twice", tags: ["fragile", "fragile"] },
    { refused: "an empty tag", tags: [""] }
  ])("refuse a write of tags with $refused", ({ tags }) =>
    Effect.flatMap(ItemFields.decodeEffect(stored), (item) =>
      Effect.flip(ItemFields.encodeEffect(ItemFields.make(Struct.assign(item, { tags }), { disableChecks: true })))
    )
  )
})

describe("an item's vendors", () => {
  const twoPreferred = {
    ...stored,
    vendors: [
      vendor({ vendorName: "Acme Industrial", isPreferred: true }),
      vendor({ vendorName: "Bolt Bros", isPreferred: true })
    ]
  }

  it.effect(
    "with two preferred still read, as an item stored before the check",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const item = yield* ItemFields.decodeEffect(twoPreferred)
      expect(item.vendors.length).toBe(2)
    })
  )

  it.effect("with two preferred are refused where an item is written", () =>
    Effect.flatMap(ItemFields.decodeEffect(twoPreferred), (item) =>
      Effect.flip(S.encodeEffect(ItemFields.toWrite)(item))
    )
  )

  it.effect(
    "with one preferred are written as they are",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const item = yield* ItemFields.decodeEffect(stored)
      const written = yield* S.encodeEffect(ItemFields.toWrite)(item)
      expect(written).toStrictEqual(stored)
    })
  )
})
