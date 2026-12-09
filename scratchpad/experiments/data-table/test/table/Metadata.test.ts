import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { CalendarDay } from "@beep/schema/LocalDate"

import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { IsoDate } from "@inventory/catalog-contract/Item/values/IsoDate.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"

import { ValueTypeApiName } from "../../core/Identifier/Identifier.model.ts"
import type { PropertyType } from "../../core/Property/Property.model.ts"
import { PropertyDefinition } from "../../core/Property/Property.model.ts"
import { Day } from "../../core/Value/Value.model.ts"
import { $I } from "../../internal/identity.ts"
import { catalogValueTypes } from "../../kit/CatalogValueTypes.data.ts"
import { ScratchItems } from "../../source/ScratchItems.query.ts"
import type { DeriveOptions } from "../../table/Metadata.ts"
import { Metadata } from "../../table/Metadata.ts"
import type { UntypedField } from "../../table/UntypedField.schema.ts"
import { UntypedReason } from "../../table/UntypedField.schema.ts"
import { ValueType, ValueTypeProblem, ValueTypes } from "../../table/ValueType.ts"

// -----------------------------------------------------------------------------
// What a test reads of a derived property
// -----------------------------------------------------------------------------

interface PropertySummary {
  readonly type: string
  readonly element?: PropertySummary
  readonly fields?: ReadonlyArray<{ readonly name: string; readonly presence: string; readonly shape: PropertySummary }>
}

const shapeOf = (type: PropertyType): PropertySummary =>
  type.type === "Array"
    ? { type: "Array", element: shapeOf(type.elementType) }
    : type.type === "Struct"
      ? {
          type: "Struct",
          fields: A.map(type.fields, (field) => ({
            name: field.apiName,
            presence: field.presence,
            shape: shapeOf(field.dataType)
          }))
        }
      : { type: type.type }

const definitionOf: {
  (name: string): <Row>(metadata: Metadata<Row>) => PropertyDefinition
  <Row>(metadata: Metadata<Row>, name: string): PropertyDefinition
} = dual(2, <Row>(metadata: Metadata<Row>, name: string): PropertyDefinition =>
  A.findFirst(metadata.ordered, (reader) => reader.name === name).pipe(
    O.flatMap((reader) => O.some(reader.definition)),
    O.getOrThrow
  )
)

// A refusal fails the test with the refused fields themselves.
const succeeded = <A>(result: Result.Result<A, A.NonEmptyReadonlyArray<UntypedField>>): A => Result.getOrThrow(result)

const refusals = <A>(
  result: Result.Result<A, A.NonEmptyReadonlyArray<UntypedField>>
): ReadonlyArray<{ readonly path: ReadonlyArray<string>; readonly reason: unknown }> =>
  result.pipe(Result.flip, Result.getOrThrow)

// A row of one String key and the field under test.
const deriveField: {
  (
    valueTypes: ValueTypes
  ): (
    field: S.Top
  ) => Result.Result<Metadata<{ readonly key: string; readonly field: unknown }>, A.NonEmptyReadonlyArray<UntypedField>>
  (
    field: S.Top,
    valueTypes: ValueTypes
  ): Result.Result<Metadata<{ readonly key: string; readonly field: unknown }>, A.NonEmptyReadonlyArray<UntypedField>>
} = dual(2, (field: S.Top, valueTypes: ValueTypes) =>
  Metadata.fromSchema(S.Struct({ key: S.String, field }), valueTypes, { primaryKey: "key", titleProperty: "key" })
)

const fieldOf: {
  (valueTypes: ValueTypes): (field: S.Top) => PropertyDefinition
  (field: S.Top, valueTypes: ValueTypes): PropertyDefinition
} = dual(2, (field: S.Top, valueTypes: ValueTypes): PropertyDefinition =>
  field.pipe(deriveField(valueTypes), succeeded, definitionOf("field"))
)

// A local value type, matched by its identifier: a branded SKU on String.
const Sku = S.String.check(S.isPattern(/^[A-Z]{3}-\d{4}$/)).pipe(S.brand("Sku"), S.annotate({ identifier: "Sku" }))
const skuType = ValueType.of(Sku, { dataType: "String" })
const skuTypes = ValueTypes.make([skuType])

// -----------------------------------------------------------------------------
// (a) The mapping table, row by row
// -----------------------------------------------------------------------------

