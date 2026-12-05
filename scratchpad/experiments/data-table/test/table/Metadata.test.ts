import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"

import { CalendarDay } from "@beep/schema/LocalDate"

import { IsoDate } from "@inventory/catalog-contract/Item/values/IsoDate.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"

import type { PropertyType } from "../../core/Property/Property.model.ts"
import { PropertyDefinition } from "../../core/Property/Property.model.ts"
import { Day } from "../../core/Value/Value.model.ts"
import { catalogValueTypes } from "../../kit/CatalogValueTypes.data.ts"
import { ScratchItems } from "../../source/ScratchItems.query.ts"
import type { DeriveOptions } from "../../table/Metadata.ts"
import { Metadata } from "../../table/Metadata.ts"
import type { UntypedField } from "../../table/UntypedField.schema.ts"
import { ValueType, ValueTypes } from "../../table/ValueType.ts"

// -----------------------------------------------------------------------------
// What a test reads of a derived property
// -----------------------------------------------------------------------------

interface Shape {
  readonly type: string
  readonly element?: Shape
  readonly fields?: ReadonlyArray<{ readonly name: string; readonly presence: string; readonly shape: Shape }>
}

const shapeOf = (type: PropertyType): Shape =>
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

const definitionOf = <Row>(metadata: Metadata<Row>, name: string): PropertyDefinition =>
  O.getOrThrow(
    O.flatMap(
      A.findFirst(metadata.ordered, (reader) => reader.name === name),
      (reader) => O.some(reader.definition)
    )
  )

// A refusal fails the test with the refused fields themselves.
const succeeded = <A>(result: Result.Result<A, A.NonEmptyReadonlyArray<UntypedField>>): A => Result.getOrThrow(result)

const refusals = <A>(
  result: Result.Result<A, A.NonEmptyReadonlyArray<UntypedField>>
): ReadonlyArray<{ readonly path: ReadonlyArray<string>; readonly reason: unknown }> =>
  O.getOrElse(Result.getFailure(result), (): ReadonlyArray<UntypedField> => [])

// A row of one String key and the field under test.
const deriveField = (field: S.Top, valueTypes: ValueTypes = ValueTypes.empty) =>
  Metadata.fromSchema(S.Struct({ key: S.String, field }), valueTypes, { primaryKey: "key", titleProperty: "key" })

const fieldOf = (field: S.Top, valueTypes: ValueTypes = ValueTypes.empty): PropertyDefinition =>
  definitionOf(succeeded(deriveField(field, valueTypes)), "field")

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
    const definition = fieldOf(field)
    expect([definition.dataType.type, definition.presence, O.isNone(definition.options)]).toEqual([
      type,
      "Required",
      true
    ])
  })

  it("gives string literals their options, in order", () => {
    expect(fieldOf(S.Literal("cm")).options).toEqual(O.some(["cm"]))
    expect(fieldOf(S.Literals(["cm", "in", "mm"])).options).toEqual(O.some(["cm", "in", "mm"]))
    expect(fieldOf(S.Enum({ Each: "EA", Box: "BX" })).options).toEqual(O.some(["EA", "BX"]))
    expect(fieldOf(S.Literals(["cm", "in"])).dataType.type).toBe("String")
  })

  it("reads null and None as Nullable, and a ?: key as Optional", () => {
    const fromOption = fieldOf(S.String.pipe(S.OptionFromNullOr))
    const fromNull = fieldOf(S.String.pipe(S.NullOr))
    expect([fromOption.dataType.type, fromOption.presence]).toEqual(["String", "Nullable"])
    expect([fromNull.dataType.type, fromNull.presence]).toEqual(["String", "Nullable"])
    const optional = fieldOf(S.Int.pipe(S.optionalKey))
    expect([optional.dataType.type, optional.presence]).toEqual(["Integer", "Optional"])
  })

  it("reads an array and a non-empty array as an Array of the element", () => {
    expect(shapeOf(fieldOf(S.String.pipe(S.Array)).dataType)).toEqual({ type: "Array", element: { type: "String" } })
    expect(shapeOf(fieldOf(S.String.pipe(S.NonEmptyArray)).dataType)).toEqual({
      type: "Array",
      element: { type: "String" }
    })
  })

  it("reads a nested struct with each field's presence", () => {
    const nested = S.Struct({ length: S.Finite, unit: S.Literals(["cm", "in"]), note: S.optionalKey(S.String) })
    expect(shapeOf(fieldOf(nested).dataType)).toEqual({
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
    expect(O.isNone(fieldOf(Sku).valueTypeApiName)).toBe(true)
  })
})

