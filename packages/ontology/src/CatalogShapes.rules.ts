/**
 * Closed shapes for the enrolled catalog read. The schema supplies presence, bounds and codes.
 * Report 20 supplies paths for nested records, fixed values and inverse links.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Parser } from "n3"

import { skuPattern } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"
import { categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { vocabulary } from "@inventory/kernel/Terms"

import { enrolled } from "./Enrolled.data.ts"
import { w3 } from "./Project.rules.ts"

const record = S.decodeUnknownOption(S.Record(S.String, S.Unknown))
const asRecord = (input: unknown) => O.getOrThrow(record(input))
const fields = (schema: S.Top) =>
  asRecord(S.toJsonSchemaDocument(S.toEncoded(schema), { referencePolicy: () => undefined }).schema["properties"])
const requiredNumber = (value: unknown) => O.getOrThrow(S.decodeUnknownOption(S.Finite)(value))
const choices = (input: unknown, scheme: string) => {
  const values = O.getOrThrow(S.decodeUnknownOption(S.NonEmptyArray(S.String))(input))
  return (
    "sh:in ( " +
    A.join(
      A.map(values, (v) => "inv:" + scheme + "Scheme-" + v),
      " "
    ) +
    " )"
  )
}
const path = (name: string) =>
  Str.startsWith(name, "^") ? "[ sh:inversePath inv:" + Str.slice(name, 1) + " ]" : "inv:" + name
const field = (name: string, rule: string, min = 1, max = 1) =>
  "sh:property [ sh:path " +
  path(name) +
  (min > 0 ? " ; sh:minCount " + min : "") +
  (max > 0 ? " ; sh:maxCount " + max : "") +
  (Str.isNonEmpty(rule) ? " ; " + rule : "") +
  " ]"
const node = (name: string, properties: ReadonlyArray<string>, target = name) =>
  "inv:" +
  name +
  "Shape a sh:NodeShape ; " +
  (Str.isNonEmpty(target) ? "sh:targetClass inv:" + target + " ; " : "") +
  "sh:closed true ; sh:ignoredProperties ( rdf:type ) ;\n  " +
  A.join(properties, " ;\n  ") +
  " .\n"
const datatype = (key: keyof typeof vocabulary.datatypeProperties) =>
  "sh:datatype " + vocabulary.datatypeProperties[key].datatype
const ref = (key: keyof typeof vocabulary.classes) => "sh:class inv:" + key
const iri = "sh:nodeKind sh:IRI"
const amount = ref("MoneyAmount")
const fixed = (key: string) => "sh:hasValue inv:" + key
const group = (keys: ReadonlyArray<string>, present: boolean) =>
  "[ " +
  A.join(
    A.map(keys, (k) => "sh:property [ sh:path inv:" + k + " ; " + (present ? "sh:minCount 1" : "sh:maxCount 0") + " ]"),
    " ; "
  ) +
  " ]"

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
export const catalogShapes = () => {
  const schemas = R.values(enrolled)
  const item = storedTarget(schemas).pipe(O.getOrThrow, fields)
  const vendor = A.findFirst(schemas, (schema) => schema === Vendor).pipe(O.getOrThrow, fields)
  const one = (key: string, rule: string, source = item, property = key) => {
    const schema = asRecord(source[key])
    const alternatives = schema["anyOf"]
    const nullable = A.isArray(alternatives) && A.some(alternatives, (a) => asRecord(a)["type"] === "null")
    return field(property, rule, nullable ? 0 : 1)
  }
  const name = asRecord(item["name"])
  const count = asRecord(item["quantityOnHand"])
  const dimensions = O.getOrThrow(S.decodeUnknownOption(S.Array(S.Unknown))(asRecord(item["dimensions"])["anyOf"]))
  const axes = asRecord(
    A.findFirst(dimensions, (x) => asRecord(x)["type"] === "object").pipe(O.getOrThrow, asRecord)["properties"]
  )
  const sizes = A.filter(R.keys(axes), (key) => key !== "unit")
  const units = choices(asRecord(item["uom"])["enum"], "UnitOfMeasureCode")
  const measurement = choices(asRecord(axes["unit"])["enum"], "UnitOfMeasureCode")
  const quantity = ref("QuantityValue")
  const counts =
    quantity +
    " ; sh:node [ sh:property [ sh:path inv:numericValue ; sh:minInclusive " +
    requiredNumber(count["minimum"]) +
    " ; sh:maxInclusive " +
    requiredNumber(count["maximum"]) +
    ' ; sh:pattern "^[0-9]+$" ] ]'
  const shape = A.join(
    [
      "# Generated from the enrolled catalog schemas and the accepted vocabulary.",
      "@prefix inv: <" + vocabulary.namespace + "> .",
      "@prefix sh: <http://www.w3.org/ns/shacl#> .",
      "@prefix rdf: <" + w3.rdf + "> .",
      "@prefix xsd: <" + w3.xsd + "> .",
      node("InventoryItemSpecification", [
        field("inTenant", iri),
        one(
          "name",
          datatype("name") +
            " ; sh:minLength " +
            requiredNumber(name["minLength"]) +
            " ; sh:maxLength " +
            requiredNumber(name["maxLength"]) +
            ' ; sh:pattern "\\\\S"'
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
        one("description", datatype("description")),
        one("category", choices(R.values(categoryWords), "ItemCategory"), item, "itemCategory"),
        one("uom", units, item, "baseUnit"),
        one("unitCost", ref("CostObservation"), item, "^costOf"),
        one("quantityOnHand", ref("StockPosition"), item, "^forItem"),
        one("reorderPoint", counts),
        one(
          "stocking",
          choices(R.keys(vocabulary.schemes.ItemLifecycleScheme.concepts), "ItemLifecycle"),
          item,
          "lifecycleState"
        ),
        field("discontinuedOn", datatype("discontinuedOn"), 0),
        "sh:or ( [ sh:property [ sh:path inv:lifecycleState ; sh:hasValue inv:ItemLifecycleScheme-discontinued ] ; sh:property [ sh:path inv:discontinuedOn ; sh:minCount 1 ] ] [ sh:property [ sh:path inv:lifecycleState ; sh:in ( inv:ItemLifecycleScheme-active inv:ItemLifecycleScheme-inactive ) ] ; sh:property [ sh:path inv:discontinuedOn ; sh:maxCount 0 ] ] )",
        one(
          "lotTracked",
          choices(R.keys(vocabulary.schemes.TrackingMethodScheme.concepts), "TrackingMethod"),
          item,
          "trackingMethod"
        ),
        field("taggedWith", "sh:class <" + vocabulary.gist.namespace + "Tag>", 0, 0),
        one("firstReceivedOn", datatype("firstReceivedOn")),
        ...A.map(sizes, (key) =>
          field(
            key,
            quantity +
              " ; sh:node [ sh:property [ sh:path inv:unit ; " +
              measurement +
              " ] ; sh:property [ sh:path inv:numericValue ; sh:minExclusive " +
              requiredNumber(asRecord(axes[key])["exclusiveMinimum"]) +
              " ] ]",
            0
          )
        ),
        "sh:xone ( " + group(sizes, false) + " " + group(sizes, true) + " )",
        field("^offeredItem", ref("VendorItem"), 0, requiredNumber(asRecord(item["vendors"])["maxItems"]))
      ]),
      node("VendorItem", [
        field("offeredItem", ref("InventoryItemSpecification")),
        one(
          "vendorName",
          datatype("vendorName") + " ; sh:minLength " + requiredNumber(asRecord(vendor["vendorName"])["minLength"]),
          vendor
        ),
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
        one("isPreferred", datatype("isPreferred"), vendor)
      ]),
      node("ItemIdentifier", [
        field("identifierText", datatype("identifierText")),
        field("identifierKind", choices(["sku", "vendorSku"], "IdentifierKind")),
        field("issuedBy", iri, 0),
        field("identifierKey", datatype("identifierKey"), 0)
      ]),
      node("CostObservation", [
        field("costOf", ref("InventoryItemSpecification")),
        field("costAmount", amount),
        field("costPerUnit", units),
        field("costBasis", fixed("CostBasisScheme-stated"))
      ]),
      node("MoneyAmount", [
        field("minorUnits", datatype("minorUnits") + " ; sh:minInclusive 0 ; sh:maxInclusive 9999999999999999"),
        field("minorUnitScale", datatype("minorUnitScale") + " ; sh:hasValue 4"),
        field("currency", fixed("USD"))
      ]),
      node("StockPosition", [
        field("forItem", ref("InventoryItemSpecification")),
        field("inTenant", iri),
        field("asOf", datatype("asOf")),
        field("reportedIn", iri),
        field("positionBasis", fixed("PositionBasisScheme-reported")),
        field("hasMeasure", ref("InventoryMeasure"))
      ]),
      node("InventoryMeasure", [
        field("measureKind", fixed("InventoryMeasureKindScheme-onHand")),
        field("hasQuantity", counts)
      ]),
      node("QuantityValue", [field("numericValue", datatype("numericValue")), field("unit", iri)])
    ],
    "\n"
  )
  return { text: shape, triples: new Parser().parse(shape) }
}
