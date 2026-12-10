import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type * as React from "react"
import * as ReactDOMServer from "react-dom/server"

import { readerTags } from "@beep/locale/LocaleTag"
import { StringType } from "@beep/table-schema/DataType"
import { ObjectTypeApiName, PropertyApiName } from "@beep/table-schema/Identifier"
import { ObjectType } from "@beep/table-schema/ObjectType"
import { filterInputsFor } from "@beep/table-schema/Offers"
import { ArrayType, PropertyDefinition } from "@beep/table-schema/Property"
import { scalarPropertyType } from "@beep/table-schema/PropertyBehavior"
import type { UntypedField } from "@beep/table-schema/UntypedField.schema"
import { UntypedReason } from "@beep/table-schema/UntypedField.schema"
import type { NumberFormat as NumberFormatType } from "@beep/table-schema/ValueFormat"
import { NumberFormat, PropertyOrConstant, ValueFormat } from "@beep/table-schema/ValueFormat"
import { SiblingMissing, SiblingNotText } from "@beep/table-schema/ValueFormatPolicy"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { cellValue } from "@inventory/data-table/CellValue.rules"
import { readerSettings } from "@inventory/data-table/Formatted.rules"
import type { CellProps, Entry } from "@inventory/data-table/Kit.rules"
import { Drawn, Kit } from "@inventory/data-table/Kit.rules"
import { Metadata } from "@inventory/data-table/Metadata.rules"
import type { ResolvedColumn } from "@inventory/data-table/Resolve.rules"
import { ColumnProblem } from "@inventory/data-table/Resolve.rules"
import { Table, TableProblem } from "@inventory/data-table/Table.rules"
import { ValueType, ValueTypes } from "@inventory/data-table/ValueType.rules"
import { ValueTypeProblem } from "@inventory/data-table/values/ValueTypeProblem.value"

import { refusals } from "../../../../../packages/foundation/ui-system/data-table/test/Checks.fixture.ts"
import type { Sku } from "../../../../../packages/foundation/ui-system/data-table/test/Table.fixture.ts"
import {
  CentsType,
  ItemRow,
  Money,
  Retired,
  SkuType,
  Text,
  catalogKit,
  testFloor
} from "../../../../../packages/foundation/ui-system/data-table/test/Table.fixture.ts"
import { TablePreview } from "../../../../../packages/foundation/ui-system/data-table/test/TablePreview.fixture.ts"
import { $I } from "../../internal/identity.ts"
import { receivedDayType, unitCostType } from "../../kit/CatalogValueTypes.data.ts"

// What a drawn cell reads, its tags left out: a plain-text cell carries its text on hover too.
// The moment every cell is drawn at.
const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
const reading = readerSettings(now, readerTags.english)

const textOf = (element: React.ReactElement): string =>
  Str.replace(/<[^>]*>/g, "")(ReactDOMServer.renderToStaticMarkup(element))

// -----------------------------------------------------------------------------
// What a test reads of a drawn cell
// -----------------------------------------------------------------------------

const succeeded = <A>(result: Result.Result<A, A.NonEmptyReadonlyArray<UntypedField>>): A => Result.getOrThrow(result)

const shown = (drawn: Drawn): O.Option<React.ReactElement> =>
  Drawn.$is("Shown")(drawn) ? O.some(drawn.element) : O.none()

/** The value a drawn cell received, read from its element's props. */
const received = (drawn: Drawn): O.Option<unknown> =>
  O.flatMap(shown(drawn), (element) => (P.hasProperty(element.props, "value") ? O.some(element.props.value) : O.none()))

/** The row an override's cell received, read from its element's props. */
const receivedRow = (drawn: Drawn): O.Option<unknown> =>
  O.flatMap(shown(drawn), (element) => (P.hasProperty(element.props, "row") ? O.some(element.props.row) : O.none()))

/** The component a drawn cell's element will render. */
const cellOf = (drawn: Drawn): O.Option<unknown> => O.map(shown(drawn), (element) => element.type)