describe("the adapter's refusals", () => {
  it.each([
    { name: "number literals", field: S.Literals([1, 2]), reason: { _tag: "NonStringLiterals" } },
    { name: "a union of kinds", field: S.Union([S.String, S.Finite]), reason: { _tag: "MixedUnion", members: 2 } },
    { name: "a tuple with a rest", field: S.TupleWithRest(S.Tuple([S.String]), [S.Finite]), reason: { _tag: "Tuple" } },
    { name: "a record", field: S.Record(S.String, S.Finite), reason: { _tag: "IndexSignature" } },
    {
      name: "an unknown declaration",
      field: S.declare((input: unknown): input is string => typeof input === "string", { identifier: "Mystery" }),
      reason: { _tag: "UnknownDeclaration", identifier: O.some("Mystery") }
    },
    { name: "a suspend", field: S.suspend((): S.Codec<string> => S.String), reason: { _tag: "Recursive" } },
    { name: "Unknown", field: S.Unknown, reason: { _tag: "NoTableType", astTag: "Unknown" } },
    { name: "Any", field: S.Any, reason: { _tag: "NoTableType", astTag: "Any" } },
    { name: "Null", field: S.Null, reason: { _tag: "NoTableType", astTag: "Null" } },
    { name: "Never", field: S.Never, reason: { _tag: "NoTableType", astTag: "Never" } },
    { name: "Symbol", field: S.Symbol, reason: { _tag: "NoTableType", astTag: "Symbol" } },
    { name: "ObjectKeyword", field: S.ObjectKeyword, reason: { _tag: "NoTableType", astTag: "ObjectKeyword" } }
  ])("refuses $name at its path", ({ field, reason }) => {
    expect(refusals(deriveField(field))).toEqual([{ path: ["field"], reason }])
  })

  it("refuses an Int that carries a String value type's identifier", () => {
    const pretender = S.Int.annotate({ identifier: "Sku" })
    expect(refusals(deriveField(pretender, skuTypes))).toEqual([
      {
        path: ["field"],
        reason: { _tag: "ValueTypeDisagrees", identity: "Sku", declared: "String", found: "Integer" }
      }
    ])
  })

  it("refuses a primary key on a Decimal field", () => {
    const row = S.Struct({ price: S.BigDecimal, name: S.String })
    const result = Metadata.fromSchema(row, ValueTypes.empty, { primaryKey: "price", titleProperty: "name" })
    expect(refusals(result)).toEqual([{ path: ["price"], reason: { _tag: "NotAPrimaryKey", found: "Decimal" } }])
  })

  it("reports every refused field of a struct, each by its path", () => {
    const nested = S.Struct({ a: S.Unknown, b: S.Struct({ c: S.Any }), d: S.String })
    expect(refusals(deriveField(nested))).toEqual([
      { path: ["field", "a"], reason: { _tag: "NoTableType", astTag: "Unknown" } },
      { path: ["field", "b", "c"], reason: { _tag: "NoTableType", astTag: "Any" } }
    ])
  })

  it.each([
    { name: "an Option of an Option", field: S.Int.pipe(S.Option, S.Option) },
    { name: "a null or an Option", field: S.Int.pipe(S.Option, S.NullOr) },
    { name: "an Option of a null", field: S.Int.pipe(S.NullOr, S.Option) }
  ])("refuses $name: two absences one cell cannot tell apart", ({ field }) => {
    expect(refusals(deriveField(field))).toEqual([{ path: ["field"], reason: { _tag: "NestedAbsence" } }])
  })

  it("refuses a list whose elements may be absent, at its element", () => {
    expect(refusals(deriveField(S.Array(S.NullOr(S.Finite))))).toEqual([
      { path: ["field", "[]"], reason: { _tag: "AbsentElement" } }
    ])
  })

  it("refuses a field keyed by a symbol, in the row and in a struct, never dropping it", () => {
    const key = Symbol.for("probe")
    const row = S.Struct({ id: S.String, [key]: S.Unknown })
    expect(refusals(Metadata.fromSchema(row, ValueTypes.empty, { primaryKey: "id", titleProperty: "id" }))).toEqual([
      { path: ["Symbol(probe)"], reason: { _tag: "SymbolKey", description: O.some("probe") } }
    ])
    expect(refusals(deriveField(S.Struct({ a: S.String, [key]: S.String })))).toEqual([
      { path: ["field", "Symbol(probe)"], reason: { _tag: "SymbolKey", description: O.some("probe") } }
    ])
  })

  it("refuses a field named by the empty string as a Result, in the row and in a struct, never throwing", () => {
    const row = S.Struct({ k: S.String, "": S.String })
    expect(refusals(Metadata.fromSchema(row, ValueTypes.empty, { primaryKey: "k", titleProperty: "k" }))).toEqual([
      { path: [""], reason: { _tag: "NotAName", name: "" } }
    ])
    expect(refusals(deriveField(S.Struct({ "": S.String })))).toEqual([
      { path: ["field", ""], reason: { _tag: "NotAName", name: "" } }
    ])
  })

  it("refuses a title the schema has no field of at the title, not as the key's type", () => {
    // A row's type can hold a name its schema has no field of (an Opaque class's getter, which the checker's Effect
    // diagnostic refuses): the cast stands in for such a name, which compiles and only the run time can refuse.
    const Thing = S.Struct({ k: S.String, n: S.Int })
    const named = (primaryKey: string, titleProperty: string) =>
      ({ primaryKey, titleProperty }) as unknown as DeriveOptions<typeof Thing.Type, never>
    expect(refusals(Metadata.fromSchema(Thing, ValueTypes.empty, named("k", "loud")))).toEqual([
      { path: ["loud"], reason: { _tag: "NotAField" } }
    ])
    expect(refusals(Metadata.fromSchema(Thing, ValueTypes.empty, named("loud", "k")))).toEqual([
      { path: ["loud"], reason: { _tag: "NotAField" } }
    ])
  })

  it.each([
    { name: "a tree", field: S.suspend((): S.Codec<string> => S.String), reason: { _tag: "Recursive" } },
    { name: "a tuple", field: S.Tuple([S.String, S.Finite]), reason: { _tag: "Tuple" } },
    { name: "a record", field: S.Record(S.String, S.String), reason: { _tag: "IndexSignature" } },
    { name: "Unknown", field: S.Unknown, reason: { _tag: "NoTableType", astTag: "Unknown" } }
  ])("keeps $name refused when it carries a known value type's identifier", ({ field, reason }) => {
    expect(refusals(deriveField(field.annotate({ identifier: "Sku" }), skuTypes))).toEqual([
      { path: ["field"], reason }
    ])
  })

  it("lets a value type settle only an unknown declaration at the node it names", () => {
    const declared = S.declare((input: unknown): input is string => typeof input === "string", { identifier: "Sku" })
    expect(fieldOf(declared, skuTypes).dataType.type).toBe("String")
    const below = S.Struct({ code: S.declare((input: unknown): input is string => typeof input === "string") })
    const named = below.annotate({ identifier: "Sku" })
    expect(refusals(deriveField(named, skuTypes))).toEqual([
      { path: ["field", "code"], reason: { _tag: "UnknownDeclaration", identifier: O.none() } }
    ])
  })

  it("refuses a paged query that has no row", () => {
    const row = S.Struct({ key: S.String })
    const result = Metadata.fromQuery<typeof row>({ definition: { paged: true } }, ValueTypes.empty, {
      primaryKey: "key",
      titleProperty: "key"
    })
    expect(refusals(result)).toEqual([{ path: [], reason: { _tag: "NotARow" } }])
  })
})

