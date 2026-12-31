/**
 * What every rule of the review reads: the rows of the file as items, what is stored, and the decisions in force.
 * Its package's own: `Review.rules.ts` builds one for each review and hands it to the rules.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { Formatters } from "@beep/locale/Formatters"

import { rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { ColumnMatch, matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { UnusedColumn } from "@inventory/catalog-contract/Import/values/UnusedColumn.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { Field, fieldLabels, fields } from "@inventory/catalog-contract/values/Field.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"

import { $I } from "../../internal/identity.ts"
import { DateReadings, dateReadings } from "../CellReading.rules.ts"
import { cellAt, cellValue, filledAt, reviewText } from "../CellRules.rules.ts"
import { keepSome, matchColumns, totalRowNumbers } from "../Mapping.rules.ts"
import type { ItemsOfRow } from "../Review.rules.ts"
import { DateField } from "../values/DateField.value.ts"
import { RowItem } from "../values/RowItem.value.ts"
import { RowPart } from "../values/RowPart.value.ts"

/**
 * Keep the vendors marked as preferred.
 *
 * @category getters
 */
export const preferredOf = (vendors: ReadonlyArray<Vendor>): ReadonlyArray<Vendor> =>
  A.filter(vendors, (vendor) => vendor.isPreferred)

/**
 * One value for each field of an item, worked out field by field in the order the screens list them (`fieldLabels` is
 * written in that order, which the contract's `CatalogContract.test.ts` holds).
 *
 * @category constructors
 */
export const ofEachField = <V>(of: (field: Field) => V): Record<Field, V> =>
  R.map(fieldLabels, (_label, field) => of(field))

/** One item of the file before any decision: where it is, and its values by field. */
class FileRowSchema extends S.Opaque<FileRowSchema, { readonly brand: unique symbol }>()(
  S.Struct({
    rowNumber: S.Finite,
    part: S.Option(RowPart),
    id: RowId,
    order: S.Finite.annotateKey({ description: "The item's position among the file's items." }),
    file: S.Record(Field, S.String)
  }).pipe($I.annotate("FileRowSchema", { description: "One item read from the file before decisions." }))
) {}
/**
 * A staged file row with the cells the review reads.
 *
 * @category models
 */
export type FileRow = FileRowSchema

/**
 * What the review knows about the file before any decision: the items by field, and counts to quote as evidence.
 *
 * @category models
 */
export type Context = {
  readonly formatters: Formatters
  readonly mapping: ReadonlyArray<ColumnMatch>
  readonly rows: ReadonlyArray<FileRow>
  /** Rows of the file the items come from, total rows not counted. */
  readonly fileRows: number
  /** The item the organization already has under this SKU key, if any. A hash lookup: a stored import can hold 50,000 rows. */
  readonly storedOf: (key: string) => O.Option<ItemFields>
  /** Whether the organization has an item under this SKU key, its values known here or not. */
  readonly isStored: (key: string) => boolean
  /** How many rows have exactly this text in this field. */
  readonly countOf: {
    (text: string): (field: Field) => number
    (field: Field, text: string): number
  }
  /** How many rows have a value in this field at all. */
  readonly filledOf: (field: Field) => number
  /** How each date column's own rows settle "03/04": rows that can only be day first, and only month first. */
  readonly dateOrder: R.ReadonlyRecord<DateField, { readonly dayFirst: number; readonly monthFirst: number }>
  /** How many costs write a point for decimals ("12.33"): evidence that a lone comma is a decimal one. */
  readonly pointCosts: number
  /** The stored suggestions for this import: each answers only where no rule does. */
  readonly suggestions: ReadonlyArray<Suggestion>
}

/**
 * Gather the file, choices and item lookups needed to review rows.
 *
 * @category constructors
 */