const skuIdentity = O.getOrThrow(SkuType.identity)

const columnOf: {
  (name: string): <Row>(columns: ReadonlyArray<ResolvedColumn<Row>>) => ResolvedColumn<Row>
  <Row>(columns: ReadonlyArray<ResolvedColumn<Row>>, name: string): ResolvedColumn<Row>
} = dual(2, <Row>(columns: ReadonlyArray<ResolvedColumn<Row>>, name: string): ResolvedColumn<Row> =>
  A.findFirst(columns, (column) => column.property.name === name).pipe(O.getOrThrow)
)

// -----------------------------------------------------------------------------
// (a) Resolution at each level, on a known row
// -----------------------------------------------------------------------------

const itemMetadata = succeeded(
  Metadata.fromSchema(ItemRow, catalogKit.valueTypes, { primaryKey: "id", titleProperty: "name", omit: ["stocking"] })
)

const row = O.getOrThrow(
  S.decodeOption(ItemRow)({
    id: "item-1",
    sku: "ABC-1234",
    name: "Hex bolt",
    category: "Components",
    uom: "EA",
    quantityOnHand: 12,
    unitCost: 1299,
    updatedAt: "2026-11-30T09:00:00Z",
    stocking: Retired.make({ reason: "Superseded" })
  })
)

const onHand = (props: CellProps<number>) => `${props.value} pcs`

const items = TablePreview.of(itemMetadata, catalogKit)
  .columns("sku", "name", "quantityOnHand", "unitCost", "updatedAt", "reorderPoint", "firstReceivedOn")
  .column("quantityOnHand", { label: "On hand", cell: onHand, without: { metrics: ["Avg"] } })

describe("resolution, most specific first", () => {
  it("lists the named columns in the order named, each with no problems", () => {
    expect(A.map(items.columns, (column) => column.property.name)).toEqual([
      "sku",
      "name",
      "quantityOnHand",
      "unitCost",
      "updatedAt",
      "reorderPoint",
      "firstReceivedOn"
    ])
    expect(A.flatMap(items.columns, (column) => column.problems)).toEqual([])
    expect(catalogKit.problems).toEqual([])
  })

  it("draws a floor column with the floor's cell", () => {
    const name = columnOf(items.columns, "name")
    expect(name.from).toEqual({ cell: "DataType", offers: "DataType" })
    expect(name.label).toBe("Name")
    expect(cellOf(name.draw(row, reading))).toEqual(O.some(Text))
    expect(received(name.draw(row, reading))).toEqual(O.some("Hex bolt"))
    expect([name.filters, name.metrics, name.groupings]).toEqual([["Facet", "Blank"], ["ExactDistinct"], ["Exact"]])
  })

  it("draws a value-type column with its own cell, which receives Cents", () => {
    const unitCost = columnOf(items.columns, "unitCost")
    expect(unitCost.from).toEqual({ cell: "ValueType", offers: "ValueType" })
    expect(cellOf(unitCost.draw(row, reading))).toEqual(O.some(Money))
    expect(received(unitCost.draw(row, reading))).toEqual(O.some(1299))
    expect([unitCost.filters, unitCost.metrics, unitCost.groupings]).toEqual([["Range"], ["Sum", "Avg"], []])
  })

  it("draws an override's cell with the present value and the row, relabelled, its offers removed", () => {
    const quantity = columnOf(items.columns, "quantityOnHand")
    expect(quantity.from).toEqual({ cell: "Property", offers: "Property" })
    expect(quantity.label).toBe("On hand")
    expect(cellOf(quantity.draw(row, reading))).toEqual(O.some(onHand))
    expect(received(quantity.draw(row, reading))).toEqual(O.some(12))
    expect(receivedRow(quantity.draw(row, reading))).toEqual(O.some(row))
    expect(quantity.metrics).toEqual(["Sum", "Min", "Max"])
  })

  it("names exactly the row's fields less the ones left out, so every property reads a field the row has", () => {
    const fields = A.filter(R.keys(ItemRow.fields), (name) => name !== "stocking")
    expect(R.keys(itemMetadata.properties)).toEqual(fields)
    expect(A.map(itemMetadata.ordered, (reader) => reader.name)).toEqual(fields)
  })

  it("draws an absent optional key and an absent Option as Blank", () => {
    expect(columnOf(items.columns, "reorderPoint").draw(row, reading)).toEqual(Drawn.Blank())
    expect(columnOf(items.columns, "firstReceivedOn").draw(row, reading)).toEqual(Drawn.Blank())
    expect(columnOf(items.columns, "firstReceivedOn").label).toBe("First received on")
  })

  it("draws a value type known without an entry with the floor's cell, through its schema's guard", () => {
    const sku = columnOf(items.columns, "sku")
    expect(sku.property.definition.valueTypeApiName).toEqual(SkuType.identity)
    expect(sku.from).toEqual({ cell: "DataType", offers: "DataType" })
    expect(cellOf(sku.draw(row, reading))).toEqual(O.some(Text))
  })

  it("offers each data type the inputs whose every leaf its policy row allows", () => {
    expect([filterInputsFor("Boolean"), filterInputsFor("Array"), filterInputsFor("Struct")]).toEqual([
      ["Facet", "Toggle", "Blank", "Exact"],
      ["Blank", "Contains"],
      ["Blank"]
    ])
  })
})