describe("the adapter's mapping", () => {
  it.each([
    { name: "String", field: S.String, type: "String" },
    { name: "TemplateLiteral", field: S.TemplateLiteral(["SKU-", S.String]), type: "String" },
    { name: "Number with isInt", field: S.Int, type: "Integer" },
    { name: "Number (Finite)", field: S.Finite, type: "Double" },
    { name: "BigInt", field: S.BigInt, type: "Long" },
    { name: "Boolean", field: S.Boolean, type: "Boolean" },
    { name: "DateTimeUtc", field: S.DateTimeUtc, type: "Timestamp" },
    { name: "DateTimeUtcFromString", field: S.DateTimeUtcFromString, type: "Timestamp" },
    { name: "BigDecimal", field: S.BigDecimal, type: "Decimal" },
    { name: "CalendarDay", field: CalendarDay, type: "Date" },
    { name: "Day", field: Day, type: "Date" }
  ])("gives $name the data type $type, Required", ({ field, type }) => {
    const definition = fieldOf(field, ValueTypes.empty)
    expect([definition.dataType.type, definition.presence, O.isNone(definition.options)]).toEqual([
      type,
      "Required",
      true
    ])
  })

  it("gives string literals their options, in order", () => {
    const [centimetres] = Dimensions.fields.unit.literals
    expect(fieldOf(S.Literal(centimetres), ValueTypes.empty).options).toEqual(O.some(["cm"]))
    expect(fieldOf(S.Literals([...Dimensions.fields.unit.literals, "Millimeter"]), ValueTypes.empty).options).toEqual(
      O.some(["cm", "in", "Millimeter"])
    )
    expect(fieldOf(S.Enum({ Each: "EA", Box: "BX" }), ValueTypes.empty).options).toEqual(O.some(["EA", "BX"]))
    expect(fieldOf(Dimensions.fields.unit, ValueTypes.empty).dataType.type).toBe("String")
  })

  it("reads null and None as Nullable, and a ?: key as Optional", () => {
    const fromOption = fieldOf(S.String.pipe(S.OptionFromNullOr), ValueTypes.empty)
    const fromNull = fieldOf(S.String.pipe(S.NullOr), ValueTypes.empty)
    expect([fromOption.dataType.type, fromOption.presence]).toEqual(["String", "Nullable"])
    expect([fromNull.dataType.type, fromNull.presence]).toEqual(["String", "Nullable"])
    const optional = fieldOf(S.Int.pipe(S.optionalKey), ValueTypes.empty)
    expect([optional.dataType.type, optional.presence]).toEqual(["Integer", "Optional"])
  })

  it("reads an array and a non-empty array as an Array of the element", () => {
    expect(shapeOf(fieldOf(S.String.pipe(S.Array), ValueTypes.empty).dataType)).toEqual({
      type: "Array",
      element: { type: "String" }
    })
    expect(shapeOf(fieldOf(S.String.pipe(S.NonEmptyArray), ValueTypes.empty).dataType)).toEqual({
      type: "Array",
      element: { type: "String" }
    })
  })

  it("reads a nested struct with each field's presence", () => {
    class DimensionsRow extends S.Opaque<DimensionsRow, { readonly brand: unique symbol }>()(
      S.Struct({ length: S.Finite, unit: Dimensions.fields.unit, note: S.optionalKey(S.String) }).pipe(
        $I.annotate("DimensionsRow", { description: "A fixture for nested property inference" })
      )
    ) {}
    expect(shapeOf(fieldOf(DimensionsRow, ValueTypes.empty).dataType)).toEqual({
      type: "Struct",
      fields: [
        { name: "length", presence: "Required", shape: { type: "Double" } },
        { name: "unit", presence: "Required", shape: { type: "String" } },
        { name: "note", presence: "Optional", shape: { type: "String" } }
      ]
    })
  })

  it("matches a value type by its identifier", () => {
    const definition = fieldOf(Sku, skuTypes)
    expect([definition.dataType.type, definition.valueTypeApiName]).toEqual(["String", skuType.identity])
    assertNone(fieldOf(Sku, ValueTypes.empty).valueTypeApiName)
  })
})

