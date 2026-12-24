/**
 * Lift a confirmed read into a fresh graph and verify gate 11 with isolated failure controls.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Parser, Store, DataFactory as factory } from "n3"
import { Validator } from "shacl-engine"

import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { Stocking } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { UnitCost, decimalUnits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Invariant } from "@inventory/kernel/Invariant"
import { vocabulary } from "@inventory/kernel/Terms"
import { Instant } from "@inventory/kernel/Text"

import { catalogShapes } from "./CatalogShapes.rules.ts"
import { w3 } from "./Project.rules.ts"
import { $I } from "./internal/identity.ts"

const { namedNode, literal, quad } = factory
const inv = (key: string) => namedNode(vocabulary.namespace + key)
const type = namedNode(w3.rdf + "type")
const encode = encodeURIComponent
const scope = (tenant: string) => vocabulary.base + "/data/" + encode(tenant)
const target: { (id: string): (tenant: string) => Node; (tenant: string, id: string): Node } = dual(
  2,
  (tenant: string, id: string) => namedNode(scope(tenant) + "/InventoryItemSpecification/" + encode(id))
)
const discontinued = S.is(S.toEncoded(Stocking.cases.Discontinued))
const lifecycle = { Active: "active", Inactive: "inactive", Discontinued: "discontinued" } as const
const unit = (code: string) => inv("UnitOfMeasureCodeScheme-" + code)
const decimal = (n: number) => {
  const parts = Str.split(String(n), "e")
  const mantissa = parts[0]
  const power = A.get(parts, 1)
  if (O.isNone(power)) return mantissa
  const digits = Str.replace(mantissa, ".", "")
  const offset = Number(power.value) + 1
  return offset <= 0
    ? "0." + Str.repeat("0", -offset) + digits
    : offset >= digits.length
      ? Str.padEnd(digits, offset, "0")
      : Str.slice(digits, 0, offset) + "." + Str.slice(digits, offset)
}

/**
 * The first confirmed catalog read with its tenant and batch
 *
 * @see {@link ConfirmedRead.Encoded} for fields such as `organizationId` and `importId`
 * @category models
 */
export class ConfirmedRead extends S.Opaque<ConfirmedRead, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: S.NonEmptyString.annotateKey({ description: "The tenant of the store read" }),
    importId: ImportId.annotateKey({ description: "The creating import" }),
    batchId: ConfirmId.annotateKey({ description: "The creating confirmation" }),
    at: Instant.annotateKey({ description: "The instant of the confirmation" }),
    items: StoredItem.Collection.annotateKey({ description: "The first confirmed item read" })
  }).pipe($I.annotate("ConfirmedRead", { description: "The first confirmed catalog read with its tenant and batch" }))
) {
  static readonly fromJson = S.decodeEffect(S.fromJsonString(this))
  static readonly encode = S.encodeEffect(this)
}
export declare namespace ConfirmedRead {
  /**
   * The encoded handoff.
   *
   * @see {@link ConfirmedRead} for the schema that checks fields such as `organizationId` and `importId`
   * @category models
   */
  export interface Encoded {
    readonly organizationId: string
    readonly importId: string
    readonly batchId: string
    readonly at: string
    readonly items: ReadonlyArray<StoredItem.Encoded>
  }
}

type Node = ReturnType<typeof namedNode>
/**
 * Materialize every offer and statement separately, even when two values agree.
 *
 * @category converting
 */