// -----------------------------------------------------------------------------
// (b) A table known only at run time
// -----------------------------------------------------------------------------

describe("a run-time table", () => {
  const quantity = PropertyDefinition.make({ dataType: scalarPropertyType("Integer"), presence: "Optional" })
  const previewType = ObjectType.make({
    apiName: ObjectTypeApiName.make("ImportPreview"),
    displayName: "Import preview",
    primaryKey: PropertyApiName.make("sku"),
    titleProperty: PropertyApiName.make("sku"),
    properties: {
      [PropertyApiName.make("sku")]: PropertyDefinition.make({
        dataType: scalarPropertyType("String"),
        displayName: O.some("SKU"),
        valueTypeApiName: SkuType.identity
      }),
      [PropertyApiName.make("quantity")]: quantity
    }
  })
  const preview = Table.fromMetadata(previewType, catalogKit)
  const raw = { sku: "ABC-1234", quantity: "12 pcs" }

  it("takes every property in the record's order, labelled by its display name or its name", () => {
    expect(A.map(preview.columns, (column) => [column.property.name, column.label])).toEqual([
      ["sku", "SKU"],
      ["quantity", "Quantity"]
    ])
  })

  it("shows a raw value its guard admits, and a Mismatch for one it refuses", () => {
    expect(received(columnOf(preview.columns, "sku").draw(raw, reading))).toEqual(O.some("ABC-1234"))
    expect(columnOf(preview.columns, "quantity").draw(raw, reading)).toEqual(Drawn.Mismatch({ expected: "Integer" }))
  })

  it("refuses a raw value the value type's schema refuses, named by the value type", () => {
    expect(columnOf(preview.columns, "sku").draw({ sku: "abc" }, reading)).toEqual(
      Drawn.Mismatch({ expected: skuIdentity })
    )
  })

  it("draws an absent required value as Missing, and an absent optional one as Blank", () => {
    expect(columnOf(preview.columns, "sku").draw({}, reading)).toEqual(Drawn.Missing())
    expect(columnOf(preview.columns, "sku").draw({ sku: null }, reading)).toEqual(Drawn.Missing())
    expect(columnOf(preview.columns, "quantity").draw({ sku: "ABC-1234" }, reading)).toEqual(Drawn.Blank())
  })

  it("draws a present empty text or empty list as Blank, an override's column too, so a card leaves the line off", () => {
    const listed = ObjectType.make({
      apiName: ObjectTypeApiName.make("Listed"),
      displayName: "Listed",
      primaryKey: PropertyApiName.make("sku"),
      titleProperty: PropertyApiName.make("sku"),
      properties: {
        [PropertyApiName.make("sku")]: PropertyDefinition.make({ dataType: scalarPropertyType("String") }),
        [PropertyApiName.make("note")]: PropertyDefinition.make({
          dataType: scalarPropertyType("String"),
          presence: "Optional"
        }),
        [PropertyApiName.make("tags")]: PropertyDefinition.make({
          dataType: ArrayType.make({ elementType: StringType.make({}) }),
          presence: "Optional"
        })
      }
    })
    const table = TablePreview.fromMetadata(listed, catalogKit).column("tags", { cell: () => "listed" })
    const empty = { sku: "ABC-1234", note: "", tags: [] }
    expect(columnOf(table.columns, "note").draw(empty, reading)).toEqual(Drawn.Blank())
    expect(columnOf(table.columns, "tags").draw(empty, reading)).toEqual(Drawn.Blank())
    expect(Drawn.$is("Shown")(columnOf(table.columns, "tags").draw({ sku: "ABC-1234", tags: ["red"] }, reading))).toBe(
      true
    )
  })

  it("holds an override's value to the column's data type before its cell receives it", () => {
    const counted = TablePreview.fromMetadata(previewType, catalogKit).column("quantity", { cell: () => "counted" })
    expect(columnOf(counted.columns, "quantity").draw(raw, reading)).toEqual(Drawn.Mismatch({ expected: "Integer" }))
    assertDefined(
      cellOf(columnOf(counted.columns, "quantity").draw({ sku: "ABC-1234", quantity: 12 }, reading)).pipe(O.getOrThrow)
    )
  })

  it("says a name the metadata lacks, and makes no column of it", () => {
    const table = TablePreview.of(Metadata.fromObjectType(previewType), catalogKit).columns("sku", "quantty")
    expect(A.map(table.columns, (column) => column.property.name)).toEqual(["sku"])
    expect(table.problems).toEqual([TableProblem.NotAProperty({ name: "quantty" })])
  })

  it("says a column named as one of the address's keys, and still makes it", () => {
    class Grouped extends S.Opaque<Grouped, { readonly brand: unique symbol }>()(
      S.Struct({ key: S.String, group: S.String, total: S.Int }).pipe(
        $I.annotate("Grouped", { description: "A row using column names reserved by the address" })
      )
    ) {}
    const metadata = Result.getOrThrow(
      Metadata.fromSchema(Grouped, ValueTypes.empty, { primaryKey: "key", titleProperty: "key" })
    )
    const table = TablePreview.of(metadata, catalogKit).columns("key", "group", "total")
    expect(A.map(table.columns, (column) => column.property.name)).toEqual(["key", "group", "total"])
    expect(table.problems).toEqual([
      TableProblem.NameIsAKey({ name: "group" }),
      TableProblem.NameIsAKey({ name: "total" })
    ])
  })

  it("says a name given twice, keeping the first, when the checker could not count the names", () => {
    // Append a duplicate as a JavaScript caller could after the tuple was checked.
    const twice: ["sku"] = ["sku"]
    expect(Reflect.set(twice, 1, "sku")).toBe(true)
    const table = TablePreview.of(Metadata.fromObjectType(previewType), catalogKit).columns(...twice)
    expect(A.map(table.columns, (column) => column.property.name)).toEqual(["sku"])
    expect(table.problems).toEqual([TableProblem.NamedTwice({ name: "sku" })])
  })

  it("says an override of a name the table does not show, and changes nothing", () => {
    const table = TablePreview.of(Metadata.fromObjectType(previewType), catalogKit).columns("sku")
    // Change the checked address before passing it to the table at runtime.
    const column: ["sku"] = ["sku"]
    expect(Reflect.set(column, 0, "quantity")).toBe(true)
    const overridden = table.column(...column, { label: "Quantity!" })
    expect(A.map(overridden.columns, (column) => column.label)).toEqual(["SKU"])
    expect(overridden.problems).toEqual([TableProblem.NotAColumn({ name: "quantity" })])
  })

  it("reads a raw value by its data type, or None", () => {
    expect(cellValue(quantity, "12 pcs")).toEqual(O.none())
    class IntegerCellFixture extends S.Opaque<IntegerCellFixture, { readonly brand: unique symbol }>()(
      S.TaggedStruct("Integer", { value: S.Int }).pipe(
        $I.annotate("IntegerCellFixture", { description: "The integer case of a read cell" })
      )
    ) {}
    const expected = IntegerCellFixture.make({ value: 12 })
    expect(cellValue(quantity, 12)).toEqual(O.some(expected))
    expect(cellValue(12)(quantity)).toEqual(O.some(expected))
  })
})

