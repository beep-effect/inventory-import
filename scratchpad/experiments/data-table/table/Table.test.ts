import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type { ReactElement } from "react"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"

import { ObjectTypeApiName, PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { ObjectType } from "../core/ObjectType/ObjectType.model.ts"
import { scalarPropertyType } from "../core/Property/Property.behavior.ts"
import { PropertyDefinition } from "../core/Property/Property.model.ts"
import { receivedDayType, unitCostType } from "../kit/CatalogValueTypes.data.ts"
import { cellValue } from "./CellValue.ts"
import type { CellProps, Drawn } from "./Kit.ts"
import { Kit } from "./Kit.ts"
import { Metadata } from "./Metadata.ts"
import { filterInputsFor } from "./Offers.ts"
import type { ResolvedColumn } from "./Resolve.ts"
import { Table } from "./Table.ts"
import { catalogKit, CentsType, ItemRow, Money, SkuType, Text, testFloor } from "./Table.fixture.ts"
import type { UntypedField } from "./UntypedField.schema.ts"
import { ValueType } from "./ValueType.ts"

// -----------------------------------------------------------------------------
// What a test reads of a drawn cell
// -----------------------------------------------------------------------------

const succeeded = <A>(result: Result.Result<A, A.NonEmptyReadonlyArray<UntypedField>>): A => Result.getOrThrow(result)

const refusals = <A>(
  result: Result.Result<A, A.NonEmptyReadonlyArray<UntypedField>>
): ReadonlyArray<{ readonly path: ReadonlyArray<string>; readonly reason: unknown }> =>
  O.getOrElse(Result.getFailure(result), (): ReadonlyArray<UntypedField> => [])

const shown = (drawn: Drawn): O.Option<ReactElement> => (drawn._tag === "Shown" ? O.some(drawn.element) : O.none())

/** The value a drawn cell received, read from its element's props. */
const received = (drawn: Drawn): O.Option<unknown> =>
  O.flatMap(shown(drawn), (element) =>
    P.hasProperty(element.props, "value") ? O.some(element.props.value) : O.none()
  )

/** The component a drawn cell's element will render. */
const cellOf = (drawn: Drawn): O.Option<unknown> => O.map(shown(drawn), (element) => element.type)

const skuIdentity = O.getOrThrow(SkuType.identity)

const columnOf = <Row>(columns: ReadonlyArray<ResolvedColumn<Row>>, name: string): ResolvedColumn<Row> =>
  O.getOrThrow(A.findFirst(columns, (column) => column.property.name === name))

// -----------------------------------------------------------------------------
// (a) Resolution at each level, on a known row
// -----------------------------------------------------------------------------

const itemMetadata = succeeded(
  Metadata.fromSchema(ItemRow, catalogKit.valueTypes, { primaryKey: "id", titleProperty: "name", omit: ["stocking"] })
)

const row = O.getOrThrow(S.decodeOption(ItemRow)({
  id: "item-1",
  sku: "ABC-1234",
  name: "Hex bolt",
  category: "Components",
  uom: "EA",
  quantityOnHand: 12,
  unitCost: 1299,
  updatedAt: "2026-11-30T09:00:00Z",
  stocking: { _tag: "Retired", reason: "Superseded" }
}))

const onHand = (props: CellProps<number>) => `${props.value} pcs`

const items = Table.of(itemMetadata, catalogKit)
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
    expect(cellOf(name.draw(row))).toEqual(O.some(Text))
    expect(received(name.draw(row))).toEqual(O.some("Hex bolt"))
    expect([name.filters, name.metrics, name.groupings]).toEqual([["Facet", "Blank"], ["ExactDistinct"], ["Exact"]])
  })

  it("draws a value-type column with its own cell, which receives Cents", () => {
    const unitCost = columnOf(items.columns, "unitCost")
    expect(unitCost.from).toEqual({ cell: "ValueType", offers: "ValueType" })
    expect(cellOf(unitCost.draw(row))).toEqual(O.some(Money))
    expect(received(unitCost.draw(row))).toEqual(O.some(1299))
    expect([unitCost.filters, unitCost.metrics, unitCost.groupings]).toEqual([["Range"], ["Sum", "Avg"], []])
  })

  it("draws an override's cell with the present value, relabelled, its offers removed", () => {
    const quantity = columnOf(items.columns, "quantityOnHand")
    expect(quantity.from).toEqual({ cell: "Property", offers: "Property" })
    expect(quantity.label).toBe("On hand")
    expect(cellOf(quantity.draw(row))).toEqual(O.some(onHand))
    expect(received(quantity.draw(row))).toEqual(O.some(12))
    expect(quantity.metrics).toEqual(["Sum", "Min", "Max"])
  })

  it("draws an absent optional key and an absent Option as Blank", () => {
    expect(columnOf(items.columns, "reorderPoint").draw(row)).toEqual({ _tag: "Blank" })
    expect(columnOf(items.columns, "firstReceivedOn").draw(row)).toEqual({ _tag: "Blank" })
    expect(columnOf(items.columns, "firstReceivedOn").label).toBe("First received on")
  })

  it("draws a value type known without an entry with the floor's cell, through its schema's guard", () => {
    const sku = columnOf(items.columns, "sku")
    expect(sku.property.definition.valueTypeApiName).toEqual(SkuType.identity)
    expect(sku.from).toEqual({ cell: "DataType", offers: "DataType" })
    expect(cellOf(sku.draw(row))).toEqual(O.some(Text))
  })

  it("offers each data type the inputs whose every leaf its policy row allows", () => {
    expect([filterInputsFor("Boolean"), filterInputsFor("Array"), filterInputsFor("Struct")]).toEqual([
      ["Facet", "Toggle", "Blank"],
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
    expect(received(columnOf(preview.columns, "sku").draw(raw))).toEqual(O.some("ABC-1234"))
    expect(columnOf(preview.columns, "quantity").draw(raw)).toEqual({ _tag: "Mismatch", expected: "Integer" })
  })

  it("refuses a raw value the value type's schema refuses, named by the value type", () => {
    expect(columnOf(preview.columns, "sku").draw({ sku: "abc" })).toEqual({ _tag: "Mismatch", expected: skuIdentity })
  })

  it("reads a raw value by its data type, or None", () => {
    expect(cellValue(quantity, "12 pcs")).toEqual(O.none())
    expect(cellValue(quantity, 12)).toEqual(O.some({ _tag: "Integer", value: 12 }))
    expect(cellValue(12)(quantity)).toEqual(O.some({ _tag: "Integer", value: 12 }))
  })
})