// -----------------------------------------------------------------------------
// (b) to (e) The catalog's real StoredItem
// -----------------------------------------------------------------------------

const storedItemOptions = { primaryKey: "id", titleProperty: "name", omit: ["stocking"] } as const

describe("the catalog's StoredItem", () => {
  it("is refused in four places with no value types and nothing left out", () => {
    const result = Metadata.fromSchema(StoredItem, ValueTypes.empty, { primaryKey: "id", titleProperty: "name" })
    expect(refusals(result)).toEqual([
      {
        path: ["unitCost"],
        reason: { _tag: "UnknownDeclaration", identifier: O.some("@inventory/catalog-contract/UnitCost") }
      },
      { path: ["stocking"], reason: { _tag: "MixedUnion", members: 3 } },
      {
        path: ["firstReceivedOn"],
        reason: { _tag: "UnknownDeclaration", identifier: O.some("@inventory/catalog-contract/IsoDate") }
      },
      {
        path: ["vendors", "[]", "unitCost"],
        reason: { _tag: "UnknownDeclaration", identifier: O.some("@inventory/catalog-contract/UnitCost") }
      }
    ])
  })

  const metadata = succeeded(Metadata.fromSchema(StoredItem, catalogValueTypes, storedItemOptions))
  const property = (name: string) => definitionOf(metadata, name)
  const isoDateIdentity = SchemaAST.resolveIdentifier(SchemaAST.toType(IsoDate.ast))

  it("derives seventeen properties with the catalog's value types and stocking left out", () => {
    expect(R.size(metadata.objectType.properties)).toBe(17)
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
    expect(vendors.element?.type).toBe("Struct")
    expect(A.findFirst(vendors.element?.fields ?? [], (field) => field.name === "unitCost")).toEqual(
      O.some({ name: "unitCost", presence: "Required", shape: { type: "Decimal" } })
    )
  })

  it("reads the same object type from the paged query", () => {
    const fromQuery = succeeded(Metadata.fromQuery(ScratchItems, catalogValueTypes, storedItemOptions))
    expect(fromQuery.objectType).toEqual(metadata.objectType)
  })

  it("reads each field's description from its key annotation, and its label from its title when it has one", () => {
    expect(definitionOf(metadata, "id").description).toEqual(O.some("The item's id, given when the import created it"))
    const row = S.Struct({ k: S.String, qty: S.Int.pipe(S.annotateKey({ title: "On hand", description: "Counted" })) })
    const qty = definitionOf(
      succeeded(Metadata.fromSchema(row, ValueTypes.empty, { primaryKey: "k", titleProperty: "k" })),
      "qty"
    )
    expect([qty.displayName, qty.description]).toEqual([O.some("On hand"), O.some("Counted")])
  })

  it("shows a field's title as written; a field with none is labelled from its name when its column resolves", () => {
    const row = S.Struct({ k: S.String, sku: S.String.pipe(S.annotateKey({ title: "SKU" })), quantityOnHand: S.Int })
    const read = succeeded(Metadata.fromSchema(row, ValueTypes.empty, { primaryKey: "k", titleProperty: "k" }))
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
      { _tag: "DuplicateIdentity", identity: "Sku" },
      { _tag: "Unidentified", dataType: "Integer" }
    ])
    expect(O.isNone(unnamed.identity)).toBe(true)
  })

  it("has no problems in the catalog's table", () => {
    expect(catalogValueTypes.problems).toEqual([])
    expect(HashMap.size(catalogValueTypes.known)).toBe(4)
  })
})