// -----------------------------------------------------------------------------
// (c) The attacks the compiler cannot refuse, refused at run time
// -----------------------------------------------------------------------------

describe("what only the run time refuses", () => {
  it("F1: drops an entry's offers outside its data type's policy row, and lists them as a kit problem", () => {
    // Add offers a JavaScript caller can supply even though the typed entry forbids them.
    const smuggled: Entry<Sku, "String"> = {
      cell: Text,
      filters: ["Facet"],
      metrics: ["ExactDistinct"],
      groupings: ["Exact"]
    }
    expect(Reflect.set(smuggled, "filters", ["Range", "Contains", "Facet"])).toBe(true)
    expect(Reflect.set(smuggled, "metrics", ["Sum", "ExactDistinct"])).toBe(true)
    const kit = Kit.byValueType(testFloor, [Kit.valueType(SkuType, smuggled)])
    expect(kit.problems).toEqual([
      ValueTypeProblem.cases.OffersOutsidePolicy.make({
        identity: SkuType.identity,
        dataType: "String",
        offers: ["Contains", "Sum"]
      })
    ])
    const metadata = succeeded(
      Metadata.fromSchema(ItemRow, kit.valueTypes, { primaryKey: "id", titleProperty: "name", omit: ["stocking"] })
    )
    const sku = columnOf(TablePreview.of(metadata, kit).columns("sku").columns, "sku")
    expect([sku.filters, sku.metrics, sku.groupings]).toEqual([["Range", "Facet"], ["ExactDistinct"], ["Exact"]])
  })

  describe("F10: a list or a group of fields held to its own type all the way down", () => {
    class Listed extends S.Opaque<Listed, { readonly brand: unique symbol }>()(
      S.Struct({
        id: S.String,
        tags: S.Array(S.Finite),
        box: S.Struct({ length: S.Finite, width: S.optionalKey(S.Finite) })
      }).pipe($I.annotate("Listed", { description: "A row with a list and a struct" }))
    ) {}
    const listed = succeeded(Metadata.fromSchema(Listed, ValueTypes.empty, { primaryKey: "id", titleProperty: "id" }))
    const table = Table.fromMetadata(listed.objectType, testFloor)
    const tags = columnOf(table.columns, "tags")
    const box = columnOf(table.columns, "box")

    it("draws a list of its elements, and a group of its fields", () => {
      expect(Drawn.$is("Shown")(tags.draw({ tags: [1, 2] }, reading))).toBe(true)
      expect(Drawn.$is("Shown")(box.draw({ box: { length: 2 } }, reading))).toBe(true)
    })

    it("draws a list holding a wrong element as a Mismatch, never as a count", () => {
      expect(tags.draw({ tags: [null, 1] }, reading)).toEqual(Drawn.Mismatch({ expected: "Array" }))
      expect(tags.draw({ tags: ["x", { a: 1 }] }, reading)).toEqual(Drawn.Mismatch({ expected: "Array" }))
    })

    it("draws a group holding a wrong field, or missing a required one, as a Mismatch", () => {
      expect(box.draw({ box: { length: "not a number", width: null } }, reading)).toEqual(
        Drawn.Mismatch({ expected: "Struct" })
      )
      expect(box.draw({ box: { width: 2 } }, reading)).toEqual(Drawn.Mismatch({ expected: "Struct" }))
    })
  })

  // V6: a number schema carrying the SKU's identifier compiles, since an identifier is not in a schema's type.
  const FakeSku = S.Int.annotate({ identifier: skuIdentity })
  const withFake = Kit.byValueType(catalogKit, [
    Kit.valueType(ValueType.of(FakeSku, { dataType: "Integer" }), {
      cell: ({ value }) => value.toFixed(0),
      filters: ["Range"],
      metrics: ["Sum"],
      groupings: []
    })
  ])

  it("V6: keeps the first entry of an identity and lists the second as DuplicateIdentity", () => {
    expect(withFake.problems).toEqual([ValueTypeProblem.cases.DuplicateIdentity.make({ identity: skuIdentity })])
  })

  it("V6: refuses a field of the fake on the kit's String Sku as ValueTypeDisagrees", () => {
    const result = Metadata.fromSchema(S.Struct({ key: S.String, code: FakeSku }), withFake.valueTypes, {
      primaryKey: "key",
      titleProperty: "key"
    })
    expect(refusals(result)).toEqual([
      {
        path: ["code"],
        reason: UntypedReason.cases.ValueTypeDisagrees.make({
          identity: skuIdentity,
          declared: "String",
          found: "Integer"
        })
      }
    ])
  })

  it("T9: lists a value type with no identifier as Unidentified", () => {
    const kit = Kit.byValueType(testFloor, [Kit.valueType(ValueType.of(S.String, { dataType: "String" }))])
    expect(kit.problems).toEqual([ValueTypeProblem.cases.Unidentified.make({ dataType: "String" })])
  })

  // OPEN E6: removal lists are not checked against the column's data type. Harmless: removing an offer a column
  // never had changes nothing, and nothing can be added.
  it("E6: a removal of an offer the column never had changes nothing", () => {
    const named = TablePreview.of(itemMetadata, catalogKit)
      .columns("name")
      .column("name", { without: { metrics: ["Sum"], filters: ["Range"] } })
    const name = columnOf(named.columns, "name")
    expect([name.filters, name.metrics]).toEqual([["Facet", "Blank"], ["ExactDistinct"]])
  })

  it("reports a value type the kit has on another data type as a column problem", () => {
    const identity = O.getOrThrow(CentsType.identity)
    const pretender = ObjectType.make({
      apiName: ObjectTypeApiName.make("Pretender"),
      displayName: "Pretender",
      primaryKey: PropertyApiName.make("code"),
      titleProperty: PropertyApiName.make("code"),
      properties: {
        [PropertyApiName.make("code")]: PropertyDefinition.make({
          dataType: scalarPropertyType("String"),
          valueTypeApiName: O.some(identity)
        })
      }
    })
    const column = columnOf(Table.fromMetadata(pretender, catalogKit).columns, "code")
    expect(column.problems).toEqual([
      ColumnProblem.ValueTypeOnOtherDataType({ identity, entry: "Integer", property: "String" })
    ])
    expect(column.from.cell).toBe("DataType")
  })
})

