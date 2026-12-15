/**
 * The Items columns keep their widths, heading labels and order when filter counts change.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"

// Pixels, in the order the columns stand. The last number is the column's place in the queue to step aside when the
// page is short of room (lowest first); a column without one always shows.
/**
 * Initial widths for the columns in the item inventory.
 *
 * @category constants
 */
export const widths = {
  name: [200, O.none()],
  sku: [104, O.none()],
  category: [136, O.none()],
  uom: [84, O.none()],
  unitCost: [104, O.none()],
  quantityOnHand: [136, O.none()],
  reorderPoint: [116, O.some(7)],
  aisleLabel: [116, O.some(10)],
  shelfCode: [116, O.some(11)],
  isActive: [76, O.some(8)],
  lotTracked: [100, O.some(5)],
  tags: [150, O.some(3)],
  firstReceivedOn: [124, O.some(6)],
  discontinuedOn: [124, O.some(4)],
  dimensions: [176, O.some(2)],
  vendors: [232, O.some(9)],
  createdAt: [180, O.some(1)]
} as const satisfies Record<string, readonly [number, O.Option<number>]>
/**
 * A column with a configured width in the item inventory.
 *
 * @category models
 */
export type ColumnId = keyof typeof widths
/**
 * The inventory columns in their configured order.
 *
 * @category constants
 */
export const columnIds = R.keys(widths)
/**
 * Width reserved for opening an item’s editor from its row.
 *
 * @category constants
 */
export const editWidth = 48
/**
 * The page's two gutters and the table's frame, beside the columns.
 *
 * @category constants
 */
export const aroundTable = 74
// The list filters used all day sit in the toolbar, after the search box (`ItemsTableQuickFilters`). Every column that can be
// filtered, with every comparison and "all of" or "any of", is in the Filter menu beside it: a search in one column
// (only the name, only the SKU) is a text filter there.
/**
 * The item fields available as quick filters above the table.
 *
 * @category constants
 */
export const quickFilters = ["category", "uom"] as const
/**
 * The inventory column names shown in table controls.
 *
 * @category constants
 */
export const labels: Record<ColumnId, string> = {
  name: "Name",
  sku: "SKU",
  category: "Category",
  uom: "UoM",
  unitCost: "Unit cost",
  quantityOnHand: "Qty on hand",
  reorderPoint: "Reorder point",
  aisleLabel: "Aisle label",
  shelfCode: "Shelf code",
  isActive: "Active",
  lotTracked: "Lot tracked",
  tags: "Tags",
  firstReceivedOn: "First received",
  discontinuedOn: "Discontinued",
  dimensions: "Dimensions",
  vendors: "Vendors",
  createdAt: "Added"
}

/**
 * Columns used to keep the loading placeholder aligned with the inventory table.
 *
 * @category constants
 */
export const skeletonColumns = A.map(
  A.filter(
    columnIds,
    (id) => O.isNone(widths[id][1]) || id === "reorderPoint" || id === "isActive" || id === "vendors"
  ),
  (id) => ({ id, label: O.some(labels[id]), width: widths[id][0] })
)
