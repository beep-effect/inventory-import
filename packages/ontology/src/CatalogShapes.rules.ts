/**
 * Closed shapes for the enrolled catalog read. The schema supplies presence, bounds and codes.
 * Report 20 supplies paths for nested records, fixed values and inverse links.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Parser } from "n3"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { skuPattern } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"
import { categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { vocabulary } from "@inventory/kernel/Terms"

import { enrolled } from "./Enrolled.data.ts"
import { w3 } from "./Project.rules.ts"

const properties = (schema: S.Top) =>
  S.toJsonSchemaDocument(S.toEncoded(schema), { referencePolicy: () => undefined }).schema["properties"]
const SchemaObject = S.Record(S.String, S.Unknown).pipe(
  withStatics((schema) => ({
    decodeUnknownEffect: S.decodeUnknownEffect(schema),
    Collection: S.Array(schema).pipe(
      withStatics((collection) => ({
        decodeUnknownOption: S.decodeUnknownOption(collection),
        decodeUnknownEffect: S.decodeUnknownEffect(collection)
      }))
    )
  }))
)
type FieldSchemas = R.ReadonlyRecord<string, R.ReadonlyRecord<string, unknown>>
const itemFields = S.decodeUnknownEffect(S.Record(S.Literals(R.keys(StoredItem.fields)), SchemaObject))
const vendorFields = S.decodeUnknownEffect(S.Record(S.Literals(R.keys(Vendor.fields)), SchemaObject))
const codes = S.decodeUnknownEffect(S.NonEmptyArray(S.String))
const requiredNumber = S.decodeUnknownEffect(S.Finite)
const choices: {
  (scheme: string): (values: ReadonlyArray<string>) => string
  (values: ReadonlyArray<string>, scheme: string): string
} = dual(
  2,
  (values: ReadonlyArray<string>, scheme: string) =>
    "sh:in ( " +
    A.join(
      A.map(values, (v) => "inv:" + scheme + "Scheme-" + v),
      " "
    ) +
    " )"
)
const path = (name: string) =>
  Str.startsWith(name, "^") ? "[ sh:inversePath inv:" + Str.slice(name, 1) + " ]" : "inv:" + name
const field: {
  (rule: string, min: number, max: number): (name: string) => string
  (name: string, rule: string, min: number, max: number): string
} = dual(
  4,
  (name: string, rule: string, min: number, max: number) =>
    "sh:property [ sh:path " +
    path(name) +
    (min > 0 ? " ; sh:minCount " + min : "") +
    (max > 0 ? " ; sh:maxCount " + max : "") +
    (Str.isNonEmpty(rule) ? " ; " + rule : "") +
    " ]"
)
const node: {
  (properties: ReadonlyArray<string>): (name: string) => string
  (name: string, properties: ReadonlyArray<string>): string
} = dual(
  2,
  (name: string, properties: ReadonlyArray<string>) =>
    "inv:" +
    name +
    "Shape a sh:NodeShape ; " +
    "sh:targetClass inv:" +
    name +
    " ; " +
    "sh:closed true ; sh:ignoredProperties ( rdf:type ) ;\n  " +
    A.join(properties, " ;\n  ") +
    " .\n"
)
const datatype = (key: keyof typeof vocabulary.datatypeProperties) =>
  "sh:datatype " + vocabulary.datatypeProperties[key].datatype
const ref = (key: keyof typeof vocabulary.classes) => "sh:class inv:" + key
const iri = "sh:nodeKind sh:IRI"
const amount = ref("MoneyAmount")
const fixed = (key: string) => "sh:hasValue inv:" + key
const group: {
  (present: boolean): (keys: ReadonlyArray<string>) => string
  (keys: ReadonlyArray<string>, present: boolean): string
} = dual(
  2,
  (keys: ReadonlyArray<string>, present: boolean) =>
    "[ " +
    A.join(
      A.map(
        keys,
        (k) => "sh:property [ sh:path inv:" + k + " ; " + (present ? "sh:minCount 1" : "sh:maxCount 0") + " ]"
      ),
      " ; "
    ) +
    " ]"
)

/**
 * Select exactly one annotated stored form. A second marker must never silently replace the first.
 *
 * @category converting
 */
export const storedTarget = (schemas: ReadonlyArray<S.Top>) => {
  const marked = A.filter(schemas, (schema) => S.resolveAnnotations(schema)?.["storedForm"] === true)
  return O.filter(A.head(marked), (schema) => marked.length === 1 && schema === StoredItem)
}