// -----------------------------------------------------------------------------
// (d) P4: the catalog's value types in a kit, and the real StoredItem through it
// -----------------------------------------------------------------------------

describe("the catalog's kit", () => {
  const Cost = (props: CellProps<UnitCost>) => BigDecimal.format(props.value)
  const kit = Kit.byValueType(testFloor, [
    Kit.valueType(unitCostType, { cell: Cost, filters: ["Range"], metrics: ["Sum"], groupings: [] }),
    Kit.valueType(receivedDayType)
  ])

  it("has no problems (P4)", () => {
    expect(kit.problems).toEqual([])
  })

  it("derives StoredItem through the kit's own value types and resolves five named columns", () => {
    const metadata = succeeded(
      Metadata.fromSchema(StoredItem, kit.valueTypes, { primaryKey: "id", titleProperty: "name", omit: ["stocking"] })
    )
    const table = TablePreview.of(metadata, kit).columns("name", "sku", "unitCost", "firstReceivedOn", "tags")
    expect(A.map(table.columns, (column) => [column.property.name, column.label, column.from.cell])).toEqual([
      ["name", "Name", "DataType"],
      ["sku", "Sku", "DataType"],
      ["unitCost", "Unit cost", "ValueType"],
      ["firstReceivedOn", "First received on", "DataType"],
      ["tags", "Tags", "DataType"]
    ])
    expect(A.flatMap(table.columns, (column) => column.problems)).toEqual([])
  })
})