describe("the adapter's refusals", () => {
  it.each([
    { name: "number literals", field: S.Literals([1, 2]), reason: UntypedReason.cases.NonStringLiterals.make({}) },
    {
      name: "a union of kinds",
      field: S.Union([S.String, S.Finite]),
      reason: UntypedReason.cases.MixedUnion.make({ members: 2 })
    },
    {
      name: "a tuple with a rest",
      field: S.TupleWithRest(S.Tuple([S.String]), [S.Finite]),
      reason: UntypedReason.cases.Tuple.make({})
    },
    { name: "a record", field: S.Record(S.String, S.Finite), reason: UntypedReason.cases.IndexSignature.make({}) },
    {
      name: "an unknown declaration",
      field: S.declare((input: unknown): input is string => typeof input === "string", { identifier: "Mystery" }),
      reason: UntypedReason.cases.UnknownDeclaration.make({ identifier: O.some("Mystery") })
    },
    {
      name: "a suspend",
      field: S.suspend((): S.Codec<string> => S.String),
      reason: UntypedReason.cases.Recursive.make({})
    },
    { name: "Unknown", field: S.Unknown, reason: UntypedReason.cases.NoTableType.make({ astTag: "Unknown" }) },
    { name: "Any", field: S.Any, reason: UntypedReason.cases.NoTableType.make({ astTag: "Any" }) },
    { name: "Null", field: S.Null, reason: UntypedReason.cases.NoTableType.make({ astTag: "Null" }) },
    { name: "Never", field: S.Never, reason: UntypedReason.cases.NoTableType.make({ astTag: "Never" }) },
    { name: "Symbol", field: S.Symbol, reason: UntypedReason.cases.NoTableType.make({ astTag: "Symbol" }) },
    {
      name: "ObjectKeyword",
      field: S.ObjectKeyword,
      reason: UntypedReason.cases.NoTableType.make({ astTag: "ObjectKeyword" })
    }
  ])("refuses $name at its path", ({ field, reason }) => {
    expect(refusals(deriveField(field, ValueTypes.empty))).toEqual([{ path: ["field"], reason }])
  })

  it("refuses an Int that carries a String value type's identifier", () => {
    const pretender = S.Int.annotate({ identifier: "Sku" })
    expect(refusals(deriveField(pretender, skuTypes))).toEqual([
      {
        path: ["field"],
        reason: UntypedReason.cases.ValueTypeDisagrees.make({
          identity: ValueTypeApiName.make("Sku"),
          declared: "String",
          found: "Integer"
        })
      }
    ])
  })

  it("refuses a primary key on a Decimal field", () => {
    class PriceRow extends S.Opaque<PriceRow, { readonly brand: unique symbol }>()(
      S.Struct({ price: S.BigDecimal, name: S.String }).pipe(
        $I.annotate("PriceRow", { description: "A fixture for metadata inference" })
      )
    ) {}
    const result = Metadata.fromSchema(PriceRow, ValueTypes.empty, { primaryKey: "price", titleProperty: "name" })
    expect(refusals(result)).toEqual([
      { path: ["price"], reason: UntypedReason.cases.NotAPrimaryKey.make({ found: "Decimal" }) }
    ])
  })

  it("reports every refused field of a struct, each by its path", () => {
    class UnsupportedFieldsRow extends S.Opaque<UnsupportedFieldsRow, { readonly brand: unique symbol }>()(
      S.Struct({ a: S.Unknown, b: S.Struct({ c: S.Any }), d: S.String }).pipe(
        $I.annotate("UnsupportedFieldsRow", { description: "A fixture for nested property inference" })
      )
    ) {}
    expect(refusals(deriveField(UnsupportedFieldsRow, ValueTypes.empty))).toEqual([
      { path: ["field", "a"], reason: UntypedReason.cases.NoTableType.make({ astTag: "Unknown" }) },
      { path: ["field", "b", "c"], reason: UntypedReason.cases.NoTableType.make({ astTag: "Any" }) }
    ])
  })

  it.each([
    { name: "an Option of an Option", field: S.Int.pipe(S.Option, S.Option) },
    { name: "a null or an Option", field: S.Int.pipe(S.Option, S.NullOr) },
    { name: "an Option of a null", field: S.Int.pipe(S.NullOr, S.Option) }
  ])("refuses $name: two absences one cell cannot tell apart", ({ field }) => {
    expect(refusals(deriveField(field, ValueTypes.empty))).toEqual([
      { path: ["field"], reason: UntypedReason.cases.NestedAbsence.make({}) }
    ])
  })

  it("refuses a list whose elements may be absent, at its element", () => {
    expect(refusals(deriveField(S.Finite.pipe(S.NullOr, S.Array), ValueTypes.empty))).toEqual([
      { path: ["field", "[]"], reason: UntypedReason.cases.AbsentElement.make({}) }
    ])
  })

  it("refuses a field keyed by a symbol, in the row and in a struct, never dropping it", () => {
    const key = Symbol.for("probe")
    class SymbolKeyRow extends S.Opaque<SymbolKeyRow, { readonly brand: unique symbol }>()(
      S.Struct({ id: S.String, [key]: S.Unknown }).pipe(
        $I.annotate("SymbolKeyRow", { description: "A fixture for metadata inference" })
      )
    ) {}
    expect(
      refusals(Metadata.fromSchema(SymbolKeyRow, ValueTypes.empty, { primaryKey: "id", titleProperty: "id" }))
    ).toEqual([
      { path: ["Symbol(probe)"], reason: UntypedReason.cases.SymbolKey.make({ description: O.some("probe") }) }
    ])
    expect(refusals(deriveField(S.Struct({ a: S.String, [key]: S.String }), ValueTypes.empty))).toEqual([
      { path: ["field", "Symbol(probe)"], reason: UntypedReason.cases.SymbolKey.make({ description: O.some("probe") }) }
    ])
  })

  it("refuses a field named by the empty string as a Result, in the row and in a struct, never throwing", () => {
    class EmptyKeyRow extends S.Opaque<EmptyKeyRow, { readonly brand: unique symbol }>()(
      S.Struct({ k: S.String, "": S.String }).pipe(
        $I.annotate("EmptyKeyRow", { description: "A fixture for metadata inference" })
      )
    ) {}
    expect(
      refusals(Metadata.fromSchema(EmptyKeyRow, ValueTypes.empty, { primaryKey: "k", titleProperty: "k" }))
    ).toEqual([{ path: [""], reason: UntypedReason.cases.NotAName.make({ name: "" }) }])
    expect(refusals(deriveField(S.Struct({ "": S.String }), ValueTypes.empty))).toEqual([
      { path: ["field", ""], reason: UntypedReason.cases.NotAName.make({ name: "" }) }
    ])
  })

  it("refuses a title the schema has no field of at the title, not as the key's type", () => {
    class Thing extends S.Opaque<Thing, { readonly brand: unique symbol }>()(
      S.Struct({ k: S.String, n: S.Int }).pipe($I.annotate("Thing", { description: "A row with two known fields" }))
    ) {}
    const missingTitle: DeriveOptions<Thing, never> = {
      primaryKey: "k",
      titleProperty: "k"
    }
    const missingKey = { ...missingTitle }
    expect(Reflect.set(missingTitle, "titleProperty", "loud")).toBe(true)
    expect(Reflect.set(missingKey, "primaryKey", "loud")).toBe(true)
    expect(refusals(Metadata.fromSchema(Thing, ValueTypes.empty, missingTitle))).toEqual([
      { path: ["loud"], reason: UntypedReason.cases.NotAField.make({}) }
    ])
    expect(refusals(Metadata.fromSchema(Thing, ValueTypes.empty, missingKey))).toEqual([
      { path: ["loud"], reason: UntypedReason.cases.NotAField.make({}) }
    ])
  })

  it.each([
    {
      name: "a tree",
      field: S.suspend((): S.Codec<string> => S.String),
      reason: UntypedReason.cases.Recursive.make({})
    },
    { name: "a tuple", field: S.Tuple([S.String, S.Finite]), reason: UntypedReason.cases.Tuple.make({}) },
    { name: "a record", field: S.Record(S.String, S.String), reason: UntypedReason.cases.IndexSignature.make({}) },
    { name: "Unknown", field: S.Unknown, reason: UntypedReason.cases.NoTableType.make({ astTag: "Unknown" }) }
  ])("keeps $name refused when it carries a known value type's identifier", ({ field, reason }) => {
    expect(refusals(deriveField(field.annotate({ identifier: "Sku" }), skuTypes))).toEqual([
      { path: ["field"], reason }
    ])
  })

  it("lets a value type settle only an unknown declaration at the node it names", () => {
    const declared = S.declare((input: unknown): input is string => typeof input === "string", { identifier: "Sku" })
    expect(fieldOf(declared, skuTypes).dataType.type).toBe("String")
    class NestedDeclarationRow extends S.Opaque<NestedDeclarationRow, { readonly brand: unique symbol }>()(
      S.Struct({ code: S.declare((input: unknown): input is string => typeof input === "string") }).pipe(
        $I.annotate("NestedDeclarationRow", { description: "A nested declaration with no known table type" })
      )
    ) {}
    const named = NestedDeclarationRow.annotate({ identifier: "Sku" })
    expect(refusals(deriveField(named, skuTypes))).toEqual([
      { path: ["field", "code"], reason: UntypedReason.cases.UnknownDeclaration.make({ identifier: O.none() }) }
    ])
  })

  it("refuses a paged query that has no row", () => {
    class KeysOnlyRow extends S.Opaque<KeysOnlyRow, { readonly brand: unique symbol }>()(
      S.Struct({ key: S.String }).pipe($I.annotate("KeysOnlyRow", { description: "A fixture for metadata inference" }))
    ) {}
    const result = Metadata.fromQuery<typeof KeysOnlyRow>({ definition: { paged: true } }, ValueTypes.empty, {
      primaryKey: "key",
      titleProperty: "key"
    })
    expect(refusals(result)).toEqual([{ path: [], reason: UntypedReason.cases.NotARow.make({}) }])
  })
})

