/**
 * SHACL controls on a small synthetic record. Only the app slow case supplies the gate 11 read.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import { DataFactory, Parser, Store } from "n3"
import { Validator } from "shacl-engine"

import { UnknownValue } from "@beep/schema/Wire"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { Invariant } from "@inventory/kernel/Invariant"
import { vocabulary } from "@inventory/kernel/Terms"

import shapes from "../generated/inventory.shacl.ttl?raw"
import { ConfirmedRead, catalogGraph, validateCatalog } from "../src/Catalog.rules.ts"
import { catalogShapes, storedTarget } from "../src/CatalogShapes.rules.ts"

const at = "2025-03-01T00:00:00.000Z"
const id = "069eb0bf-19ad-4be5-a043-bb7de25640f0"
const offer = {
  vendorName: "Tidewater Fasteners",
  vendorSku: null,
  unitCost: "3.87",
  leadTimeDays: 43,
  isPreferred: false
}
const crate = {
  id,
  sku: "XRR-0266",
  name: "Fiberglass Crate",
  category: "Packaging",
  uom: "BX",
  description: null,
  unitCost: "4.58",
  quantityOnHand: 3911,
  reorderPoint: null,
  stocking: { kind: "Discontinued", on: "2025-02-26" },
  lotTracked: false,
  tags: ["fragile"],
  firstReceivedOn: "2024-01-03",
  dimensions: { length: 97.4, width: 6.9, height: 4.4, unit: "cm" },
  vendors: [offer],
  aisleLabel: null,
  createdAt: at,
  createdBy: "Example",
  revision: 1
}
const fixture = Effect.fn("fixture")(function* (
  changes: Partial<StoredItem.Encoded>
): Effect.fn.Return<ConfirmedRead.Encoded, S.SchemaError> {
  const json = yield* UnknownValue.FromJson.encodeEffect({
    organizationId: "org_prairie",
    importId: id,
    batchId: id,
    at,
    items: [{ ...crate, ...changes }]
  })
  return yield* ConfirmedRead.fromJson(json).pipe(Effect.flatMap(ConfirmedRead.encode))
})
it.effect(
  "projects exactly the committed Core shapes and rejects missing or duplicate markers",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Cause.NoSuchElementError | S.SchemaError> {
    const projected = yield* catalogShapes
    expect(projected.text).toEqual(shapes)
    assertNone(storedTarget([]))
    assertNone(storedTarget([StoredItem, StoredItem]))
  })
)
it.effect(
  "checks the target set, both focus/path controls and restoration",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Invariant> {
    const read = yield* fixture({})
    const graph = yield* catalogGraph(read)
    const date = DataFactory.namedNode("http://www.w3.org/2001/XMLSchema#date")
    for (const [key, day] of [
      ["discontinuedOn", crate.stocking.on],
      ["firstReceivedOn", crate.firstReceivedOn]
    ] as const) {
      expect(graph.getObjects(null, DataFactory.namedNode(vocabulary.namespace + key), null)).toEqual([
        DataFactory.literal(day, date)
      ])
    }
    const result1 = yield* validateCatalog({ read, shapes, expectedCount: 1 })
    expect(result1).toMatchObject({ controls: ["name", "unknown"], violations: 0 })
    const result2 = yield* Effect.result(validateCatalog({ read, shapes, expectedCount: 155 }))
    assertFailure(result2, Invariant.make({ message: "Stored item target mismatch" }))
  })
)
it.effect(
  "keeps each offer's price, vendor SKU and lead time on its own node",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Cause.NoSuchElementError> {
    const acme = { ...offer, vendorName: "Acme Industrial", vendorSku: "AC-42", unitCost: "3.35", leadTimeDays: null }
    const graph = yield* fixture({ vendors: [acme, offer] }).pipe(Effect.flatMap(catalogGraph))
    const inv = (key: string) => DataFactory.namedNode(vocabulary.namespace + key)
    for (const [supplier, digits, skus, days] of [
      [acme, "33500", ["AC-42"], []],
      [offer, "38700", [], ["43"]]
    ] as const) {
      const subjects = graph.getSubjects(inv("vendorName"), DataFactory.literal(supplier.vendorName), null)
      expect(subjects).toHaveLength(1)
      const vendor = yield* Effect.fromOption(A.head(subjects))
      const prices = graph.getObjects(vendor, inv("unitPrice"), null)
      expect(prices).toHaveLength(1)
      const price = yield* Effect.fromOption(A.head(prices))
      expect(A.map(graph.getObjects(price, inv("minorUnits"), null), (v) => v.value)).toEqual([digits])
      const identifiers = graph.getObjects(vendor, inv("identifiedBy"), null)
      const leads = graph.getObjects(vendor, inv("leadTime"), null)
      expect(
        A.flatMap(identifiers, (id) => A.map(graph.getObjects(id, inv("identifierText"), null), (v) => v.value))
      ).toEqual(skus)
      expect(
        A.flatMap(leads, (lead) => A.map(graph.getObjects(lead, inv("numericValue"), null), (v) => v.value))
      ).toEqual(days)
    }
  })
)
it.effect(
  "admits absent dimensions and historical preferred offers but rejects partial dimensions",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
    const validator = new Validator(new Store(new Parser().parse(shapes)), { factory: DataFactory })
    const preferred = { ...offer, isPreferred: true }
    const absent = yield* fixture({ dimensions: null, vendors: [preferred, preferred] }).pipe(
      Effect.flatMap(catalogGraph)
    )
    expect((yield* Effect.promise(() => validator.validate({ dataset: absent }))).conforms).toBe(true)
    const dataset = yield* fixture({}).pipe(Effect.flatMap(catalogGraph))
    dataset.removeQuads(dataset.getQuads(null, DataFactory.namedNode(vocabulary.namespace + "height"), null, null))
    expect((yield* Effect.promise(() => validator.validate({ dataset }))).conforms).toBe(false)
  })
)
