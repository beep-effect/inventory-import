/**
 * What an item cannot be, as the server decodes each row through `ItemFields` again before writing it: a SKU in lower
 * case, a name of only spaces, a cost below zero or past four decimals, a stock number that is a fraction, below zero
 * or past what stays exact, a measurement of zero, a fourth vendor. Each is refused at the field it names, and the
 * value at the bound is accepted, so the refusal is the bound's and nothing else's.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as SchemaIssue from "effect/SchemaIssue"
import * as TestSchema from "effect/testing/TestSchema"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { Stocking } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"

const vendor = (vendorName: string): Vendor.Encoded => ({
  vendorName,
  vendorSku: null,
  unitCost: "4.1",
  leadTimeDays: null,
  isPreferred: false
})

const dimensions = { length: 78.8, width: 56.9, height: 2.6, unit: "cm" } as const

const item: ItemFields.Encoded = {
  sku: "SHH-9574",
  name: "Oak Foam Insert",
  description: null,
  category: "Packaging",
  uom: "EA",
  unitCost: "12.33",
  quantityOnHand: 3845,
  reorderPoint: 402,
  stocking: Stocking.cases.Active.make({}),
  lotTracked: false,
  tags: [],
  firstReceivedOn: null,
  dimensions,
  vendors: []
}

const decoding = new TestSchema.Asserts(ItemFields).decoding()

describe("an item's fields at their bounds", () => {
  it.effect(
    "accept the values at each bound: four decimals, a zero and the largest stock number, three vendors, a small measurement",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SchemaIssue.Issue> {
      const decoded = yield* decoding.decodeUnknownEffect({
        ...item,
        unitCost: "0.1234",
        quantityOnHand: 0,
        reorderPoint: 999_999_999_999,
        dimensions: { ...dimensions, height: 0.1 },
        vendors: [vendor("Acme Industrial"), vendor("Bolt Bros"), vendor("Coil Co")]
      })
      expect(decoded.quantityOnHand).toBe(0)
      expect(decoded.vendors.length).toBe(3)
    })
  )

  for (const [name, input, path] of [
    ["a SKU in lower case", { ...item, sku: "shh-9574" }, ["sku"]],
    ["a name of only spaces", { ...item, name: "   " }, ["name"]],
    ["a cost with five decimals", { ...item, unitCost: "0.12345" }, ["unitCost"]],
    ["a cost below zero", { ...item, unitCost: "-1" }, ["unitCost"]],
    ["a quantity of 21.5", { ...item, quantityOnHand: 21.5 }, ["quantityOnHand"]],
    ["a quantity below zero", { ...item, quantityOnHand: -1 }, ["quantityOnHand"]],
    ["a reorder point past the largest stock number", { ...item, reorderPoint: 1_000_000_000_000 }, ["reorderPoint"]],
    ["a length of zero", { ...item, dimensions: { ...dimensions, length: 0 } }, ["dimensions", "length"]],
    [
      "a fourth vendor",
      { ...item, vendors: [vendor("Acme Industrial"), vendor("Bolt Bros"), vendor("Coil Co"), vendor("Dial Ltd")] },
      ["vendors"]
    ]
  ] as const) {
    it.effect(
      `refuse ${name}, at ${A.join(path, ".")}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ItemFields> {
        const issue = yield* Effect.flip(decoding.decodeUnknownEffect(input))
        expect(A.map(SchemaIssue.makeFormatterStandardSchemaV1()(issue).issues, (entry) => entry.path)).toEqual([path])
      })
    )
  }
})
