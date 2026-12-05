/**
 * The "Every type" tab's table: a row with one field of each of the thirteen data types, derived through
 * `Metadata.fromSchema` (Byte, Short and Float through value types, as no schema of their own names them), and 40
 * generated rows, most fields blank on some rows. It shows each type's cell, quick filter and filter menu operators
 * in the same frame as the items table.
 *
 * @packageDocumentation
 */
import * as Num from "effect/Number";
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { itemsAround } from "./DataTable.data.tsx"
import { CalendarDay } from "@beep/schema/LocalDate"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { Affix, PropertyOrConstant } from "@beep/table-schema/ValueFormat"
import { $I } from "./internal/identity.ts"
import { floorKit } from "@inventory/data-table/FloorKit.data"
import { FlagWords, FormatParameters } from "@beep/table-schema/FormatChoice"
import { Kit } from "@inventory/data-table/Kit.rules"
import { Metadata } from "@inventory/data-table/Metadata.rules"
import type { CodeWords } from "@inventory/data-table/Order.rules"
import { codeWordsOf } from "@inventory/data-table/Order.rules"
import type { SearchColumn } from "@inventory/data-table/Search.rules"
import { searchColumnsOf } from "@inventory/data-table/Search.rules"
import { Table, withDefinition } from "@inventory/data-table/Table.rules"
import { annotateOptionalColumn, ColumnAnnotation, tableAnnotationFor } from "@beep/table-schema/TableAnnotations"
import { ColumnOpening, TableOpening } from "@beep/table-schema/TableDefinition"
import { layoutOf } from "@inventory/data-table/TableOpening.rules"
import { ValueType } from "@inventory/data-table/ValueType.rules"

const ByteValue = S.Int.check(S.isBetween({ minimum: -128, maximum: 127 })).pipe(
  $I.annotate("EveryTypeByte", { description: "A whole number from -128 to 127" })
)
const ShortValue = S.Int.check(S.isBetween({ minimum: -32768, maximum: 32767 })).pipe(
  $I.annotate("EveryTypeShort", { description: "A whole number from -32768 to 32767" })
)
const FloatValue = S.Finite.pipe($I.annotate("EveryTypeFloat", { description: "A number held in single precision" }))

/**
 * The Struct column's value: a width and its unit.
 *
 * @category data
 */
export class Size extends S.Opaque<Size, { readonly brand: unique symbol }>()(
  S.Struct({
    width: S.Finite.pipe(S.annotateKey({ description: "How wide, in the unit" })),
    unit: S.String.pipe(S.annotateKey({ description: "The unit it is measured in" }))
  }).pipe($I.annotate("EveryTypeSize", { description: "A width and its unit" }))
) {}

/**
 * Companion namespace for {@link Size}.
 *
 * @category type-level
 */
