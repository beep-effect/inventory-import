/**
 * The columns of `item` an item reader selects, keyed by their stored names. Apart from the row schema, so the row
 * schema imports no table and the table can derive its checks from it.
 *
 * @packageDocumentation
 */

import { item } from "../Item.table.ts"

/**
 * The columns of `item` that `ItemRow` reads, as a Drizzle selection keyed by their stored names, so a select or a
 * RETURNING built with Drizzle answers each under the name `ItemRow` decodes.
 *
 * @category constants
 */
export const itemSelection = {
  id: item.id,
  sku: item.sku,
  name: item.name,
  description: item.description,
  category: item.category,
  uom: item.uom,
  unitCost: item.unitCost,
  quantityOnHand: item.quantityOnHand,
  reorderPoint: item.reorderPoint,
  isActive: item.isActive,
  lotTracked: item.lotTracked,
  tags: item.tags,
  firstReceivedOn: item.firstReceivedOn,
  discontinuedOn: item.discontinuedOn,
  dimensions: item.dimensions,
  vendors: item.vendors,
  aisleLabel: item.aisleLabel,
  shelfCode: item.shelfCode,
  createdAt: item.createdAt,
  createdBy: item.createdBy,
  revision: item.revision
}