describe("F18: a value inside a list or a group of fields", () => {
  const Cost = (props: CellProps<UnitCost>) => BigDecimal.format(props.value)
  const kit = Kit.byValueType(testFloor, [
    Kit.valueType(unitCostType, { cell: Cost, filters: ["Range"], metrics: ["Sum"], groupings: [] }),
    Kit.valueType(receivedDayType)
  ])
  const metadata = succeeded(
    Metadata.fromSchema(StoredItem, kit.valueTypes, { primaryKey: "id", titleProperty: "name", omit: ["stocking"] })
  )

  it("keeps a nested value type's identity in the metadata: a vendor's unit cost is still a unit cost", () => {
    const vendors = metadata.properties.vendors.definition.dataType
    const element = vendors.type === "Array" ? O.some(vendors.elementType) : O.none()
    const unitCost = O.flatMap(element, (type) =>
      type.type === "Struct" ? A.findFirst(type.fields, (field) => field.apiName === "unitCost") : O.none()
    )
    expect(O.flatMap(unitCost, (field) => field.valueTypeApiName)).toEqual(unitCostType.identity)
  })

  it("says a column whose nested values the floor cannot draw as their own, and none for one it can", () => {
    const table = TablePreview.of(metadata, kit).columns("vendors", "tags", "dimensions")
    expect(A.map(table.columns, (column) => [column.property.name, column.problems])).toEqual([
      ["vendors", [ColumnProblem.NestedNotDrawn({ path: ["vendors", "[]"] })]],
      ["tags", []],
      ["dimensions", []]
    ])
  })
})

