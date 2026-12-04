/**
 * The screen's table: the scratch query's row derived into metadata through the experiment kit's value types, ten
 * named columns, and what the adapter says of the one field the table leaves out.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { categoryWords } from "@inventory/catalog-contract/values/Category.value"
import type { TableSkeletonProps } from "@inventory/ui/TableSkeleton.component"

import { experimentKit } from "./kit/ExperimentKit.data.ts"
import * as Cell from "./primitives/Cell.component.tsx"
import { alignsRight, formatWhole } from "./primitives/CellFormat.rules.ts"
import type { ItemRow } from "./source/ItemsSource.service.ts"
import { ItemSample, ScratchItems } from "./source/ScratchItems.query.ts"
import { Metadata } from "./table/Metadata.ts"
import type { SearchColumn } from "./table/Search.rules.ts"
import { searchColumnsOf } from "./table/Search.rules.ts"
import { Table as DataTable } from "./table/Table.ts"
import type { UntypedField } from "./table/UntypedField.schema.ts"

/**
 * The file each sample was read from, as the screen names it.
 *
 * @category data
 */
export const sampleFileNames = {
  [ItemSample.Enum.Messy]: "items_messy.csv",
  [ItemSample.Enum.Clean]: "items_clean.csv"
} as const satisfies { readonly [K in ItemSample]: string }

/**
 * The scratch query's row as metadata: the catalog's `StoredItem`, its id the key and its name the title, `stocking`
 * left out by name (a union of three shapes, which no column shows).
 *
 * @category data
 */
export const itemsMetadata = Metadata.fromQuery(ScratchItems, experimentKit.valueTypes, {
  primaryKey: "id",
  titleProperty: "name",
  omit: ["stocking"]
})

/**
 * The items table: nine named columns, the name first. The SKU is drawn as a code by its own override, the category
 * in the catalog's words (its cell, and its words for the chip, the facet list and the search), the quantity with its unit beside it from the row, the unit cost by its value type's money
 * cell, the tags as badges by the floor's list cell. The creation time is not named: the sample's rows all carry the
 * same placeholder, which would read as a real time.
 *
 * @category data
 */
export const itemsTable = Result.map(itemsMetadata, (metadata) =>
  DataTable.of(metadata, experimentKit)
    .columns("name", "sku", "category", "uom", "quantityOnHand", "unitCost", "lotTracked", "tags", "firstReceivedOn")
    .column("sku", { label: "SKU", cell: Cell.Code })
    .column("category", { cell: ({ value }) => categoryWords[value], words: (value) => categoryWords[value] })
    .column("uom", { label: "Unit" })
    .column("quantityOnHand", { cell: ({ value, row }) => `${formatWhole(value)} ${row.uom}` })
)

/**
 * The fields the items table left out by name, and why: what the adapter refuses of the same row with nothing left
 * out. The note under the table says them as what happened. Empty when every field was typed.
 *
 * @category data
 */
export const leftOut: ReadonlyArray<UntypedField> = Result.match(
  Metadata.fromQuery(ScratchItems, experimentKit.valueTypes, { primaryKey: "id", titleProperty: "name" }),
  { onSuccess: (): ReadonlyArray<UntypedField> => [], onFailure: (fields) => fields }
)

/**
 * The skeleton's columns while rows load: the items table's headings, numbers on the right.
 *
 * @category data
 */
export const skeletonColumns: TableSkeletonProps["columns"] = Result.match(itemsTable, {
  onFailure: (): TableSkeletonProps["columns"] => [],
  onSuccess: (table) =>
    A.map(table.columns, (column) =>
      alignsRight(column.property.definition.dataType)
        ? { label: O.some(column.label), align: "right" }
        : { label: O.some(column.label) }
    )
})

/**
 * The columns the items table's search box reads: the name, the SKU, the category in the catalog's words, the unit and
 * the tags (PROVISIONAL, `searchColumnsOf`). None when the table failed, which the tests say.
 *
 * @category data
 */
export const itemsSearch: ReadonlyArray<SearchColumn<ItemRow>> = Result.match(itemsTable, {
  onFailure: (): ReadonlyArray<SearchColumn<ItemRow>> => [],
  onSuccess: searchColumnsOf
})
