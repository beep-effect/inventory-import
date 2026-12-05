/**
 * The screen's table: the scratch query's row derived into metadata through the experiment kit's value types, with
 * Active and Discontinued derived from the stocking it leaves out, today's fifteen Items columns with today's headings
 * and widths, and what the adapter says of a field the table leaves out that nothing shows.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { categoryWords } from "@inventory/catalog-contract/values/Category.value"
import type { ColumnId } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { aroundTable, labels, quickFilters, widths } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { dimensionsText, vendorsText } from "@inventory/catalog-web/Items/ItemText.rules"
import { day, when } from "@inventory/ui/Dates.rules"
import type { TableSkeletonProps } from "@inventory/ui/TableSkeleton.component"

import type { HeadingMode } from "./DerivedTable.binding.ts"
import { itemsDerived } from "./ItemsDerived.data.ts"
import { PropertyApiName } from "./core/Identifier/Identifier.model.ts"
import { PropertyOrdering } from "./core/Ordering/Ordering.model.ts"
import { NumberFormat, PropertyOrConstant, ValueFormat } from "./core/ValueFormat/index.ts"
import { experimentKit } from "./kit/ExperimentKit.data.ts"
import * as Cell from "./primitives/Cell.component.tsx"
import { alignsRight } from "./primitives/CellFormat.rules.ts"
import type { ItemRow } from "./source/ItemsSource.service.ts"
import { longCopies } from "./source/LongSample.rules.ts"
import { ItemSample, ScratchItems } from "./source/ScratchItems.query.ts"
import type { ConditionKind } from "./table/Condition.ts"
import { readByDerived } from "./table/Derived.ts"
import { FlagWords, FormatParameters } from "./table/FormatChoice.ts"
import { everyDigitOptions } from "./table/FormatChoice.rules.ts"
import { Metadata } from "./table/Metadata.ts"
import type { CodeWords } from "./table/Order.rules.ts"
import { codeWordsOf } from "./table/Order.rules.ts"
import type { SearchColumn } from "./table/Search.rules.ts"
import { searchColumnsOf } from "./table/Search.rules.ts"
import { Table as DataTable } from "./table/Table.ts"
import { ColumnLayout } from "./table/TableView.ts"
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

/**
 * The items table: today's fifteen Items columns in today's order and words (`ItemColumnLayout.data.ts`), Active and
 * Discontinued as derived properties (a yes or no, a day). The SKU is drawn as a code, the category in the catalog's words, the quantity and the reorder point with the row's unit, the tags as
 * today's comma line, the dimensions and the vendors in today's words, and Added as the day with who added it.
 *
 * @category data
 */
/**
 * A quantity in the unit its row names: "3,911 BX", the unit read from the row's UoM as text.
 *
 * @category formatting
 */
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

export const itemsTable = Result.map(itemsMetadata, (metadata) =>
  DataTable.of(metadata, experimentKit)
    .columns(
      "name",
      "sku",
      "category",
      "uom",
      "unitCost",
      "quantityOnHand",
      "reorderPoint",
      "isActive",
      "lotTracked",
      "tags",
      "firstReceivedOn",
      "discontinuedOn",
      "dimensions",
      "vendors",
      "createdAt"
    )
    .column("name", { label: labels.name })
    .column("sku", { label: labels.sku, cell: Cell.Code })
    .column("category", {
      label: labels.category,
      cell: ({ value }) => <Cell.TitledText text={categoryWords[value]} />,
      words: (value) => categoryWords[value]
    })
    .column("uom", { label: labels.uom })
    .column("unitCost", { label: labels.unitCost, formats: inDollars })
    .column("quantityOnHand", { label: labels.quantityOnHand, format: inUom, formats: inItsUnit })
    .column("reorderPoint", { label: labels.reorderPoint, format: inUom, formats: inItsUnit })
    .column("isActive", { label: labels.isActive, formats: inWords("Active", "Inactive") })
    .column("lotTracked", { label: labels.lotTracked, formats: inWords("Lot tracked", "Not tracked") })
    .column("tags", {
      label: labels.tags,
      // An empty list is drawn blank before the cell (`resolveReader`), as today's card leaves it off.
      cell: ({ value }) => (
        <span className="block truncate" title={A.join(value, ", ")}>
          {A.join(value, ", ")}
        </span>
      )
    })
    .column("firstReceivedOn", { label: labels.firstReceivedOn })
    .column("discontinuedOn", { label: labels.discontinuedOn })
    .column("dimensions", {
      label: labels.dimensions,
      cell: ({ value }) => <span className="tabular-nums">{dimensionsText(value)}</span>
    })
    .column("vendors", {
      label: labels.vendors,
      cell: ({ value }) => (
        <span
          className="block truncate"
          title={A.join(
            A.map(value, (vendor) => vendor.vendorName),
            ", "
          )}
        >
          {vendorsText(A.map(value, (vendor) => ({ name: vendor.vendorName, preferred: vendor.isPreferred })))}
        </span>
      )
    })
    .column("createdAt", {
      label: labels.createdAt,
      // As today's Added: the day in words and who, the full time on hover.
      cell: ({ value, row }) => (
        <span title={`${when(value)} · ${row.createdBy}`}>
          {day(value, DateTime.nowUnsafe())} · {row.createdBy}
        </span>
      )
    })
)