// -----------------------------------------------------------------------------
// (e) Lazy: a draw calls only the level that won
// -----------------------------------------------------------------------------

describe("a lazy draw", () => {
  it("never runs a value type's guard for a floor column or an override", () => {
    let guarded = 0
    let celled = 0
    const Counted = S.Int.check(
      S.makeFilter((value: number) => {
        guarded += 1
        return value >= 0
      })
    ).annotate({ identifier: "Counted" })
    const spyCell = (props: CellProps<number>) => {
      celled += 1
      return props.value
    }
    const countedType = ValueType.of(Counted, { dataType: "Integer" })
    const kit = Kit.byValueType(testFloor, [
      Kit.valueType(countedType, {
        cell: spyCell,
        filters: [],
        metrics: [],
        groupings: []
      })
    ])
    const metadata = succeeded(
      Metadata.fromSchema(S.Struct({ key: S.String, plain: S.Int, counted: Counted }), kit.valueTypes, {
        primaryKey: "key",
        titleProperty: "key"
      })
    )
    const table = TablePreview.of(metadata, kit).columns("plain", "counted")
    const sample = { key: "a", plain: 1, counted: 2 }
    columnOf(table.columns, "plain").draw(sample, reading)
    expect(guarded).toBe(0)
    const overridden = table.column("counted", { cell: ({ value }) => value })
    columnOf(overridden.columns, "counted").draw(sample, reading)
    expect(guarded).toBe(0)
    const drawn = columnOf(table.columns, "counted").draw(sample, reading)
    expect([guarded, O.isSome(cellOf(drawn))]).toEqual([1, true])
    // The cell is an element's type, never called by the draw: a cell may use hooks.
    expect(celled).toBe(0)
  })
})

