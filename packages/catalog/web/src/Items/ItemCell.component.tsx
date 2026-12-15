/**
 * The Items table uses the same cell and heading components after its filters refresh.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"

import type { Column } from "@tanstack/react-table"

import { discontinuedOn, isActive } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { registryOf } from "@inventory/client/Api.atoms"
import { apiNow } from "@inventory/client/Api.runtime"
import { Code } from "@inventory/ui/Code.component"
import { day, when } from "@inventory/ui/Dates.rules"
import { NotSet } from "@inventory/ui/NotSet.component"
import { DataTableColumnHeader } from "@inventory/ui/components/data-table/data-table-column-header"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"

import { wholeNumber } from "../Import/ImportWords.rules.ts"
import { ItemEditor } from "./ItemEditor.component.tsx"
import { costOf, dimensionsText, vendorsText } from "./ItemText.rules.ts"

const yesNo = (value: boolean) => (value ? "Yes" : "No")
// Every cell and heading of the table is a component made once, here: the table hands each the row or the column it
// draws, so an answer that changes what the filters offer gives React the very same components, and it keeps what they
// drew (an open row editor stays open when a save changes a category, a unit or a count).
type ItemCellRow = { readonly row: { readonly original: StoredItem } }

/**
 * A heading that sorts, and hides its column from the View menu.
 *
 * @category models
 */
export type ItemCellHeaderProps<TValue> = { readonly column: Column<DataTableFeatures, StoredItem, TValue> }
/**
 * Render a sortable inventory column heading.
 *
 * @category constructors
 */
export function ItemCellHeader<TValue>(props: ItemCellHeaderProps<TValue>) {
  return <DataTableColumnHeader column={props.column} />
}
/**
 * The same, at the end of a column of numbers, so the label lines up with its values.
 *
 * @category models
 */
export type ItemCellHeaderEndProps<TValue> = { readonly column: Column<DataTableFeatures, StoredItem, TValue> }
/**
 * Align a sortable inventory column heading with numeric values.
 *
 * @category constructors
 */
export function ItemCellHeaderEnd<TValue>(props: ItemCellHeaderEndProps<TValue>) {
  return <DataTableColumnHeader column={props.column} className="justify-end" />
}
/**
 * Give the edit column a screen-reader label.
 *
 * @category constructors
 */
export const ItemCellEditHeader = () => <span className="sr-only">Edit</span>

/**
 * The pencil at the end of an item's row.
 *
 * @category models
 */
export type ItemCellEditProps = ItemCellRow
/**
 * Open the row’s item editor from its pencil button.
 *
 * @category constructors
 */
export const ItemCellEdit = (props: ItemCellEditProps) => <ItemEditor item={props.row.original} trigger="Icon" />
// A long name ends in an ellipsis, with the whole name on hover, instead of being cut by the next column.
/**
 * The inventory row supplying the name cell.
 *
 * @category models
 */
export type ItemCellNameProps = ItemCellRow
/**
 * Truncate a long item name and reveal the full name on hover.
 *
 * @category constructors
 */
export const ItemCellName = ({ row }: ItemCellNameProps) => (
  <span className="block truncate font-semibold" title={row.original.name}>
    {row.original.name}
  </span>
)
/**
 * The inventory row supplying the category cell.
 *
 * @category models
 */
export type ItemCellCategoryProps = ItemCellRow
/**
 * Show the display name of the item’s category.
 *
 * @category constructors
 */
export const ItemCellCategory = ({ row }: ItemCellCategoryProps) => categoryWords[row.original.category]
/**
 * The inventory row supplying the SKU cell.
 *
 * @category models
 */
export type ItemCellSkuProps = ItemCellRow
/**
 * Render the stock-keeping unit as a code.
 *
 * @category constructors
 */
export const ItemCellSku = ({ row }: ItemCellSkuProps) => <Code>{row.original.sku}</Code>
/**
 * The inventory row supplying the unit cost cell.
 *
 * @category models
 */
export type ItemCellUnitCostProps = ItemCellRow
/**
 * Right-align the item’s formatted unit cost.
 *
 * @category constructors
 */
export const ItemCellUnitCost = ({ row }: ItemCellUnitCostProps) => (
  <div className="text-end tabular-nums">{costOf(row.original.unitCost)}</div>
)
// The quantity carries its unit of measure: "3,911 BX".
/**
 * The inventory row supplying the on-hand quantity cell.
 *
 * @category models
 */
export type ItemCellQuantityProps = ItemCellRow
/**
 * Display quantity on hand together with its unit of measure.
 *
 * @category constructors
 */
export const ItemCellQuantity = ({ row }: ItemCellQuantityProps) => (
  <div className="text-end tabular-nums">
    {wholeNumber.format(row.original.quantityOnHand)} {row.original.uom}
  </div>
)
/**
 * The inventory row supplying the reorder point cell.
 *
 * @category models
 */
export type ItemCellReorderPointProps = ItemCellRow
/**
 * Display the reorder quantity with its unit, or mark it as unset.
 *
 * @category constructors
 */
export const ItemCellReorderPoint = ({ row }: ItemCellReorderPointProps) => (
  <div className="text-end tabular-nums">
    {O.match(row.original.reorderPoint, {
      onNone: () => <NotSet />,
      onSome: (point) => <>{`${wholeNumber.format(point)} ${row.original.uom}`}</>
    })}
  </div>
)
/**
 * The inventory row supplying the stocking status cell.
 *
 * @category models
 */
