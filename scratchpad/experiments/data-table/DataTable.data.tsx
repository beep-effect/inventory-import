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

import type { ColumnId } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { aroundTable, labels, quickFilters, widths } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import type { TableSkeletonProps } from "@inventory/ui/TableSkeleton.component"

import { itemsDerived } from "./ItemsDerived.data.ts"
import { PropertyApiName } from "./core/Identifier/Identifier.model.ts"
import { NumberFormat, PropertyOrConstant, ValueFormat } from "./core/ValueFormat/index.ts"
import { experimentKit } from "./kit/ExperimentKit.data.ts"
import { alignsRight } from "./primitives/CellFormat.rules.ts"
import type { ItemRow } from "./source/ItemsSource.service.ts"
import { longCopies } from "./source/LongSample.rules.ts"
import { ItemSample, ScratchItems } from "./source/ScratchItems.query.ts"
import { readByDerived } from "./table/Derived.ts"
import { FlagWords, FormatParameters } from "./table/FormatChoice.ts"
import { everyDigitOptions } from "./table/FormatChoice.rules.ts"
import { Metadata } from "./table/Metadata.ts"
import type { CodeWords } from "./table/Order.rules.ts"
import { codeWordsOf } from "./table/Order.rules.ts"
import type { SearchColumn } from "./table/Search.rules.ts"
import { searchColumnsOf } from "./table/Search.rules.ts"
import { Table, withDefinition } from "./table/Table.ts"
import { TableKeep } from "./table/TableAddress.ts"
import { layoutOf } from "./table/TableOpening.rules.ts"
import type { UntypedField } from "./table/UntypedField.schema.ts"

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

const uomText = PropertyOrConstant.cases.PropertyType.make({ propertyApiName: PropertyApiName.make("uom") })

export const inUom: ValueFormat = ValueFormat.cases.Number.make({
  format: NumberFormat.cases.CustomUnit.make({ unit: uomText, baseFormatOptions: everyDigitOptions })
})

// What the items' parametric formats may use: a quantity's unit is its row's UoM; a unit cost is in US dollars, as
// today's money cell writes it.
const inItsUnit = FormatParameters.make({ unit: O.some(uomText) })
const inDollars = FormatParameters.make({
  currency: O.some(PropertyOrConstant.cases.Constant.make({ value: "USD" }))
})
// decisions/2026-12-04-a-yes-no-column-offers-the-words-its-table-declares.md: each yes-or-no column declares one more
// pair of words of its own; Default stays today's Yes and No.
const inWords = (valueIfTrue: string, valueIfFalse: string) =>
  FormatParameters.make({ flagWords: O.some(FlagWords.make({ valueIfTrue, valueIfFalse })) })

/**
 * The room a heading's arrow takes from its label: the icon (16 px) and the gap before it (6 px).
 *
 * @category data
 */
export const headingArrowWidth = 16 + 6

const laidOut = (id: ColumnId) => ({
  width: O.some(widths[id][0] + (id === "isActive" || id === "lotTracked" ? headingArrowWidth : 0)),
  stepsAside: widths[id][1]
})

/**
 * The Items table's checked definition and its materialized columns.
 *
 * @category data
 */
export const itemsTable = withDefinition(itemsMetadata, experimentKit, (metadata) =>
  Table.of(metadata, experimentKit)
    .columns(
      "name", "sku", "category", "uom", "unitCost", "quantityOnHand", "reorderPoint", "isActive",
      "lotTracked", "tags", "firstReceivedOn", "discontinuedOn", "dimensions", "vendors", "createdAt"
    )
    .keep(TableKeep.cases.Address.make({ prefix: "" }))
    .column("name", { label: labels.name, opening: laidOut("name") })
    .column("sku", { label: labels.sku, cell: "Code", opening: laidOut("sku") })
    .column("category", { label: labels.category, opening: { ...laidOut("category"), listed: true } })
    .column("uom", { label: labels.uom, opening: { ...laidOut("uom"), filterKind: O.some("Select"), listed: true } })
    .column("unitCost", { label: labels.unitCost, parameters: inDollars, opening: laidOut("unitCost") })
    .column("quantityOnHand", {
      label: labels.quantityOnHand, format: inUom, parameters: inItsUnit, opening: laidOut("quantityOnHand")
    })
    .column("reorderPoint", {
      label: labels.reorderPoint, format: inUom, parameters: inItsUnit, opening: laidOut("reorderPoint")
    })
    .column("isActive", {
      label: labels.isActive, parameters: inWords("Active", "Inactive"),
      opening: { ...laidOut("isActive"), plainHeading: true, filterKind: O.some("Select"), listed: true }
    })
    .column("lotTracked", {
      label: labels.lotTracked, parameters: inWords("Lot tracked", "Not tracked"),
      opening: { ...laidOut("lotTracked"), plainHeading: true, filterKind: O.some("Select"), listed: true }
    })
    .column("tags", {
      label: labels.tags, cell: "CommaList", opening: { ...laidOut("tags"), plainHeading: true, listed: true }
    })
    .column("firstReceivedOn", { label: labels.firstReceivedOn, opening: laidOut("firstReceivedOn") })
    .column("discontinuedOn", {
      label: labels.discontinuedOn, opening: { ...laidOut("discontinuedOn"), plainHeading: true }
    })
    .column("dimensions", { label: labels.dimensions, opening: { ...laidOut("dimensions"), plainHeading: true } })
    .column("vendors", {
      label: labels.vendors, cell: "VendorNames", opening: { ...laidOut("vendors"), plainHeading: true }
    })
    .column("createdAt", { label: labels.createdAt, cell: "AddedBy", opening: laidOut("createdAt") })
    .opening({
      order: [{ property: "sku", direction: "Asc" }],
      quickFacets: quickFilters,
      rangeFilters: ["quantityOnHand", "unitCost", "firstReceivedOn"],
      alwaysShown: ["name"]
    }).definition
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
 * the tags (`searchColumnsOf`, as decisions/2026-12-04-search-reads-the-text-columns-as-shown.md says). None when the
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
export const itemsWords: ReadonlyArray<CodeWords> = Result.match(itemsTable, {
  onFailure: (): ReadonlyArray<CodeWords> => [],
  onSuccess: codeWordsOf
})