it("keeps PropertyDefinition's constructor defaults for a derived property", () => {
  expect(PropertyDefinition.make({ dataType: fieldOf(S.String).dataType }).presence).toBe("Required")
})

describe("what does not compile", () => {
  const row = S.Struct({ key: S.String, note: S.String })

  it("refuses a query that is not paged, a primary key the row lacks and one left out", () => {
    const unpaged = { definition: { paged: false as const, success: row } }
    // @ts-expect-error a query that is not paged is not a table's source
    Metadata.fromQuery(unpaged, ValueTypes.empty, { primaryKey: "key", titleProperty: "key" })
    // @ts-expect-error the row has no field "sku"
    Metadata.fromSchema(row, ValueTypes.empty, { primaryKey: "sku", titleProperty: "key" })
    // @ts-expect-error a field left out cannot be the title
    Metadata.fromSchema(row, ValueTypes.empty, { primaryKey: "key", titleProperty: "note", omit: ["note"] })
    expect(
      Metadata.is(succeeded(Metadata.fromSchema(row, ValueTypes.empty, { primaryKey: "key", titleProperty: "key" })))
    ).toBe(true)
  })

  it("keeps a derived property's value typed by the row", () => {
    const metadata = succeeded(
      Metadata.fromSchema(row, ValueTypes.empty, { primaryKey: "key", titleProperty: "key", omit: ["note"] })
    )
    const key: O.Option<string> = metadata.properties.key.get({ key: "A-1" })
    expect(key).toEqual(O.some("A-1"))
    // @ts-expect-error "note" was left out, so it is not a property
    expect(metadata.properties.note).toBeUndefined()
  })
})
