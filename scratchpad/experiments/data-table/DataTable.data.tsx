/**
 * The screen's table: the scratch query's row derived into metadata through the experiment kit's value types, with
 * Active and Discontinued derived from the stocking it leaves out, today's fifteen Items columns with today's headings
 * and widths, and what the adapter says of a field the table leaves out that nothing shows.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import type { UntypedField } from "@beep/table-schema/UntypedField.schema"

import { aroundTable, labels } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { alignsRight } from "@inventory/data-table/CellFormat.rules"
import { readByDerived } from "@inventory/data-table/Derived.rules"
import { Metadata } from "@inventory/data-table/Metadata.rules"
import type { CodeWords } from "@inventory/data-table/Order.rules"
import { codeWordsOf } from "@inventory/data-table/Order.rules"
import type { SearchColumn } from "@inventory/data-table/Search.rules"
import { searchColumnsOf } from "@inventory/data-table/Search.rules"
import { Table, withDefinition } from "@inventory/data-table/Table.rules"
import { layoutOf } from "@inventory/data-table/TableOpening.rules"
import type { TableSkeletonProps } from "@inventory/ui/TableSkeleton.component"

import { itemsDerived } from "./ItemsDerived.data.ts"
import { experimentKit } from "./kit/ExperimentKit.data.ts"
import {
  inDollars,
  inItsUnit,
  inUom,
  itemsColumnOrder,
  itemsFlagParameters,
  itemsOpening,
  itemsTableKeep,
  laidOut
} from "./source/ItemTableSettings.data.ts"
import type { ItemRow } from "./source/ItemsSource.service.ts"
import { longCopies } from "./source/LongSample.rules.ts"
import { ItemSample, ScratchItems } from "./source/ScratchItems.query.ts"

export { headingArrowWidth, inUom } from "./source/ItemTableSettings.data.ts"

/**
 * The file each sample was read from, as the screen names it.
 *
 * @category data
 */
export const sampleFileNames = {
  [ItemSample.Enum.Messy]: "items_messy.csv",
  [ItemSample.Enum.Clean]: "items_clean.csv",
  [ItemSample.Enum.Long]: `items_messy.csv × ${longCopies}`
} as const satisfies { readonly [K in ItemSample]: string }

/**
 * The scratch query's row as metadata: the catalog's `StoredItem`, its id the key and its name the title, `stocking`
 * left out by name (a union of three shapes, which no column shows as it is stored), and Active and Discontinued
 * derived from it (`itemsDerived`).
 *
 * @category data
 */
export const itemsMetadata = Result.map(
  Metadata.fromQuery(ScratchItems, experimentKit.valueTypes, {
    primaryKey: "id",
    titleProperty: "name",
    omit: ["stocking"]
  }),
  (metadata) => Metadata.withDerived(metadata, itemsDerived)
)

/**
 * The Items table's checked definition and its materialized columns. Eight columns edit in a cell, the eight Items'
 * form already edits (decision eight-items-columns-edit-in-a-cell); every other reads.
 *
 * @category data
 */
export const itemsTable = withDefinition(
  itemsMetadata,
  experimentKit,
  (metadata) =>
    Table.of(metadata, experimentKit)
      .columns(...itemsColumnOrder)
      .keep(itemsTableKeep)
      .column("name", { edit: true, label: labels.name, opening: laidOut("name") })
      .column("sku", { label: labels.sku, cell: "Code", opening: laidOut("sku") })
      .column("category", { edit: true, label: labels.category, opening: { ...laidOut("category"), listed: true } })
      .column("uom", {
        edit: true,
        label: labels.uom,
        opening: { ...laidOut("uom"), filterKind: O.some("Select"), listed: true }
      })
      .column("unitCost", { edit: true, label: labels.unitCost, parameters: inDollars, opening: laidOut("unitCost") })
      .column("quantityOnHand", {
        edit: true,
        label: labels.quantityOnHand,
        format: inUom,
        parameters: inItsUnit,
        opening: laidOut("quantityOnHand")
      })
      .column("reorderPoint", {
        edit: true,
        label: labels.reorderPoint,
        format: inUom,
        parameters: inItsUnit,
        opening: laidOut("reorderPoint")
      })
      .column("isActive", {
        label: labels.isActive,
        parameters: itemsFlagParameters.isActive,
        opening: { ...laidOut("isActive"), plainHeading: true, filterKind: O.some("Select"), listed: true }
      })
      .column("lotTracked", {
        edit: true,
        label: labels.lotTracked,
        parameters: itemsFlagParameters.lotTracked,
        opening: { ...laidOut("lotTracked"), plainHeading: true, filterKind: O.some("Select"), listed: true }
      })
      .column("tags", {
        label: labels.tags,
        cell: "CommaList",
        opening: { ...laidOut("tags"), plainHeading: true, listed: true }
      })
      .column("firstReceivedOn", { edit: true, label: labels.firstReceivedOn, opening: laidOut("firstReceivedOn") })
      .column("discontinuedOn", {
        label: labels.discontinuedOn,
        opening: { ...laidOut("discontinuedOn"), plainHeading: true }
      })
      .column("dimensions", { label: labels.dimensions, opening: { ...laidOut("dimensions"), plainHeading: true } })
      .column("vendors", {
        label: labels.vendors,
        cell: "VendorNames",
        opening: { ...laidOut("vendors"), plainHeading: true }
      })
      .column("createdAt", { label: labels.createdAt, cell: "AddedBy", opening: laidOut("createdAt") })
      .opening(itemsOpening).definition
)

/** The opening layout read from the checked Items definition. */
export const itemsLayout = Result.map(itemsTable, ({ definition }) => layoutOf(definition))

/** The page's gutters and the frame's border, outside the table's columns. */
export const itemsAround = aroundTable

/**
 * What the adapter refuses of the same row with nothing left out: stocking, a union of three shapes.
 *
 * @category data
 */
export const refusedFields: ReadonlyArray<UntypedField> = Result.match(
  Metadata.fromQuery(ScratchItems, experimentKit.valueTypes, { primaryKey: "id", titleProperty: "name" }),
  { onSuccess: (): ReadonlyArray<UntypedField> => [], onFailure: (fields) => fields }
)

/**
 * The fields the items table left out by name that no derived property reads, and why. The note under the table says
 * them as what happened; empty (no note) now that Active and Discontinued show what stocking holds.
 *
 * @category data
 */
export const leftOut: ReadonlyArray<UntypedField> = A.filter(
  refusedFields,
  (field) => !readByDerived(itemsDerived, field.path)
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
 * the tags (`searchColumnsOf`). None when the
 * table failed, which the tests say.
 *
 * @category data
 */
export const itemsSearch: ReadonlyArray<SearchColumn<ItemRow>> = Result.match(itemsTable, {
  onFailure: (): ReadonlyArray<SearchColumn<ItemRow>> => [],
  onSuccess: searchColumnsOf
})

/**
 * The owner's words the sort reads for the items table's columns of codes: the category, ordered as it reads
 * ("raw-materials"), not as it is stored (decision a-code-sorts-by-the-words-shown).
 *
 * @category data
 */
export const readableItemCodes: ReadonlyArray<CodeWords> = Result.match(itemsTable, {
  onFailure: (): ReadonlyArray<CodeWords> => [],
  onSuccess: codeWordsOf
})