// -----------------------------------------------------------------------------
// (c) The attacks the compiler cannot refuse, refused at run time
// -----------------------------------------------------------------------------

describe("what only the run time refuses", () => {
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
    expect(withFake.problems).toEqual([{ _tag: "DuplicateIdentity", identity: skuIdentity }])
  })

  it("V6: refuses a field of the fake on the kit's String Sku as ValueTypeDisagrees", () => {
    const result = Metadata.fromSchema(S.Struct({ key: S.String, code: FakeSku }), withFake.valueTypes, {
      primaryKey: "key",
      titleProperty: "key"
    })
    expect(refusals(result)).toEqual([
      {
        path: ["code"],
        reason: { _tag: "ValueTypeDisagrees", identity: skuIdentity, declared: "String", found: "Integer" }
      }
    ])
  })

  it("T9: lists a value type with no identifier as Unidentified", () => {
    const kit = Kit.byValueType(testFloor, [Kit.valueType(ValueType.of(S.String, { dataType: "String" }))])
    expect(kit.problems).toEqual([{ _tag: "Unidentified", dataType: "String" }])
  })

  // OPEN E6: removal lists are not checked against the column's data type. Harmless: removing an offer a column
  // never had changes nothing, and nothing can be added.
  it("E6: a removal of an offer the column never had changes nothing", () => {
    const named = Table.of(itemMetadata, catalogKit)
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
      { _tag: "ValueTypeOnOtherDataType", identity, entry: "Integer", property: "String" }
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
    const table = Table.of(metadata, kit).columns("name", "sku", "unitCost", "firstReceivedOn", "tags")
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
    const table = Table.of(metadata, kit).columns("plain", "counted")
    const sample = { key: "a", plain: 1, counted: 2 }
    columnOf(table.columns, "plain").draw(sample)
    expect(guarded).toBe(0)
    const overridden = table.column("counted", { cell: ({ value }) => value })
    columnOf(overridden.columns, "counted").draw(sample)
    expect(guarded).toBe(0)
    const drawn = columnOf(table.columns, "counted").draw(sample)
    expect([guarded, O.isSome(cellOf(drawn))]).toEqual([1, true])
    // The cell is an element's type, never called by the draw: a cell may use hooks.
    expect(celled).toBe(0)
  })
})