// -----------------------------------------------------------------------------
// (b) to (e) The catalog's real StoredItem
// -----------------------------------------------------------------------------

const storedItemOptions = { primaryKey: "id", titleProperty: "name", omit: ["stocking"] } as const

// Every field of StoredItem but the one the options leave out. A new field of StoredItem is added here by name.
const storedItemProperties = [
  "id",
  "sku",
  "name",
  "description",
  "category",
  "uom",
  "unitCost",
  "quantityOnHand",
  "reorderPoint",
  "lotTracked",
  "tags",
  "firstReceivedOn",
  "dimensions",
  "vendors",
  "countryOfOrigin",
  "createdAt",
  "createdBy",
  "revision"
]

describe("the catalog's StoredItem", () => {
  it("is refused in four places with no value types and nothing left out", () => {
    const result = Metadata.fromSchema(StoredItem, ValueTypes.empty, { primaryKey: "id", titleProperty: "name" })
    expect(refusals(result)).toEqual([
      {
        path: ["unitCost"],
        reason: UntypedReason.cases.UnknownDeclaration.make({
          identifier: O.some("@inventory/catalog-contract/UnitCost")
        })
      },
      { path: ["stocking"], reason: UntypedReason.cases.MixedUnion.make({ members: 3 }) },
      {
        path: ["firstReceivedOn"],
        reason: UntypedReason.cases.UnknownDeclaration.make({
          identifier: O.some("@inventory/catalog-contract/IsoDate")
        })
      },
      {
        path: ["vendors", "[]", "unitCost"],
        reason: UntypedReason.cases.UnknownDeclaration.make({
          identifier: O.some("@inventory/catalog-contract/UnitCost")
        })
      }
    ])
  })

  const metadata = succeeded(Metadata.fromSchema(StoredItem, catalogValueTypes, storedItemOptions))
  const property = (name: string) => definitionOf(metadata, name)
  const isoDateIdentity = SchemaAST.resolveIdentifier(SchemaAST.toType(IsoDate.ast))

  it("derives the properties listed here with the catalog's value types and stocking left out", () => {
    expect(
      A.sort(R.keys(metadata.objectType.properties), Order.String),
      "StoredItem's derived properties differ from storedItemProperties in this test: add the name of each new " +
        "StoredItem field to that list, or remove the name of a field taken away"
    ).toEqual(A.sort(storedItemProperties, Order.String))
    expect(metadata.objectType.apiName).toBe("@inventory/catalog-contract/StoredItem")
    expect(metadata.objectType.displayName).toBe("Stored item")
  })

  it.each([
    { name: "id", type: "String", presence: "Required" },
    { name: "sku", type: "String", presence: "Required" },
    { name: "name", type: "String", presence: "Required" },
    { name: "createdBy", type: "String", presence: "Required" },
    { name: "description", type: "String", presence: "Nullable" },
    { name: "quantityOnHand", type: "Integer", presence: "Required" },
    { name: "revision", type: "Integer", presence: "Required" },
    { name: "reorderPoint", type: "Integer", presence: "Nullable" },
    { name: "lotTracked", type: "Boolean", presence: "Required" },
    { name: "createdAt", type: "Timestamp", presence: "Required" }
  ])("gives $name the data type $type, $presence", ({ name, type, presence }) => {
    expect([property(name).dataType.type, property(name).presence]).toEqual([type, presence])
  })

  it("gives category and uom their five options", () => {
    expect([property("category").dataType.type, property("category").options.pipe(O.getOrThrow, A.length)]).toEqual([
      "String",
      5
    ])
    expect([property("uom").dataType.type, property("uom").options.pipe(O.getOrThrow, A.length)]).toEqual(["String", 5])
  })

  it("names the cost and the day by their value types", () => {
    expect([property("unitCost").dataType.type, property("unitCost").valueTypeApiName]).toEqual([
      "Decimal",
      O.some("@inventory/catalog-contract/UnitCost")
    ])
    expect([
      property("firstReceivedOn").dataType.type,
      property("firstReceivedOn").presence,
      property("firstReceivedOn").valueTypeApiName
    ]).toEqual(["Date", "Nullable", O.fromUndefinedOr(isoDateIdentity)])
  })

  it("states the cost's decimals as the most its value type's schema admits", () => {
    const cost = property("unitCost").dataType
    const scale = cost.type === "Decimal" ? cost.scale : O.none()
    const isCost = S.is(S.toType(UnitCost))
    const withDecimals = (decimals: number) => BigDecimal.make(10n ** BigInt(decimals) + 1n, decimals)
    expect(O.map(scale, (decimals) => [isCost(withDecimals(decimals)), isCost(withDecimals(decimals + 1))])).toEqual(
      O.some([true, false])
    )
  })

  it("reads no decimals from a decimal schema that bounds none, and the most from one that does", () => {
    const Bounded = S.BigDecimal.check(S.makeFilter((value) => value.scale <= 2)).annotate({ identifier: "Bounded" })
    const Open = S.BigDecimal.annotate({ identifier: "Open" })
    expect([
      ValueType.of(Bounded, { dataType: "Decimal" }).decimals,
      ValueType.of(Open, { dataType: "Decimal" }).decimals,
      ValueType.of(S.Int.annotate({ identifier: "Whole" }), { dataType: "Integer" }).decimals
    ]).toEqual([O.some(2), O.none(), O.none()])
  })

  it("reads tags, dimensions and vendors by their structure", () => {
    expect(shapeOf(property("tags").dataType)).toEqual({ type: "Array", element: { type: "String" } })
    expect(property("dimensions").presence).toBe("Nullable")
    expect(shapeOf(property("dimensions").dataType)).toEqual({
      type: "Struct",
      fields: [
        { name: "length", presence: "Required", shape: { type: "Double" } },
        { name: "width", presence: "Required", shape: { type: "Double" } },
        { name: "height", presence: "Required", shape: { type: "Double" } },
        { name: "unit", presence: "Required", shape: { type: "String" } }
      ]
    })
    const vendors = shapeOf(property("vendors").dataType)
    expect(vendors.type).toBe("Array")
    const element = O.fromUndefinedOr(vendors.element).pipe(O.getOrThrow)
    expect(element.type).toBe("Struct")
    const fields = O.fromUndefinedOr(element.fields).pipe(O.getOrThrow)
    expect(A.findFirst(fields, (field) => field.name === "unitCost")).toEqual(
      O.some({ name: "unitCost", presence: "Required", shape: { type: "Decimal" } })
    )
  })

  it("reads the same object type from the paged query", () => {
    const fromQuery = succeeded(Metadata.fromQuery(ScratchItems, catalogValueTypes, storedItemOptions))
    expect(fromQuery.objectType).toEqual(metadata.objectType)
  })

  it("reads each field's description from its key annotation, and its label from its title when it has one", () => {
    expect(definitionOf(metadata, "id").description).toEqual(O.some("The item's id, given when the import created it"))
    class QuantityLabelRow extends S.Opaque<QuantityLabelRow, { readonly brand: unique symbol }>()(
      S.Struct({ k: S.String, qty: S.Int.pipe(S.annotateKey({ title: "On hand", description: "Counted" })) }).pipe(
        $I.annotate("QuantityLabelRow", { description: "A fixture for metadata inference" })
      )
    ) {}
    const qty = Metadata.fromSchema(QuantityLabelRow, ValueTypes.empty, { primaryKey: "k", titleProperty: "k" }).pipe(
      succeeded,
      definitionOf("qty")
    )
    expect([qty.displayName, qty.description]).toEqual([O.some("On hand"), O.some("Counted")])
  })

  it("shows a field's title as written; a field with none is labelled from its name when its column resolves", () => {
    class CatalogLabelRow extends S.Opaque<CatalogLabelRow, { readonly brand: unique symbol }>()(
      S.Struct({ k: S.String, sku: S.String.pipe(S.annotateKey({ title: "SKU" })), quantityOnHand: S.Int }).pipe(
        $I.annotate("CatalogLabelRow", { description: "A fixture for metadata inference" })
      )
    ) {}
    const read = succeeded(
      Metadata.fromSchema(CatalogLabelRow, ValueTypes.empty, { primaryKey: "k", titleProperty: "k" })
    )
    expect([definitionOf(read, "sku").displayName, definitionOf(read, "quantityOnHand").displayName]).toEqual([
      O.some("SKU"),
      O.none()
    ])
  })

  it("names exactly StoredItem's fields less stocking, in order", () => {
    const fields = A.filter(R.keys(StoredItem.fields), (name) => name !== "stocking")
    expect(A.map(metadata.ordered, (reader) => reader.name)).toEqual(fields)
    expect(R.keys(metadata.properties)).toEqual(fields)
  })
})