export type ItemCellActiveProps = ItemCellRow
/**
 * Show whether the item is actively stocked.
 *
 * @category constructors
 */
export const ItemCellActive = ({ row }: ItemCellActiveProps) => yesNo(isActive(row.original.stocking))
/**
 * The inventory row supplying the lot tracking status cell.
 *
 * @category models
 */
export type ItemCellLotTrackedProps = ItemCellRow
/**
 * Show whether lots are tracked for this item.
 *
 * @category constructors
 */
export const ItemCellLotTracked = ({ row }: ItemCellLotTrackedProps) => yesNo(row.original.lotTracked)
/**
 * The inventory row supplying the tags cell.
 *
 * @category models
 */
export type ItemCellTagsProps = ItemCellRow
/**
 * Show the item’s tags and make the full list available on hover.
 *
 * @category constructors
 */
export const ItemCellTags = ({ row }: ItemCellTagsProps) =>
  A.isReadonlyArrayEmpty(row.original.tags) ? (
    <NotSet />
  ) : (
    <span className="block truncate" title={A.join(row.original.tags, ", ")}>
      {A.join(row.original.tags, ", ")}
    </span>
  )
/** A day of the item as its ISO date, or Not set when it has none. */
const dayOrNotSet = (day: O.Option<DateTime.Utc>) =>
  O.match(day, {
    onNone: () => <NotSet />,
    onSome: (day) => <span className="tabular-nums">{DateTime.formatIsoDateUtc(day)}</span>
  })
/**
 * The inventory row supplying the aisle label cell.
 *
 * @category models
 */
export type ItemCellAisleLabelProps = ItemCellRow
/**
 * Show where on the floor the item is kept, or mark it as unset.
 *
 * @category constructors
 */
export const ItemCellAisleLabel = ({ row }: ItemCellAisleLabelProps) =>
  O.match(row.original.aisleLabel, {
    onNone: () => <NotSet />,
    onSome: (label) => <span className="truncate">{label}</span>
  })
/**
 * The inventory row supplying the shelf code cell.
 *
 * @category models
 */
export type ItemCellShelfCodeProps = ItemCellRow

/**
 * Show the shelf code or mark it as unset.
 *
 * @category constructors
 */
export const ItemCellShelfCode = ({ row }: ItemCellShelfCodeProps) =>
  O.match(row.original.shelfCode, {
    onNone: () => <NotSet />,
    onSome: (code) => (
      <span className="truncate" title={code}>
        {code}
      </span>
    )
  })
/**
 * The inventory row supplying the first receipt date cell.
 *
 * @category models
 */
export type ItemCellFirstReceivedProps = ItemCellRow
/**
 * Show the first receipt date or mark it as unset.
 *
 * @category constructors
 */
export const ItemCellFirstReceived = ({ row }: ItemCellFirstReceivedProps) => dayOrNotSet(row.original.firstReceivedOn)
/**
 * The inventory row supplying the discontinuation date cell.
 *
 * @category models
 */
export type ItemCellDiscontinuedProps = ItemCellRow
/**
 * Show the discontinuation date when the item has one.
 *
 * @category constructors
 */
export const ItemCellDiscontinued = ({ row }: ItemCellDiscontinuedProps) =>
  dayOrNotSet(discontinuedOn(row.original.stocking))
/**
 * The inventory row supplying the dimensions cell.
 *
 * @category models
 */
export type ItemCellDimensionsProps = ItemCellRow
/**
 * Display the recorded dimensions or mark them as unset.
 *
 * @category constructors
 */
export const ItemCellDimensions = ({ row }: ItemCellDimensionsProps) =>
  O.match(row.original.dimensions, {
    onNone: () => <NotSet />,
    onSome: (size) => <span className="tabular-nums">{dimensionsText(size)}</span>
  })
// How many, and the preferred one by name; every vendor with its cost and lead time is in the editor.
/**
 * The inventory row supplying the vendors cell.
 *
 * @category models
 */
export type ItemCellVendorsProps = ItemCellRow
/**
 * Summarize the item’s vendors and reveal their names on hover.
 *
 * @category constructors
 */
export const ItemCellVendors = ({ row }: ItemCellVendorsProps) => {
  const vendors = A.map(row.original.vendors, (vendor) => ({ name: vendor.vendorName, preferred: vendor.isPreferred }))
  if (A.isReadonlyArrayEmpty(vendors)) return <NotSet />
  return (
    <span
      className="block truncate"
      title={A.join(
        A.map(vendors, (vendor) => vendor.name),
        ", "
      )}
    >
      {vendorsText(vendors)}
    </span>
  )
}
/**
 * The inventory row supplying the creation date and author cell.
 *
 * @category models
 */
export type ItemCellAddedProps = ItemCellRow
/**
 * Show who added the item and when, with the exact timestamp on hover.
 *
 * @category constructors
 */
export const ItemCellAdded = ({ row }: ItemCellAddedProps) => {
  const registry = useAtomValue(registryOf)
  return (
    <span title={`${when(row.original.createdAt)} · ${row.original.createdBy}`}>
      {day(row.original.createdAt, apiNow(registry))} · {row.original.createdBy}
    </span>
  )
}
