/**
 * What the compiler refuses: the judged sketch's usage and its three judges' attacks, on the real modules. Never run;
 * `bun run beep scratch check` type-checks it, and an `@ts-expect-error` whose error is gone fails that check (TS2578).
 *
 * 55 load-bearing `@ts-expect-error` lines: 47 attacks (V = soundness on values, T = on types, E = on effect, A = a
 * screen author, R = reach, F = a reviewer's finding, N = a named cell) and 8 of the usage's refusals. A line marked OPEN compiles, and beside it is why it is
 * left open and what refuses it at run time (`Table.test.ts`). A line marked HOLDS is a control that compiles.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { CalendarDay } from "@beep/schema/LocalDate"
import type { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import type { DecodedValue } from "@beep/table-schema/ValueBehavior"
import { isValue } from "@beep/table-schema/ValueBehavior"

import { Stocking } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"
import type { CellValue } from "@inventory/data-table/CellValue.rules"
import { asANumber } from "@inventory/data-table/FormatChoice.rules"
import type { CellFor, CellProps, Entry, ValueEntry } from "@inventory/data-table/Kit.rules"
import { Drawn, Kit } from "@inventory/data-table/Kit.rules"
import type { DynamicRow } from "@inventory/data-table/Metadata.rules"
import { Metadata } from "@inventory/data-table/Metadata.rules"
import type { CellReadingProps } from "@inventory/data-table/NamedCell.rules"
import { NamedCell } from "@inventory/data-table/NamedCell.rules"
import { resolve } from "@inventory/data-table/Resolve.rules"
import { Table } from "@inventory/data-table/Table.rules"
import { ValueType, ValueTypes } from "@inventory/data-table/ValueType.rules"

import type {
  Cents,
  Sku as SkuValue
} from "../../../../../packages/foundation/ui-system/data-table/test/Table.fixture.ts"
import {
  CentsType,
  ItemRow,
  Sku,
  SkuType,
  Text,
  Whole,
  catalogKit,
  floor,
  testFloor
} from "../../../../../packages/foundation/ui-system/data-table/test/Table.fixture.ts"
import { $I } from "../../internal/identity.ts"
import { catalogValueTypes } from "../../kit/CatalogValueTypes.data.ts"
import { experimentKit } from "../../kit/ExperimentKit.data.ts"

// Only declared: they exist for the checker, and the attacks below read them inside a function nobody calls.
declare const metadata: Metadata<ItemRow>
declare const kit: Kit
declare const wide: Entry<unknown, PropertyTypeKind>
declare const intEntry: Entry<number, "Integer">
declare const skuOnly: Metadata<{ readonly sku: SkuValue }>
declare const someKind: "String" | "Date"
declare const tableOfSku: Table<ItemRow, readonly ["sku"]>
declare const dynamic: Metadata<DynamicRow>
declare const catalogMetadata: Metadata<StoredItem>
const cellKit = Kit.withCells(experimentKit, {
  Whole: NamedCell.of(S.Int, Whole),
  DayText: NamedCell.of(CalendarDay, (props: CellProps<CalendarDay>) => props.value),
  SkuOnly: NamedCell.of(Sku, (props) => props.value)
})
declare const namesAsList: A.NonEmptyReadonlyArray<"sku" | "name">

/**
 * The attacks, each under its probe's name. Returns every value so none is an unused local, whose own error would
 * satisfy an `@ts-expect-error` by accident.
 *
 * @category type-level
 */