// -----------------------------------------------------------------------------
// (f) The table of value types (P4)
// -----------------------------------------------------------------------------

describe("the table of value types", () => {
  it("knows an identified type, keeps the first of an identity and lists the rest as problems", () => {
    const second = ValueType.of(S.String.annotate({ identifier: "Sku" }), { dataType: "String" })
    const unnamed = ValueType.of(S.Int, { dataType: "Integer" })
    const added = ValueTypes.add(skuTypes, second)
    expect(added.taken).toBe(false)
    expect(
      O.map(HashMap.get(added.valueTypes.known, O.getOrThrow(skuType.identity)), (type) => type === skuType)
    ).toEqual(O.some(true))
    expect(ValueTypes.make([skuType, second, unnamed]).problems).toEqual([
      ValueTypeProblem.cases.DuplicateIdentity.make({ identity: ValueTypeApiName.make("Sku") }),
      ValueTypeProblem.cases.Unidentified.make({ dataType: "Integer" })
    ])
    assertNone(unnamed.identity)
  })

  it("has no problems in the catalog's table", () => {
    expect(catalogValueTypes.problems).toEqual([])
    expect(HashMap.size(catalogValueTypes.known)).toBe(4)
  })
})

it("keeps PropertyDefinition's constructor defaults for a derived property", () => {
  expect(PropertyDefinition.make({ dataType: fieldOf(S.String, ValueTypes.empty).dataType }).presence).toBe("Required")
})