export const catalogGraph = Effect.fn("catalogGraph")(function* (
  read: ConfirmedRead.Encoded
): Effect.fn.Return<Store, S.SchemaError> {
  const graph = new Store()
  const tenant = namedNode(scope(read.organizationId) + "/Tenant/" + encode(read.organizationId))
  const batch = namedNode(
    scope(read.organizationId) + "/confirmation/" + encode(read.importId) + "/" + encode(read.batchId)
  )
  const link: {
    (key: keyof typeof vocabulary.objectProperties, o: Node): (s: Node) => void
    (s: Node, key: keyof typeof vocabulary.objectProperties, o: Node): void
  } = dual(3, (s: Node, key: keyof typeof vocabulary.objectProperties, o: Node) => graph.addQuad(s, inv(key), o))
  const value: {
    (key: keyof typeof vocabulary.datatypeProperties, v: string | boolean | null): (s: Node) => void
    (s: Node, key: keyof typeof vocabulary.datatypeProperties, v: string | boolean | null): void
  } = dual(3, (s: Node, key: keyof typeof vocabulary.datatypeProperties, v: string | boolean | null) => {
    const present = O.fromNullishOr(v)
    if (O.isSome(present))
      graph.addQuad(
        s,
        inv(key),
        literal(String(present.value), namedNode(w3.xsd + Str.slice(vocabulary.datatypeProperties[key].datatype, 4)))
      )
  })
  const child: {
    (key: string, kind: keyof typeof vocabulary.classes): (s: Node) => Node
    (s: Node, key: string, kind: keyof typeof vocabulary.classes): Node
  } = dual(3, (s: Node, key: string, kind: keyof typeof vocabulary.classes) => {
    const node = namedNode(s.value + "/" + key)
    graph.addQuad(node, type, inv(kind))
    return node
  })
  const money: {
    (key: "costAmount" | "unitPrice", digits: UnitCost): (parent: Node) => void
    (parent: Node, key: "costAmount" | "unitPrice", digits: UnitCost): void
  } = dual(3, (parent: Node, key: "costAmount" | "unitPrice", digits: UnitCost) => {
    const node = child(parent, key, "MoneyAmount")
    link(parent, key, node)
    value(node, "minorUnits", decimalUnits(digits).toString())
    value(node, "minorUnitScale", "4")
    link(node, "currency", inv("USD"))
  })
  const quantity: {
    (
      key: "length" | "width" | "height" | "leadTime" | "reorderPoint" | "hasQuantity",
      number: number,
      u: Node
    ): (parent: Node) => void
    (
      parent: Node,
      key: "length" | "width" | "height" | "leadTime" | "reorderPoint" | "hasQuantity",
      number: number,
      u: Node
    ): void
  } = dual(
    4,
    (
      parent: Node,
      key: "length" | "width" | "height" | "leadTime" | "reorderPoint" | "hasQuantity",
      number: number,
      u: Node
    ) => {
      const node = child(parent, key, "QuantityValue")
      link(parent, key, node)
      value(node, "numericValue", decimal(number))
      link(node, "unit", u)
    }
  )
  const identifier: {
    (code: string, kind: "sku" | "vendorSku"): (parent: Node) => void
    (parent: Node, code: string, kind: "sku" | "vendorSku"): void
  } = dual(3, (parent: Node, code: string, kind: "sku" | "vendorSku") => {
    const node = child(parent, kind, "ItemIdentifier")
    link(parent, "identifiedBy", node)
    value(node, "identifierText", code)
    link(node, "identifierKind", inv("IdentifierKindScheme-" + kind))
    if (kind === "sku") {
      value(node, "identifierKey", skuKey({ sku: code }))
      link(node, "issuedBy", tenant)
    }
  })
  const describeStock: {
    (row: StoredItem.Encoded, base: Node): (item: Node) => void
    (item: Node, row: StoredItem.Encoded, base: Node): void
  } = dual(3, (item: Node, row: StoredItem.Encoded, base: Node) => {
    const stocking = row.stocking
    if (discontinued(stocking)) value(item, "discontinuedOn", stocking.on)
    for (const [index, tag] of row.tags.entries()) {
      const word = namedNode(item.value + "/tag/" + index)
      link(item, "taggedWith", word)
      graph.addQuad(word, type, namedNode(vocabulary.gist.namespace + "Tag"))
      value(word, "name", tag)
    }
    const dimensions = O.fromNullishOr(row.dimensions)
    if (O.isSome(dimensions))
      for (const axis of ["length", "width", "height"] as const)
        quantity(item, axis, dimensions.value[axis], unit(dimensions.value.unit))
    const reorderPoint = O.fromNullishOr(row.reorderPoint)
    if (O.isSome(reorderPoint)) quantity(item, "reorderPoint", reorderPoint.value, base)
  })
  const writeOffer = Effect.fn("writeOffer")(function* ({
    item,
    index,
    offer
  }: {
    readonly item: Node
    readonly index: number
    readonly offer: StoredItem.Encoded["vendors"][number]
  }): Effect.fn.Return<void, S.SchemaError> {
    const vendor = child(item, "offer/" + index, "VendorItem")
    link(vendor, "offeredItem", item)
    value(vendor, "vendorName", offer.vendorName)
    const vendorSku = O.fromNullishOr(offer.vendorSku)
    if (O.isSome(vendorSku)) identifier(vendor, vendorSku.value, "vendorSku")
    const price = yield* UnitCost.decodeEffect(offer.unitCost)
    money(vendor, "unitPrice", price)
    const leadTimeDays = O.fromNullishOr(offer.leadTimeDays)
    if (O.isSome(leadTimeDays)) quantity(vendor, "leadTime", leadTimeDays.value, inv("day"))
    value(vendor, "isPreferred", offer.isPreferred)
  })
  for (const row of read.items) {
    const item = target(read.organizationId, row.id)
    graph.addQuad(item, type, inv("InventoryItemSpecification"))
    link(item, "inTenant", tenant)
    identifier(item, row.sku, "sku")
    value(item, "name", row.name)
    value(item, "description", row.description)
    value(item, "firstReceivedOn", row.firstReceivedOn)
    link(item, "itemCategory", inv("ItemCategoryScheme-" + categoryWords[row.category]))
    const base = unit(row.uom)
    link(item, "baseUnit", base)
    link(item, "trackingMethod", inv("TrackingMethodScheme-" + (row.lotTracked ? "lot" : "untracked")))
    link(item, "lifecycleState", inv("ItemLifecycleScheme-" + lifecycle[row.stocking.kind]))
    describeStock(item, row, base)
    for (const [index, offer] of row.vendors.entries()) yield* writeOffer({ item, index, offer })
    const cost = child(item, "cost/" + encode(read.batchId), "CostObservation")
    link(cost, "costOf", item)
    link(cost, "costBasis", inv("CostBasisScheme-stated"))
    link(cost, "costPerUnit", base)
    const amount = yield* UnitCost.decodeEffect(row.unitCost)
    money(cost, "costAmount", amount)
    const position = child(
      item,
      "tenant-wide/reported/" + encode(read.batchId) + "/" + encode(read.at),
      "StockPosition"
    )
    link(position, "forItem", item)
    link(position, "inTenant", tenant)
    link(position, "reportedIn", batch)
    link(position, "positionBasis", inv("PositionBasisScheme-reported"))
    value(position, "asOf", read.at)
    const measure = child(position, "onHand", "InventoryMeasure")
    link(position, "hasMeasure", measure)
    link(measure, "measureKind", inv("InventoryMeasureKindScheme-onHand"))
    quantity(measure, "hasQuantity", row.quantityOnHand, base)
  }
  return graph
})