/**
 * Generate and parse the SHACL Core document from the enrolled read contracts.
 *
 * @category converting
 */
export const catalogShapes = Effect.gen(function* () {
  const schemas = R.values(enrolled)
  const stored = yield* Effect.fromOption(storedTarget(schemas))
  const offer = yield* Effect.fromOption(A.findFirst(schemas, (schema) => schema === Vendor))
  const item = yield* stored.pipe(properties, itemFields)
  const vendor = yield* offer.pipe(properties, vendorFields)
  const one: {
    (rule: string, source: FieldSchemas, property: string): (key: string) => string
    (key: string, rule: string, source: FieldSchemas, property: string): string
  } = dual(4, (key: string, rule: string, source: FieldSchemas, property: string) => {
    const nullable = R.get(source, key).pipe(
      O.flatMap((schema) => SchemaObject.Collection.decodeUnknownOption(schema["anyOf"])),
      O.exists((variants) => A.some(variants, (variant) => variant["type"] === "null"))
    )
    return field(property, rule, nullable ? 0 : 1, 1)
  })
  const name = item.name
  const count = item.quantityOnHand
  const dimensions = item.dimensions
  const variants = yield* SchemaObject.Collection.decodeUnknownEffect(dimensions["anyOf"])
  const dimension = yield* Effect.fromOption(A.findFirst(variants, (x) => x["type"] === "object"))
  const axes = yield* SchemaObject.decodeUnknownEffect(dimension["properties"])
  const bounds = yield* Effect.forEach(
    A.filter(R.toEntries(axes), ([key]) => key !== "unit"),
    ([key, value]) =>
      SchemaObject.decodeUnknownEffect(value).pipe(
        Effect.flatMap((axis) => requiredNumber(axis["exclusiveMinimum"])),
        Effect.map((bound) => ({ key, bound }))
      ),
    { concurrency: 1 }
  )
  const sizes = A.map(bounds, ({ key }) => key)
  const uom = item.uom
  const unit = yield* SchemaObject.decodeUnknownEffect(axes["unit"])
  const baseCodes = yield* codes(uom["enum"])
  const axisCodes = yield* codes(unit["enum"])
  const units = choices(baseCodes, "UnitOfMeasureCode")
  const measurement = choices(axisCodes, "UnitOfMeasureCode")
  const minCount = yield* requiredNumber(count["minimum"])
  const maxCount = yield* requiredNumber(count["maximum"])
  const minName = yield* requiredNumber(name["minLength"])
  const maxName = yield* requiredNumber(name["maxLength"])
  const vendors = item.vendors
  const maxOffers = yield* requiredNumber(vendors["maxItems"])
  const vendorName = vendor.vendorName
  const minVendorName = yield* requiredNumber(vendorName["minLength"])
  const quantity = ref("QuantityValue")
  const counts =
    quantity +
    " ; sh:node [ sh:property [ sh:path inv:numericValue ; sh:minInclusive " +
    minCount +
    " ; sh:maxInclusive " +
    maxCount +
    ' ; sh:pattern "^[0-9]+$" ] ]'
  const shape = A.join(
    [
      "# Generated from the enrolled catalog schemas and the accepted vocabulary.",
      "@prefix inv: <" + vocabulary.namespace + "> .",
      "@prefix sh: <http://www.w3.org/ns/shacl#> .",
      "@prefix rdf: <" + w3.rdf + "> .",
      "@prefix xsd: <" + w3.xsd + "> .",
      node("InventoryItemSpecification", [
        field("inTenant", iri, 1, 1),
        one(
          "name",
          datatype("name") + " ; sh:minLength " + minName + " ; sh:maxLength " + maxName + ' ; sh:pattern "\\\\S"',
          item,
          "name"
        ),
        one(
          "sku",
          ref("ItemIdentifier") +
            ' ; sh:node [ sh:property [ sh:path inv:identifierText ; sh:pattern "' +
            skuPattern.source +
            '" ] ; sh:property [ sh:path inv:identifierKind ; sh:hasValue inv:IdentifierKindScheme-sku ] ; sh:property [ sh:path inv:issuedBy ; sh:minCount 1 ] ; sh:property [ sh:path inv:identifierKey ; sh:minCount 1 ] ]',
          item,
          "identifiedBy"
        ),
        one("description", datatype("description"), item, "description"),
        one("category", choices(R.values(categoryWords), "ItemCategory"), item, "itemCategory"),
        one("uom", units, item, "baseUnit"),
        one("unitCost", ref("CostObservation"), item, "^costOf"),
        one("quantityOnHand", ref("StockPosition"), item, "^forItem"),
        one("reorderPoint", counts, item, "reorderPoint"),
        one(
          "stocking",
          choices(R.keys(vocabulary.schemes.ItemLifecycleScheme.concepts), "ItemLifecycle"),
          item,
          "lifecycleState"
        ),
        field("discontinuedOn", datatype("discontinuedOn"), 0, 1),
        "sh:or ( [ sh:property [ sh:path inv:lifecycleState ; sh:hasValue inv:ItemLifecycleScheme-discontinued ] ; sh:property [ sh:path inv:discontinuedOn ; sh:minCount 1 ] ] [ sh:property [ sh:path inv:lifecycleState ; sh:in ( inv:ItemLifecycleScheme-active inv:ItemLifecycleScheme-inactive ) ] ; sh:property [ sh:path inv:discontinuedOn ; sh:maxCount 0 ] ] )",
        one(
          "lotTracked",
          choices(R.keys(vocabulary.schemes.TrackingMethodScheme.concepts), "TrackingMethod"),
          item,
          "trackingMethod"
        ),
        field("taggedWith", "sh:class <" + vocabulary.gist.namespace + "Tag>", 0, 0),
        one("firstReceivedOn", datatype("firstReceivedOn"), item, "firstReceivedOn"),
        ...A.map(bounds, ({ key, bound }) =>
          field(
            key,
            quantity +
              " ; sh:node [ sh:property [ sh:path inv:unit ; " +
              measurement +
              " ] ; sh:property [ sh:path inv:numericValue ; sh:minExclusive " +
              bound +
              " ] ]",
            0,
            1
          )
        ),
        "sh:xone ( " + group(sizes, false) + " " + group(sizes, true) + " )",
        field("^offeredItem", ref("VendorItem"), 0, maxOffers)
      ]),
      node("VendorItem", [
        field("offeredItem", ref("InventoryItemSpecification"), 1, 1),
        one("vendorName", datatype("vendorName") + " ; sh:minLength " + minVendorName, vendor, "vendorName"),
        one(
          "vendorSku",
          ref("ItemIdentifier") +
            " ; sh:node [ sh:property [ sh:path inv:identifierKind ; sh:hasValue inv:IdentifierKindScheme-vendorSku ] ]",
          vendor,
          "identifiedBy"
        ),
        one("unitCost", amount, vendor, "unitPrice"),
        one(
          "leadTimeDays",
          counts + " ; sh:node [ sh:property [ sh:path inv:unit ; sh:hasValue inv:day ] ]",
          vendor,
          "leadTime"
        ),
        one("isPreferred", datatype("isPreferred"), vendor, "isPreferred")
      ]),
      node("ItemIdentifier", [
        field("identifierText", datatype("identifierText"), 1, 1),
        field("identifierKind", choices(["sku", "vendorSku"], "IdentifierKind"), 1, 1),
        field("issuedBy", iri, 0, 1),
        field("identifierKey", datatype("identifierKey"), 0, 1)
      ]),
      node("CostObservation", [
        field("costOf", ref("InventoryItemSpecification"), 1, 1),
        field("costAmount", amount, 1, 1),
        field("costPerUnit", units, 1, 1),
        field("costBasis", fixed("CostBasisScheme-stated"), 1, 1)
      ]),
      node("MoneyAmount", [
        field("minorUnits", datatype("minorUnits") + " ; sh:minInclusive 0 ; sh:maxInclusive 9999999999999999", 1, 1),
        field("minorUnitScale", datatype("minorUnitScale") + " ; sh:hasValue 4", 1, 1),
        field("currency", fixed("USD"), 1, 1)
      ]),
      node("StockPosition", [
        field("forItem", ref("InventoryItemSpecification"), 1, 1),
        field("inTenant", iri, 1, 1),
        field("asOf", datatype("asOf"), 1, 1),
        field("reportedIn", iri, 1, 1),
        field("positionBasis", fixed("PositionBasisScheme-reported"), 1, 1),
        field("hasMeasure", ref("InventoryMeasure"), 1, 1)
      ]),
      node("InventoryMeasure", [
        field("measureKind", fixed("InventoryMeasureKindScheme-onHand"), 1, 1),
        field("hasQuantity", counts, 1, 1)
      ]),
      node("QuantityValue", [field("numericValue", datatype("numericValue"), 1, 1), field("unit", iri, 1, 1)])
    ],
    "\n"
  )
  return { text: shape, triples: new Parser().parse(shape) }
})