describe("what does not compile", () => {
  class PropertyReadRow extends S.Opaque<PropertyReadRow, { readonly brand: unique symbol }>()(
    S.Struct({ key: S.String, note: S.String }).pipe(
      $I.annotate("PropertyReadRow", { description: "A fixture for metadata inference" })
    )
  ) {}

  it("refuses a query that is not paged, a primary key the row lacks and one left out", () => {
    const unpaged = { definition: { paged: false as const, success: PropertyReadRow } }
    // @ts-expect-error a query that is not paged is not a table's source
    Metadata.fromQuery(unpaged, ValueTypes.empty, { primaryKey: "key", titleProperty: "key" })
    // @ts-expect-error the row has no field "sku"
    Metadata.fromSchema(PropertyReadRow, ValueTypes.empty, { primaryKey: "sku", titleProperty: "key" })
    // @ts-expect-error a field left out cannot be the title
    Metadata.fromSchema(PropertyReadRow, ValueTypes.empty, { primaryKey: "key", titleProperty: "note", omit: ["note"] })
    expect(
      Metadata.is(
        succeeded(Metadata.fromSchema(PropertyReadRow, ValueTypes.empty, { primaryKey: "key", titleProperty: "key" }))
      )
    ).toBe(true)
  })

  it("keeps a derived property's value typed by the row", () => {
    const metadata = succeeded(
      Metadata.fromSchema(PropertyReadRow, ValueTypes.empty, {
        primaryKey: "key",
        titleProperty: "key",
        omit: ["note"]
      })
    )
    const key: O.Option<string> = metadata.property("key").get(PropertyReadRow.make({ key: "A-1", note: "" }))
    expect(key).toEqual(O.some("A-1"))
    expect(metadata.properties.note).toBeUndefined()
    expect(() => {
      // @ts-expect-error "note" was omitted from the typed property names
      metadata.property("note")
    }).toThrow()
  })
})