/**
 * The room a heading's arrow takes from its label: the icon (16 px, the trigger's `[&_svg]:size-4`) and the gap before
 * it (6 px, its `gap-1.5`), in `DataTableColumnHeader`.
 *
 * @category data
 */
export const headingArrowWidth = 16 + 6

// decisions/2026-12-04-a-column-widens-for-its-headings-arrow.md: the two plain headings that gained the arrow and whose
// label it cut at today's width ("Acti…", "Lot trac…") are widened by the arrow; every other column keeps today's.
const widenedForTheArrow: ReadonlyArray<ColumnId> = ["isActive", "lotTracked"]

const widthOf = (id: ColumnId): number => widths[id][0] + (A.contains(widenedForTheArrow, id) ? headingArrowWidth : 0)

/**
 * How the items table lays each column out when it opens: today's width (`ItemColumnLayout.data.ts`), Active and Lot
 * tracked that plus the heading arrow's, and today's place in the queue to step aside, in the table's order.
 *
 * @category data
 */
export const itemsLayout: A.NonEmptyReadonlyArray<ColumnLayout> = A.map(
  [
    "name",
    "sku",
    "category",
    "uom",
    "unitCost",
    "quantityOnHand",
    "reorderPoint",
    "isActive",
    "lotTracked",
    "tags",
    "firstReceivedOn",
    "discontinuedOn",
    "dimensions",
    "vendors",
    "createdAt"
  ] as const,
  (id) =>
    ColumnLayout.make({
      property: PropertyApiName.make(id),
      width: O.some(widthOf(id)),
      stepsAside: widths[id][1],
      // As today's Items: nothing is held (`ItemsPage.screen.tsx` pins no column); Every type shows a held column.
      pin: "None"
    })
)

/**
 * What today's Items table cannot use of the page beside its columns: the page's gutters and the frame's border.
 *
 * @category data
 */
export const itemsAround = aroundTable

/**
 * The quick filters in the toolbar, as today's Items table has them: Category and UoM.
 *
 * @category data
 */
export const itemsQuickFacets = A.map(quickFilters, (id) => PropertyApiName.make(id))

/**
 * How each heading is drawn, as today's Items table draws it: a sort menu (its label at the end for a column of
 * numbers), or its label alone for a column today's table does not sort from its heading.
 *
 * @category data
 */
export const itemsHeadings: Readonly<Record<string, HeadingMode>> = {
  name: "Menu",
  sku: "Menu",
  category: "Menu",
  uom: "Menu",
  unitCost: "MenuEnd",
  quantityOnHand: "MenuEnd",
  reorderPoint: "MenuEnd",
  isActive: "Label",
  lotTracked: "Label",
  tags: "Label",
  firstReceivedOn: "Menu",
  discontinuedOn: "Label",
  dimensions: "Label",
  vendors: "Label",
  createdAt: "Menu"
}

/**
 * The order today's Items opens on, said on the SKU heading (`ItemsTable.data.ts`, `defaultSorting`): SKU ascending.
 * Reset sorting goes back to it; a search with no order chosen sets it aside.
 *
 * @category data
 */
export const itemsDefaultOrder: ReadonlyArray<PropertyOrdering> = [
  PropertyOrdering.make({ property: PropertyApiName.make("sku"), direction: O.some("Asc") })
]

/**
 * Today's Items table keeps its name column shown: it has no Hide and is not in the View list.
 *
 * @category data
 */
export const itemsAlwaysShown: ReadonlyArray<PropertyApiName> = [PropertyApiName.make("name")]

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

/**
 * The columns today's Items reads as a list of values (`variant: "select"`) where their own type would read
 * otherwise: the unit is text, Active and lot tracking a yes or no, and today's lists each column's values.
 */
export const itemsFilterKinds: Readonly<Record<string, ConditionKind>> = {
  uom: "Select",
  isActive: "Select",
  lotTracked: "Select"
}

/** The columns the strip gives today's slider (numbers) or calendar (days). */
export const itemsRangeFilters: ReadonlyArray<string> = ["quantityOnHand", "unitCost", "firstReceivedOn"]

/** The columns the menus list the values of, with their counts. */
export const itemsListedFacets: ReadonlyArray<PropertyApiName> = A.map(
  ["category", "uom", "isActive", "lotTracked", "tags"],
  (id) => PropertyApiName.make(id)
)

/** The number columns whose lowest and highest value the sliders show. */
export const itemsBoundedFacets: ReadonlyArray<PropertyApiName> = A.map(["quantityOnHand", "unitCost"], (id) =>
  PropertyApiName.make(id)
)