export const attacks = () => {
  const itemMetadata = Metadata.fromSchema(ItemRow, catalogKit.valueTypes, {
    primaryKey: "id",
    titleProperty: "name",
    omit: ["stocking"]
  })

  // --- The usage's refusals ----------------------------------------------------------------------------------------

  // @ts-expect-error missingTag: a kit missing a data type (`Long` is not handled)
  const missingTag = Kit.byDataType({
    Boolean: floor.Boolean,
    Byte: floor.Byte,
    Short: floor.Short,
    Integer: floor.Integer,
    Float: floor.Float,
    Double: floor.Double,
    Decimal: floor.Decimal,
    String: floor.String,
    Date: floor.Date,
    Timestamp: floor.Timestamp,
    Array: floor.Array,
    Struct: floor.Struct
  })

  const sumOfText = Kit.byDataType({
    ...floor,
    // @ts-expect-error sumOfText: a metric text cannot have, a sum of strings
    String: { cell: Text, filters: ["Facet"], metrics: ["Sum"], groupings: ["Exact"] }
  })

  // Adapted: slice 1 has no text input, so the input a number cannot have is `Contains` (an array's).
  const textFilterOnNumber = Kit.byDataType({
    ...floor,
    // @ts-expect-error textFilterOnNumber: a filter input a number cannot have, `Contains` on an integer
    Integer: { cell: Whole, filters: ["Contains"], metrics: ["Sum"], groupings: ["Exact"] }
  })

  const centsAsText = Kit.valueType(CentsType, {
    // @ts-expect-error centsAsText: a value type's cell must take the schema's own type, `Cents`
    cell: Text,
    filters: [],
    metrics: [],
    groupings: []
  })

  const skuWithSum = Kit.valueType(SkuType, {
    cell: Text,
    filters: [],
    // @ts-expect-error skuWithSum: a value type's offers are bounded by its own data type, and a SKU rests on String
    metrics: ["Sum"],
    groupings: []
  })

  const optionalAsPresent = Result.map(itemMetadata, (m) =>
    Table.of(m, cellKit)
      .columns("reorderPoint")
      // @ts-expect-error optionalAsPresent: an optional key's cell gets a number when there is one, so a text cell is refused
      .column("reorderPoint", { cell: "Code" })
  )

  const omittedKey = Metadata.fromSchema(ItemRow, catalogKit.valueTypes, {
    // @ts-expect-error omittedKey: a field left out by name cannot be the primary key
    primaryKey: "stocking",
    titleProperty: "name",
    omit: ["stocking"]
  })

  // Adapted: R7 below is the usage's notARow on fromSchema; this one is the same refusal on a paged query's row.
  const notARow = Metadata.fromQuery(
    // @ts-expect-error notARow: a query whose row is not a struct of named fields is not a table's source
    { definition: { paged: true, success: S.Array(S.String) } },
    ValueTypes.empty,
    { primaryKey: "length", titleProperty: "length" }
  )

  // --- Cross-row metadata ------------------------------------------------------------------------------------------

  // @ts-expect-error V1/T1/E1: one row's metadata is never another row's, even one whose fields it has (invariant)
  const v1: Metadata<{ readonly sku: SkuValue }> = metadata
  // @ts-expect-error V1b: nor the other way round, a row of fewer fields standing in for a wider one
  const v1b: Metadata<ItemRow> = skuOnly

  // --- Optional keys -----------------------------------------------------------------------------------------------

  // HOLDS V2/T2/E2: an optional key's cell gets a number only when the row has one; an absent one draws Blank.
  const v2 = Table.of(metadata, cellKit).columns("reorderPoint").column("reorderPoint", { cell: "Whole" })
  // @ts-expect-error V2b: the accessor admits absence: it gives Option<number>, never a bare number
  const v2b = (row: ItemRow): number => metadata.property("reorderPoint").get(row)

  // --- Offers an override or an entry cannot have ------------------------------------------------------------------

  const v3 = Table.of(metadata, kit)
    .columns("name")
    // @ts-expect-error V3/A4/R5: an override can only remove offers; it cannot add a sum to a name
    .column("name", { metrics: ["Sum"], groupings: ["Exact"], filters: ["Range"] })

  // OPEN E6: removal lists are not checked against the column's data type. Harmless: removing an offer a column never
  // had changes nothing, and nothing can be added (run: Table.test.ts, "E6").
  const e6 = Table.of(metadata, kit)
    .columns("name")
    .column("name", { without: { metrics: ["Sum"], filters: ["Range"] } })

  // @ts-expect-error V4/E15: a ValueEntry cannot be written by hand (a #private brand); only Kit.valueType makes one
  const v4: ValueEntry = { type: SkuType, draw: () => Drawn.Blank(), offers: O.none() }

  // @ts-expect-error T7/E10: a widened entry offering Sum cannot stand in for the String floor
  const t7 = Kit.byDataType({ ...floor, String: wide })

  // @ts-expect-error V12/E9: an Integer entry is not a String entry
  const v12: Entry<string, "String"> = intEntry

  // --- Value types -------------------------------------------------------------------------------------------------

  // @ts-expect-error V5/T5/E3: a SKU cannot rest on Date (DecodedValue["Date"] is the branded CalendarDay); usage's skuAsDay
  const v5 = ValueType.of(Sku, { dataType: "Date" })

  // @ts-expect-error A5: a SKU cannot rest on Integer
  const a5 = ValueType.of(Sku, { dataType: "Integer" })

  // @ts-expect-error F1a: a value type rests on one data type, never a union of two
  const f1a = ValueType.of(Sku, { dataType: someKind })

  // F1b: a value type may be upcast to a wider data type (its fields are read-only, so the checker allows it)...
  const widened: ValueType<SkuValue, PropertyTypeKind> = SkuType
  // @ts-expect-error F1b: ...but no entry can be given to it, so its offers are never bounded by every policy row
  const f1b = Kit.valueType(widened, { cell: Text, filters: ["Range", "Contains"], metrics: ["Sum"], groupings: [] })

  // OPEN V6/T4/E4: a number schema carrying the SKU's identifier compiles, since an identifier is not in a schema's
  // type. At run time it cannot take over the SKU column: the kit keeps the first value type of an identity and lists
  // the second as DuplicateIdentity in kit.problems, and the adapter refuses a field of it as ValueTypeDisagrees
  // (run: Table.test.ts, "V6").
  const FakeSku = S.Int.annotate({ identifier: O.getOrThrow(SkuType.identity) })
  const v6 = Kit.byValueType(catalogKit, [
    Kit.valueType(ValueType.of(FakeSku, { dataType: "Integer" }), {
      cell: ({ value }) => value.toFixed(0),
      filters: ["Range"],
      metrics: ["Sum"],
      groupings: []
    })
  ])

  // OPEN V7: a guard table written by hand may be too loose for its type (P.isNumber for Integer): TypeScript cannot
  // tell an integer from a double. Nothing builds one: the kit and cellValue read isValue, whose every scalar guard is
  // S.is of the port's own codec (held by core.test.ts).
  const v7: { readonly [T in PropertyTypeKind]: P.Refinement<unknown, DecodedValue[T]> } = {
    ...isValue,
    Integer: P.isNumber
  }

  const v9 = Kit.valueType(SkuType, {
    // @ts-expect-error V9/T6: a value type's cell must take its own schema's type, not a number
    cell: ({ value }: CellProps<number>) => value,
    filters: [],
    metrics: [],
    groupings: []
  })

  // OPEN T9: a schema with no identifier compiles as a value type; the kit lists it as Unidentified in kit.problems,
  // and it never matches a property (run: Table.test.ts, "T9").
  const t9 = Kit.byValueType(testFloor, [Kit.valueType(ValueType.of(S.String, { dataType: "String" }))])

  // @ts-expect-error T11: S.Unknown is not a timestamp
  const t11 = ValueType.of(S.Unknown, { dataType: "Timestamp" })
  // @ts-expect-error T11b/E14: S.Any is refused on any data type (usage's anyAsTimestamp is the same refusal)
  const t11b = ValueType.of(S.Any, { dataType: "Struct" })
  // @ts-expect-error T11c: S.Any is refused even under the SKU's identifier
  const t11c = ValueType.of(S.Any.annotate({ identifier: "Sku" }), { dataType: "String" })

  // @ts-expect-error E5: a ValueType cannot be written by hand with a lying schema (a #private brand)
  const e5: ValueType<number, "Integer"> = { identity: O.none(), dataType: "Integer", schema: S.Int, format: O.none() }

  const v14 = Kit.valueType(SkuType, {
    // @ts-expect-error V14: the value type's cell receives a Sku, which has no `anything`
    cell: ({ value }) => value.anything,
    filters: [],
    metrics: [],
    groupings: []
  })
  // @ts-expect-error V14b: the value type's schema is a schema of Sku, not a number
  const v14b: number = SkuType.schema

  // HOLDS E13: a value type's cell of the right schema
  const e13 = Kit.valueType(CentsType, {
    cell: ({ value }: CellProps<Cents>) => value,
    filters: [],
    metrics: ["Sum"],
    groupings: []
  })

  // HOLDS R2: a tagged union of Opaque classes may be named a Struct value type (AdmittedValue["Struct"] is object).
  const r2 = ValueType.of(Stocking, { dataType: "Struct" })

  // --- Forged metadata and kits ------------------------------------------------------------------------------------

  // @ts-expect-error V8/E11: metadata cannot be written by hand (a #private brand), so no forged property reaches resolve
  const v8: Metadata<ItemRow> = { objectType: metadata.objectType, properties: metadata.properties, ordered: [] }

  // @ts-expect-error V13/E15: a kit cannot be written by hand with a HashMap of forged entries (a #private brand)
  const v13: Kit = {
    byDataType: testFloor.byDataType,
    byValueType: HashMap.empty(),
    valueTypes: ValueTypes.empty,
    problems: []
  }

  // --- The adapter's input -----------------------------------------------------------------------------------------

  class AdapterRow extends S.Opaque<AdapterRow, { readonly brand: unique symbol }>()(
    S.Struct({ sku: Sku, qty: S.Int }).pipe(
      $I.annotate("AdapterRow", { description: "A row of named fields used in the static adapter checks" })
    )
  ) {}
  const v10 =
    Metadata.fromSchema<// @ts-expect-error V10: the adapter's type argument is a schema, never a row type declared beside it
    { readonly sku: unknown; readonly ghost: number }>(AdapterRow, ValueTypes.empty, {
      primaryKey: "sku",
      titleProperty: "sku"
    })

  const r7 = Metadata.fromSchema(
    // @ts-expect-error R7: a schema that is not a struct has no fields, so it is not a row (usage's notARow)
    S.Array(S.String),
    ValueTypes.empty,
    { primaryKey: "length", titleProperty: "length" }
  )

  const v11 = Metadata.fromSpec({
    apiName: "Spec",
    primaryKey: "s",
    titleProperty: "s",
    // @ts-expect-error V11: a spec property is a scalar; a struct needs a schema that says its fields
    properties: { s: { dataType: "Struct", presence: "Required" } }
  })

  // --- Columns -----------------------------------------------------------------------------------------------------

  const a1 = Result.map(itemMetadata, (m) =>
    // @ts-expect-error A1: an unknown column; the error lists the row's real names (usage's unknownColumn)
    Table.of(m, catalogKit).columns("sku", "quantity")
  )

  // @ts-expect-error V15/T13/E12: a column named twice, "sku is named twice" (usage's twice)
  const v15 = Table.of(metadata, kit).columns("sku", "sku")

  // @ts-expect-error V16/T14: a table with no columns (usage's noColumns)
  const v16 = Table.of(metadata, kit).columns()

  // @ts-expect-error F4: names spread from a list the checker cannot count, whose repeats it cannot see
  const f4 = Table.of(metadata, kit).columns(...namesAsList)

  // @ts-expect-error F8: a table of some columns never stands in for a table of others, whose override would miss
  const f8: Table<ItemRow, readonly ["name"]> = tableOfSku

  // @ts-expect-error A3: an override whose cell takes text, on a column of cents (usage's wrongOverride)
  const a3 = Table.of(metadata, cellKit).columns("unitCost").column("unitCost", { cell: "Code" })

  // @ts-expect-error T8: an optional Option field's cell gets a Day, not a number
  const t8 = Table.of(metadata, cellKit).columns("firstReceivedOn").column("firstReceivedOn", { cell: "Whole" })

  // --- Run-time values ---------------------------------------------------------------------------------------------

  class IntegerWithText extends S.Opaque<IntegerWithText, { readonly brand: unique symbol }>()(
    S.TaggedStruct("Integer", { value: S.String }).pipe(
      $I.annotate("IntegerWithText", { description: "An integer case supplied as text" })
    )
  ) {}

  // @ts-expect-error T12/E7: a run-time value is a correlated union: an Integer cannot hold a string
  const t12: CellValue = IntegerWithText.make({ value: "3845" })

  // OPEN T12b: a run-time row's values are raw (`unknown`), so any value compiles. Nothing trusts it: every floor cell
  // is drawn through its data type's guard and every value type's cell through its schema's S.is, and a value of the
  // wrong type draws as Mismatch (run: Table.test.ts, "a run-time table").
  const t12b: DynamicRow = { quantity: S.TaggedStruct("String", { value: S.String }).make({ value: "not a number" }) }

  // @ts-expect-error E8: a run-time column's override cell receives `unknown`, so it must check before reading
  const e8 = resolve(catalogKit, dynamic, "quantity", { cell: ({ value }) => value.toFixed(0) })

  // --- The floor ---------------------------------------------------------------------------------------------------

  // @ts-expect-error A2: a floor key typo is caught ("Did you mean to write 'Timestamp'?")
  const a2 = Kit.byDataType({ ...floor, Timestmap: floor.Timestamp })

  // --- The real row (reach) ----------------------------------------------------------------------------------------

  // HOLDS R3: the real Opaque StoredItem derives with stocking omitted and can name its timestamp and text cells.
  const r3 = Result.map(
    Metadata.fromSchema(StoredItem, catalogValueTypes, { primaryKey: "id", titleProperty: "name", omit: ["stocking"] }),
    (m) =>
      Table.of(m, experimentKit)
        .columns("sku", "unitCost", "firstReceivedOn", "createdAt")
        .column("sku", { cell: "Code" })
        .column("createdAt", { cell: "AddedBy" })
  )
  const r4 = Result.map(
    Metadata.fromSchema(StoredItem, catalogValueTypes, { primaryKey: "id", titleProperty: "name", omit: ["stocking"] }),
    // @ts-expect-error R4: on the real row, a name left out by name is no longer a column
    (m) => Table.of(m, catalogKit).columns("sku", "stocking")
  )

  // HOLDS: a spec's row type is read from its data types; an optional Date is an Option of Day.
  const stock = Table.of(
    Metadata.fromSpec({
      apiName: "StockCount",
      primaryKey: "bin",
      titleProperty: "bin",
      properties: {
        bin: { dataType: "String", presence: "Required" },
        counted: { dataType: "Integer", presence: "Required" },
        countedOn: { dataType: "Date", presence: "Optional" }
      }
    }),
    cellKit
  )
    .columns("bin", "counted", "countedOn")
    .column("countedOn", { cell: "DayText" })

  // --- Named cells -------------------------------------------------------------------------------------------------

  // The experiment kit's names, as the compiler reads them: each name and the value its cell draws.
  type ExperimentCells = (typeof experimentKit)["~cells"]

  // HOLDS N0: a name is offered where every value its column holds is one its cell draws
  const n0: ReadonlyArray<CellFor<ExperimentCells, string>> = ["Code"]
  const n0b: CellFor<ExperimentCells, ReadonlyArray<Vendor>> = "VendorNames"
  const n0c: CellFor<ExperimentCells, ReadonlyArray<string>> = "CommaList"

  // @ts-expect-error N1: a name the kit has not registered
  const n1: CellFor<ExperimentCells, string> = "Cod"

  // @ts-expect-error N2: CommaList draws a list of texts, never Vendors' list of vendors
  const n2: CellFor<ExperimentCells, ReadonlyArray<Vendor>> = "CommaList"

  // @ts-expect-error N3: Code draws a text, never a number
  const n3: CellFor<ExperimentCells, number> = "Code"

  // @ts-expect-error N4: a kit with no cells offers no name
  const n4: CellFor<(typeof catalogKit)["~cells"], string> = "Code"

  // HOLDS N5: a kit with cells is still a Kit (its names are covariant), so a table takes it
  const n5: Kit = experimentKit

  // @ts-expect-error N6: a named cell's value type is checked against its cell where it is registered
  const n6 = NamedCell.of(S.Finite, Text)

  const n7 = NamedCell.reading(
    { by: S.String },
    S.String,
    // @ts-expect-error N7: a reading cell receives the fields it declares, typed, and no other
    (props: CellReadingProps<string, { readonly who: string }>) => props.fields.who
  )

  const { schema, isValue: isText, reads, element, words } = NamedCell.of(S.String, Text)
  // @ts-expect-error N8: a named cell cannot be written by hand (a #private brand), so its guard is always its schema's
  const n8: NamedCell<string> = { schema, isValue: isText, reads, element, words }

  const named = Table.of(catalogMetadata, cellKit).columns("name", "sku", "vendors")
  // @ts-expect-error N9: a builder rejects an unknown registry name at the real call
  const n9 = named.column("sku", { cell: "Cod" })
  // @ts-expect-error N10: a builder rejects a list-of-text cell on the Vendors column
  const n10 = named.column("vendors", { cell: "CommaList" })
  // @ts-expect-error N11: even a fitting named cell cannot be used beside a format
  const n11 = named.column("sku", { cell: "Code", format: asANumber })
  // @ts-expect-error N12: an opening cannot name a column left out by the builder
  const n12 = named.opening({ quickFacets: ["category"] })
  // @ts-expect-error N13: sort keys are checked before they are branded by the definition
  const n13 = named.opening({ order: [{ property: "category", direction: "Asc" }] })
  // @ts-expect-error N14: a plain string column cannot use the branded SKU's cell
  const n14 = named.column("name", { cell: "SkuOnly" })

  return {
    n0,
    n0b,
    n0c,
    n1,
    n2,
    n3,
    n4,
    n5,
    n6,
    n7,
    n8,
    n9,
    n10,
    n11,
    n12,
    n13,
    n14,
    missingTag,
    sumOfText,
    textFilterOnNumber,
    centsAsText,
    skuWithSum,
    optionalAsPresent,
    omittedKey,
    notARow,
    v1,
    v1b,
    v2,
    v2b,
    v3,
    e6,
    v4,
    t7,
    v12,
    v5,
    a5,
    f1a,
    widened,
    f1b,
    v6,
    v7,
    v9,
    t9,
    t11,
    t11b,
    t11c,
    e5,
    v14,
    v14b,
    e13,
    r2,
    v8,
    v13,
    v10,
    r7,
    v11,
    a1,
    v15,
    v16,
    f4,
    f8,
    a3,
    t8,
    t12,
    t12b,
    e8,
    a2,
    r3,
    r4,
    stock
  }
}
