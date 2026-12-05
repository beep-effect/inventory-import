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

/** A heading that sorts, and hides its column from the View menu. */
export type ItemCellHeaderProps<TValue> = { readonly column: Column<DataTableFeatures, StoredItem, TValue> }
export function ItemCellHeader<TValue>(props: ItemCellHeaderProps<TValue>) {
  return <DataTableColumnHeader column={props.column} />
}
/** The same, at the end of a column of numbers, so the label lines up with its values. */
export type ItemCellHeaderEndProps<TValue> = { readonly column: Column<DataTableFeatures, StoredItem, TValue> }
export function ItemCellHeaderEnd<TValue>(props: ItemCellHeaderEndProps<TValue>) {
  return <DataTableColumnHeader column={props.column} className="justify-end" />
}
export const ItemCellEditHeader = () => <span className="sr-only">Edit</span>

/** The pencil at the end of an item's row. */
export type ItemCellEditProps = ItemCellRow
export const ItemCellEdit = (props: ItemCellEditProps) => <ItemEditor item={props.row.original} trigger="Icon" />
// A long name ends in an ellipsis, with the whole name on hover, instead of being cut by the next column.
export type ItemCellNameProps = ItemCellRow
export const ItemCellName = ({ row }: ItemCellNameProps) => (
  <span className="block truncate font-semibold" title={row.original.name}>
    {row.original.name}
  </span>
)
export type ItemCellCategoryProps = ItemCellRow
export const ItemCellCategory = ({ row }: ItemCellCategoryProps) => categoryWords[row.original.category]
export type ItemCellSkuProps = ItemCellRow
export const ItemCellSku = ({ row }: ItemCellSkuProps) => <Code>{row.original.sku}</Code>
export type ItemCellUnitCostProps = ItemCellRow
export const ItemCellUnitCost = ({ row }: ItemCellUnitCostProps) => (
  <div className="text-end tabular-nums">{costOf(row.original.unitCost)}</div>
)
// The quantity carries its unit of measure: "3,911 BX".
export type ItemCellQuantityProps = ItemCellRow
export const ItemCellQuantity = ({ row }: ItemCellQuantityProps) => (
  <div className="text-end tabular-nums">
    {wholeNumber.format(row.original.quantityOnHand)} {row.original.uom}
  </div>
)
/**
 * What the Items table's aisle label cell is given: the row it shows.
 *
 * @category models
 */
export type ItemCellAisleLabelProps = ItemCellRow
/**
 * Shows where the item sits in the store, as the person labelled it, or "Not set" when it has no label.
 *
 * @category constructors
 */
export const ItemCellAisleLabel = ({ row }: ItemCellAisleLabelProps) =>
  O.match(row.original.aisleLabel, {
    onNone: () => <NotSet />,
    onSome: (label) => (
      <span className="block truncate" title={label}>
        {label}
      </span>
    )
  })
export type ItemCellReorderPointProps = ItemCellRow
export const ItemCellReorderPoint = ({ row }: ItemCellReorderPointProps) => (
  <div className="text-end tabular-nums">
    {O.match(row.original.reorderPoint, {
      onNone: () => <NotSet />,
      onSome: (point) => <>{`${wholeNumber.format(point)} ${row.original.uom}`}</>
    })}
  </div>
)
export type ItemCellActiveProps = ItemCellRow
export const ItemCellActive = ({ row }: ItemCellActiveProps) => yesNo(isActive(row.original.stocking))
export type ItemCellLotTrackedProps = ItemCellRow
export const ItemCellLotTracked = ({ row }: ItemCellLotTrackedProps) => yesNo(row.original.lotTracked)
export type ItemCellTagsProps = ItemCellRow
export const ItemCellTags = ({ row }: ItemCellTagsProps) =>
  A.isReadonlyArrayEmpty(row.original.tags) ? (
    <NotSet />
  ) : (
    <span className="block truncate" title={A.join(row.original.tags, ", ")}>
      {A.join(row.original.tags, ", ")}
    </span>
  )
export type ItemCellFirstReceivedProps = ItemCellRow
export const ItemCellFirstReceived = ({ row }: ItemCellFirstReceivedProps) =>
  O.match(row.original.firstReceivedOn, {
    onNone: () => <NotSet />,
    onSome: (day) => <span className="tabular-nums">{DateTime.formatIsoDateUtc(day)}</span>
  })
export type ItemCellDiscontinuedProps = ItemCellRow
export const ItemCellDiscontinued = ({ row }: ItemCellDiscontinuedProps) =>
  O.match(discontinuedOn(row.original.stocking), {
    onNone: () => <NotSet />,
    onSome: (day) => <span className="tabular-nums">{DateTime.formatIsoDateUtc(day)}</span>
  })
export type ItemCellDimensionsProps = ItemCellRow
export const ItemCellDimensions = ({ row }: ItemCellDimensionsProps) =>
  O.match(row.original.dimensions, {
    onNone: () => <NotSet />,
    onSome: (size) => <span className="tabular-nums">{dimensionsText(size)}</span>
  })
// How many, and the preferred one by name; every vendor with its cost and lead time is in the editor.
export type ItemCellVendorsProps = ItemCellRow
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
export type ItemCellAddedProps = ItemCellRow
export const ItemCellAdded = ({ row }: ItemCellAddedProps) => {
  const registry = useAtomValue(registryOf)
  return (
    <span title={`${when(row.original.createdAt)} · ${row.original.createdBy}`}>
      {day(row.original.createdAt, apiNow(registry))} · {row.original.createdBy}
    </span>
  )
}