// -----------------------------------------------------------------------------
// (d) A column's own format, and a format chosen over it
// -----------------------------------------------------------------------------

describe("a column's own format", () => {
  const asNumber = (format: NumberFormatType) => ValueFormat.cases.Number.make({ format })
  const unitFrom = (sibling: string) =>
    asNumber(
      NumberFormat.cases.CustomUnit.make({
        unit: PropertyOrConstant.cases.PropertyType.make({ propertyApiName: PropertyApiName.make(sibling) })
      })
    )
  const text = (drawn: Drawn): string =>
    O.match(shown(drawn), {
      onNone: () => drawn._tag,
      onSome: (element) => textOf(element)
    })
  const quantities = TablePreview.of(itemMetadata, catalogKit).columns("sku", "quantityOnHand", "reorderPoint")

  it("draws the value through it, the unit read from the row's sibling, with no cell and no problem", () => {
    const table = quantities.column("quantityOnHand", { format: unitFrom("uom") })
    const quantity = columnOf(table.columns, "quantityOnHand")
    expect([text(quantity.draw(row, reading)), quantity.from.cell, table.problems]).toEqual(["12 EA", "Property", []])
  })

  it("says absence as the column says it, whatever the format", () => {
    const table = quantities.column("reorderPoint", { format: unitFrom("uom") })
    expect(columnOf(table.columns, "reorderPoint").draw(row, reading)).toEqual(Drawn.Blank())
  })

  it("refuses a sibling that is missing or not text, naming both fields", () => {
    const missing = quantities.column("quantityOnHand", { format: unitFrom("unit") })
    const notText = quantities.column("reorderPoint", { format: unitFrom("quantityOnHand") })
    expect([missing.problems, notText.problems]).toEqual([
      [
        TableProblem.FormatRefused({
          name: "quantityOnHand",
          violation: SiblingMissing.make({
            property: PropertyApiName.make("quantityOnHand"),
            sibling: PropertyApiName.make("unit")
          })
        })
      ],
      [
        TableProblem.FormatRefused({
          name: "reorderPoint",
          violation: SiblingNotText.make({
            property: PropertyApiName.make("reorderPoint"),
            sibling: PropertyApiName.make("quantityOnHand"),
            siblingType: "Integer"
          })
        })
      ]
    ])
  })

  it("refuses an override that gives a cell and a format, and a format the data type does not admit", () => {
    const both = quantities.column("quantityOnHand", { cell: onHand, format: unitFrom("uom") })
    expect(A.map(both.problems, TableProblem.$is("CellAndFormat"))).toEqual([true])
    const words = ValueFormat.cases.Boolean.make({ valueIfTrue: "On", valueIfFalse: "Off" })
    const wrong = quantities.column("quantityOnHand", { format: words })
    expect(A.map(wrong.problems, TableProblem.$is("FormatRefused"))).toEqual([true])
  })

  it("draws a chosen format over the column's own drawing, and says a value the format cannot print with why", () => {
    const quantity = columnOf(quantities.column("quantityOnHand", { cell: onHand }).columns, "quantityOnHand")
    const ratio = asNumber(NumberFormat.cases.Ratio.make({ ratioType: "Percentage" }))
    expect(text(quantity.drawAs(row, ratio, reading))).toBe("1,200%")
    const bogus = asNumber(
      NumberFormat.cases.Currency.make({
        style: "Standard",
        currencyCode: PropertyOrConstant.cases.Constant.make({ value: "US$" })
      })
    )
    expect(quantity.drawAs(row, bogus, reading)).toEqual(Drawn.Refused({ reason: "NotACurrencyCode", text: "US$" }))
    expect(text(quantity.draw(row, reading))).toBe("12 pcs")
  })
})