export declare namespace Size {
  /**
   * Encoded form of {@link Size}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly width: number
    readonly unit: string
  }
}

const constant = (value: string) => O.some(PropertyOrConstant.cases.Constant.make({ value }))

// Every parametric rule each column's policy row admits, declared on it, so each type reaches all its formats (decision
// thirteen-types-every-format-and-metric): a yes or no's words; on every number a currency, a custom and a standard
// unit, an affix and a duration, and on the four whole types labels too (labels key whole numbers only); on days and
// instants a pattern, and on instants a zone.
const numberParameters = {
  currency: constant("EUR"),
  unit: constant("pcs"),
  standardUnit: constant("kilogram"),
  affix: O.some(Affix.make({ prefix: constant("#") })),
  duration: O.some("Milliseconds" as const)
}
const wholeParameters = FormatParameters.make({
  ...numberParameters,
  labels: O.some({ "-128": "Lowest", "0": "Zero", "127": "Highest", "-91": "Low" })
})
const fractionalParameters = FormatParameters.make(numberParameters)

const everyTypeFormats = {
  flag: FormatParameters.make({ flagWords: O.some(FlagWords.make({ valueIfTrue: "On", valueIfFalse: "Off" })) }),
  byte: wholeParameters,
  short: wholeParameters,
  integer: wholeParameters,
  long: wholeParameters,
  float: fractionalParameters,
  double: fractionalParameters,
  decimal: fractionalParameters,
  day: FormatParameters.make({ patterns: ["dd/MM/yyyy"] }),
  instant: FormatParameters.make({ patterns: ["yyyy-MM-dd HH:mm"], zone: constant("Asia/Tokyo") })
}

const everyTypeOrder = [
  "name", "flag", "byte", "short", "integer", "long", "float", "double", "decimal", "day", "instant", "tags", "size"
] as const
const everyTypeOpening = {
  quickFacets: ["flag"], rangeFilters: ["integer", "decimal", "day"], alwaysShown: ["name"]
} as const

const everyTypeColumn = (
  title: string,
  opening: NonNullable<Parameters<typeof ColumnOpening.make>[0]> = {},
  parameters = FormatParameters.make({})
) => ({
  title,
  description: `A ${title} column`,
  dataTableColumn: ColumnAnnotation.make({
    opening: ColumnOpening.make({ width: O.some(140), ...opening }),
    parameters
  })
})

const everyTypeFields = S.Struct({
  id: S.String.pipe(S.annotateKey({ description: "The row's key" })),
  name: S.String.pipe(S.annotateKey(everyTypeColumn("String", { pin: "Start", listed: true }))),
  flag: S.Boolean.pipe(annotateOptionalColumn(everyTypeColumn("Boolean", { listed: true }, everyTypeFormats.flag))),
  byte: ByteValue.pipe(annotateOptionalColumn(everyTypeColumn("Byte", { listed: true }, everyTypeFormats.byte))),
  short: ShortValue.pipe(annotateOptionalColumn(everyTypeColumn("Short", {}, everyTypeFormats.short))),
  integer: S.Int.pipe(annotateOptionalColumn(everyTypeColumn("Integer", {}, everyTypeFormats.integer))),
  long: S.BigInt.pipe(annotateOptionalColumn(everyTypeColumn("Long", { width: O.some(170) }, everyTypeFormats.long))),
  float: FloatValue.pipe(annotateOptionalColumn(everyTypeColumn("Float", {}, everyTypeFormats.float))),
  double: S.Finite.pipe(annotateOptionalColumn(everyTypeColumn("Double", {}, everyTypeFormats.double))),
  decimal: S.BigDecimal.pipe(annotateOptionalColumn(everyTypeColumn("Decimal", {}, everyTypeFormats.decimal))),
  day: CalendarDay.pipe(annotateOptionalColumn(everyTypeColumn("Date", { listed: true }, everyTypeFormats.day))),
  instant: S.DateTimeUtcFromString.pipe(
    annotateOptionalColumn(everyTypeColumn("Timestamp", { width: O.some(200) }, everyTypeFormats.instant))
  ),
  tags: S.Array(S.String).pipe(S.annotateKey(everyTypeColumn("Array", { listed: true }))),
  size: Size.pipe(annotateOptionalColumn(everyTypeColumn("Struct")))
})

/**
 * The row: one field of each data type, every field but the key, the name and the tags blank on some rows.
 *
 * @category data
 */
export class EveryTypeRow extends S.Opaque<EveryTypeRow, { readonly brand: unique symbol }>()(
  everyTypeFields.pipe($I.annotate("EveryTypeRow", {
    description: "A row with one field of each data type",
    dataTable: tableAnnotationFor(everyTypeFields)({
      columns: everyTypeOrder,
      opening: TableOpening.make({
        quickFacets: A.map(everyTypeOpening.quickFacets, (name) => PropertyApiName.make(name)),
        rangeFilters: A.map(everyTypeOpening.rangeFilters, (name) => PropertyApiName.make(name)),
        alwaysShown: A.map(everyTypeOpening.alwaysShown, (name) => PropertyApiName.make(name))
      })
    })
  }))
) {}

/**
 * Companion namespace for {@link EveryTypeRow}.
 *
 * @category type-level
 */
export declare namespace EveryTypeRow {
  /**
   * Encoded form of {@link EveryTypeRow}: each blank field left out, the Date and Timestamp as text.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly id: string
    readonly name: string
    readonly flag?: boolean
    readonly byte?: number
    readonly short?: number
    readonly integer?: number
    readonly long?: bigint
    readonly float?: number
    readonly double?: number
    readonly decimal?: BigDecimal.BigDecimal
    readonly day?: string
    readonly instant?: string
    readonly tags: ReadonlyArray<string>
    readonly size?: Size.Encoded
  }
}

/**
 * The floor made to know the three data types no schema names.
 *
 * @category data
 */
export const everyTypeKit = Kit.byValueType(floorKit, [
  Kit.valueType(ValueType.of(ByteValue, { dataType: "Byte" })),
  Kit.valueType(ValueType.of(ShortValue, { dataType: "Short" })),
  Kit.valueType(ValueType.of(FloatValue, { dataType: "Float" }))
])

const tagPool = ["fragile", "heavy", "hazmat", "cold"] as const
const units = ["mm", "cm", "in"] as const

// Row `at`, generated: each field blank on its own rhythm, so every column has blanks on different rows.
const generated = (at: number): EveryTypeRow.Encoded => {
  const blank = (every: number) => at % every === every - 1
  const two = (n: number) => `${n < 10 ? "0" : ""}${n}`
  return {
    id: `row-${at + 1}`,
    name: blank(13) ? "" : `Sample ${at + 1}`,
    ...(blank(5) ? {} : { flag: at % 3 === 0 }),
    ...(blank(6) ? {} : { byte: ((at * 37) % 256) - 128 }),
    ...(blank(7) ? {} : { short: ((at * 2711) % 65536) - 32768 }),
    ...(blank(4) ? {} : { integer: at * 125 - 900 }),
    ...(blank(8) ? {} : { long: BigInt(at) * 1_000_000_007n }),
    ...(blank(9) ? {} : { float: Math.fround(at * 1.1) }),
    ...(blank(10) ? {} : { double: Num.round(at / 7, 6) }),
    ...(blank(11) ? {} : { decimal: BigDecimal.fromStringUnsafe(`${at * 3}.${two((at * 17) % 100)}5`) }),
    ...(blank(6) ? {} : { day: `2024-${two((at % 12) + 1)}-${two((at % 28) + 1)}` }),
    ...(blank(7) ? {} : { instant: `2024-${two((at % 12) + 1)}-${two((at % 27) + 1)}T${two(at % 24)}:30:00.000Z` }),
    tags: A.filter(tagPool, (_, index) => (at >> index) % 2 === 1),
    ...(blank(5) ? {} : { size: { width: (at % 9) * 2.5 + 1, unit: units[at % 3] ?? "mm" } })
  }
}

/**
 * The 40 rows, read through the row's schema, so each value is of its type.
 *
 * @category data
 */
export const everyTypeRows: Result.Result<ReadonlyArray<EveryTypeRow>, S.SchemaError> = S.decodeResult(S.Array(EveryTypeRow))(
  A.makeBy(40, generated)
)

/**
 * The row as metadata, through the schema adapter: the id the key, the name the title.
 *
 * @category data
 */
export const everyTypeMetadata = Metadata.fromSchema(EveryTypeRow, everyTypeKit.valueTypes, {
  primaryKey: "id",
  titleProperty: "name"
})

/**
 * The table: every field but the key, each headed by its data type.
 *
 * @category data
 */
export const everyTypeTable = withDefinition(everyTypeMetadata, everyTypeKit, (metadata) => {
  const width = O.some(140)
  return Table.of(metadata, everyTypeKit)
    .columns(...everyTypeOrder)
    .column("name", { label: "String", opening: { width, pin: "Start", listed: true } })
    .column("flag", { label: "Boolean", parameters: everyTypeFormats.flag, opening: { width, listed: true } })
    .column("byte", { label: "Byte", parameters: everyTypeFormats.byte, opening: { width, listed: true } })
    .column("short", { label: "Short", parameters: everyTypeFormats.short, opening: { width } })
    .column("integer", { label: "Integer", parameters: everyTypeFormats.integer, opening: { width } })
    .column("long", { label: "Long", parameters: everyTypeFormats.long, opening: { width: O.some(170) } })
    .column("float", { label: "Float", parameters: everyTypeFormats.float, opening: { width } })
    .column("double", { label: "Double", parameters: everyTypeFormats.double, opening: { width } })
    .column("decimal", { label: "Decimal", parameters: everyTypeFormats.decimal, opening: { width } })
    .column("day", { label: "Date", parameters: everyTypeFormats.day, opening: { width, listed: true } })
    .column("instant", { label: "Timestamp", parameters: everyTypeFormats.instant, opening: { width: O.some(200) } })
    .column("tags", { label: "Array", opening: { width, listed: true } })
    .column("size", { label: "Struct", opening: { width } })
    .opening(everyTypeOpening)
    .definition
})

/** The opening layout read from the checked Every type definition. */
export const everyTypeLayout = Result.map(everyTypeTable, ({ definition }) => layoutOf(definition))

/**
 * What the table cannot use of the page beside its columns: the items table's.
 *
 * @category data
 */
export const everyTypeAround = itemsAround

/**
 * The columns the search box reads.
 *
 * @category data
 */
export const everyTypeSearch: ReadonlyArray<SearchColumn<EveryTypeRow>> = Result.match(everyTypeTable, {
  onFailure: (): ReadonlyArray<SearchColumn<EveryTypeRow>> => [],
  onSuccess: searchColumnsOf
})

/**
 * The owner's words of each column of codes: none here.
 *
 * @category data
 */
export const everyTypeWords: ReadonlyArray<CodeWords> = Result.match(everyTypeTable, {
  onFailure: (): ReadonlyArray<CodeWords> => [],
  onSuccess: codeWordsOf
})

// The companion's Encoded is the schema's own: a change to either fails here.
const encodedAgrees: [typeof EveryTypeRow.Encoded, EveryTypeRow.Encoded] extends [EveryTypeRow.Encoded, typeof EveryTypeRow.Encoded]
  ? true
  : never = true
void encodedAgrees