export const makeContext = (input: {
  readonly formatters: Formatters
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly storedItems: ReadonlyArray<ItemFields>
  readonly takenKeys: ReadonlyArray<string>
  readonly itemsOf: ItemsOfRow
  readonly suggestions: ReadonlyArray<Suggestion>
}): Context & { readonly totals: ReadonlyArray<StagedRow>; readonly unusedColumns: ReadonlyArray<UnusedColumn> } => {
  const mapping = matchColumns(input)
  const columns = ofEachField((field): O.Option<number> =>
    A.findFirst(mapping, (match) => match.field === field).pipe(
      O.flatMap(matchedColumn),
      O.map((column) => column.index)
    )
  )
  const totalNumbers = totalRowNumbers({ table: input.table, skuColumn: columns.sku })
  // A field with no column reads as an empty cell, as a cell the row ends before does.
  const read = (row: StagedRow): R.ReadonlyRecord<Field, string> =>
    ofEachField((field) =>
      columns[field].pipe(
        O.flatMap((index) => cellAt(row, index)),
        reviewText(field)
      )
    )
  const fileRows = A.filter(input.table.rows, (row) => !A.contains(totalNumbers, row.rowNumber))
  // Each row of the file is behind at least one item: a row that holds none is one entry, part 0, never dropped.
  const parts = A.flatMap(fileRows, (row) => {
    const file = read(row)
    const found = input.itemsOf({ row, file })
    const held: ReadonlyArray<RowItem> = A.isReadonlyArrayNonEmpty(found)
      ? found
      : [RowItem.make({ part: O.none(), file })]
    return A.map(held, (item) => ({ row, item }))
  })
  const rows = A.map(parts, ({ row, item }, order): FileRow =>
    FileRowSchema.make({
      rowNumber: row.rowNumber,
      part: item.part,
      id: rowId({ rowNumber: row.rowNumber, part: O.map(item.part, (part) => part.number) }),
      order,
      file: item.file
    })
  )
  // Counted once per field and text, so evidence for 5,000 rows is not 5,000 passes over the file.
  const tallies = R.fromIterableWith(
    fields,
    (field) => [field, A.groupBy(rows, (row) => `v:${row.file[field]}`)] as const
  )
  // A text no row has is in no tally: nothing found counts as no rows.
  const countOf: {
    (text: string): (field: Field) => number
    (field: Field, text: string): number
  } = dual(
    2,
    (field: Field, text: string): number =>
      R.get(tallies, field).pipe(
        O.flatMap((tally) => R.get(tally, `v:${text}`)),
        O.getOrElse(A.empty)
      ).length
  )
  const filledOf = (field: Field): number => rows.length - countOf(field, "")
  const orderOf = (field: DateField) => {
    // Only dates written in numbers say which comes first: "Jun 19, 2024" has one reading and settles nothing.
    const readings = A.map(
      A.filter(rows, (row) => /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(cellValue(row.file[field]))),
      (row) => dateReadings(row.file[field])
    )
    return {
      dayFirst: A.countBy(readings, DateReadings.$is("DayFirst")),
      monthFirst: A.countBy(readings, DateReadings.$is("MonthFirst"))
    }
  }
  const used = keepSome(mapping, (match) => O.map(matchedColumn(match), (column) => column.index))
  const stored = HashMap.fromIterable(A.map(input.storedItems, (item) => [skuKey(item), item] as const))
  const taken = HashSet.fromIterable(input.takenKeys)
  return {
    formatters: input.formatters,
    mapping,
    rows,
    fileRows: fileRows.length,
    storedOf: (key) => HashMap.get(stored, key),
    isStored: (key) => HashMap.has(stored, key) || HashSet.has(taken, key),
    countOf,
    filledOf,
    dateOrder: { firstReceivedOn: orderOf("firstReceivedOn"), discontinuedOn: orderOf("discontinuedOn") },
    pointCosts: A.filter(rows, (row) => /^\d+\.\d+$/.test(cellValue(row.file.unitCost))).length,
    suggestions: input.suggestions,
    totals: A.filter(input.table.rows, (row) => A.contains(totalNumbers, row.rowNumber)),
    unusedColumns: A.map(
      A.filter(input.table.columns, (column) => !A.contains(used, column.index)),
      (column) =>
        UnusedColumn.make(
          Struct.assign(column, {
            filled: A.filter(fileRows, (row) => O.isSome(filledAt(row, column.index))).length
          })
        )
    )
  }
}