const refuse = (message: string) => Effect.fail(Invariant.make({ message }))
const storedTargets: {
  (
    read: ConfirmedRead.Encoded,
    expectedCount: number
  ): (graph: Store) => Effect.Effect<{ readonly targets: ReadonlyArray<string>; readonly focus: Node }, Invariant>
  (
    graph: Store,
    read: ConfirmedRead.Encoded,
    expectedCount: number
  ): Effect.Effect<{ readonly targets: ReadonlyArray<string>; readonly focus: Node }, Invariant>
} = dual(
  3,
  Effect.fn("storedTargets")(function* (
    graph: Store,
    read: ConfirmedRead.Encoded,
    expectedCount: number
  ): Effect.fn.Return<{ readonly targets: ReadonlyArray<string>; readonly focus: Node }, Invariant> {
    const targets = graph.getSubjects(type, inv("InventoryItemSpecification"), null)
    const expected = HashSet.fromIterable(A.map(read.items, (item) => target(read.organizationId, item.id).value))
    if (
      read.items.length !== expectedCount ||
      targets.length !== expectedCount ||
      HashSet.size(expected) !== expectedCount ||
      A.some(targets, (node) => !HashSet.has(expected, node.value))
    )
      return yield* refuse("Stored item target mismatch")
    const crate = A.findFirst(read.items, (item) => item.sku === "XRR-0266")
    if (O.isNone(crate)) return yield* refuse("Missing control crate")
    const focus = target(read.organizationId, crate.value.id)
    return { targets: A.map(targets, (node) => node.value), focus }
  })
)

/**
 * Check the committed shapes and return evidence only after both controls and restoration pass.
 *
 * @category programs
 */
export const validateCatalog = Effect.fn("validateCatalog")(function* ({
  read,
  shapes,
  expectedCount
}: {
  readonly read: ConfirmedRead.Encoded
  readonly shapes: string
  readonly expectedCount: number
}): Effect.fn.Return<
  { readonly targets: ReadonlyArray<string>; readonly controls: ReadonlyArray<string>; readonly violations: number },
  Invariant | S.SchemaError
> {
  const projected = yield* catalogShapes.pipe(
    Effect.mapError(() => Invariant.make({ message: "Missing catalog schema or dimension fields" }))
  )
  if (shapes !== projected.text) return yield* refuse("Catalog shapes are stale")
  const rules = new Store(new Parser().parse(shapes))
  if (
    rules.countQuads(
      inv("InventoryItemSpecificationShape"),
      namedNode("http://www.w3.org/ns/shacl#targetClass"),
      inv("InventoryItemSpecification"),
      null
    ) === 0
  )
    return yield* refuse("Missing stored target")
  const validator = new Validator(rules, { factory })
  const graph = yield* catalogGraph(read)
  const { targets, focus } = yield* storedTargets(graph, read, expectedCount)
  const conform = Effect.gen(function* () {
    const report = yield* Effect.promise(() => validator.validate({ dataset: graph }))
    if (!report.conforms || A.isReadonlyArrayNonEmpty(report.results))
      return yield* refuse(
        "Unmodified catalog failed validation: " +
          A.join(
            A.take(
              A.map(report.results, (r) => r.focusNode.term.value + " " + r.path?.[0]?.predicates[0]?.value),
              3
            ),
            ", "
          )
      )
  })
  yield* conform
  const controls = []
  for (const key of ["name", "unknown"]) {
    const copy = new Store(graph.getQuads(null, null, null, null))
    if (key === "name") copy.removeQuads(copy.getQuads(focus, inv(key), null, null))
    else copy.addQuad(quad(focus, inv(key), literal("control")))
    const report = yield* Effect.promise(() => validator.validate({ dataset: copy }))
    if (
      report.conforms ||
      !A.some(
        report.results,
        (r) => r.focusNode.term.value === focus.value && r.path?.[0]?.predicates[0]?.value === inv(key).value
      )
    )
      return yield* refuse("Missing failure at crate/" + key)
    controls.push(key)
    yield* conform
  }
  return {
    targets: A.sort(
      A.map(targets, (iri) =>
        Str.replace(Str.slice(iri, vocabulary.base.length + 6), "/InventoryItemSpecification/", "/")
      ),
      Order.String
    ),
    controls,
    violations: 0
  }
})
