/**
 * The Items table on D1: one page of an organization's items and what the table's filters can offer, read from
 * the legacy table through the SQL every source of items shares (`itemPageReads`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"

import { sql } from "drizzle-orm"

import { Drizzle } from "@beep/d1/Drizzle"

import type { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import type { ItemStoreShape } from "@inventory/catalog-domain/Item/ItemStore.port"
import { ItemStore } from "@inventory/catalog-domain/Item/ItemStore.port"
import type { OrganizationId } from "@inventory/kernel/Ids"

import { item } from "./Item.table.ts"
import type { ItemSource } from "./internal/itemPageReads.ts"
import { itemPageReads } from "./internal/itemPageReads.ts"
import { StoredItemFromRow } from "./internal/itemRow.ts"
import { itemSelection } from "./internal/itemSelection.ts"

// Today's items: each column the table may filter or sort by is the stored column of that name, and the search index
// `itemSearch` holds each item's row under the item's rowid.
const itemSource: ItemSource = {
  table: item,
  organizationId: item.organizationId,
  columns: {
    name: item.name,
    sku: item.sku,
    description: item.description,
    category: item.category,
    uom: item.uom,
    isActive: item.isActive,
    lotTracked: item.lotTracked,
    quantityOnHand: item.quantityOnHand,
    unitCost: item.unitCost,
    reorderPoint: item.reorderPoint,
    firstReceivedOn: item.firstReceivedOn,
    createdAt: item.createdAt
  },
  key: item.id,
  searchKey: sql`${item}.rowid`,
  search: sql.raw("itemSearch"),
  selection: itemSelection,
  row: StoredItemFromRow
}

/**
 * `ItemStore` on D1: the page and facets, built with Drizzle.
 *
 * @category layers
 */
export const ItemStoreD1 = Layer.effect(
  ItemStore,
  Effect.gen(function* () {
    const reads = yield* itemPageReads(itemSource)

    const page: ItemStoreShape["page"] = dual(2, (self: ItemQuery, organizationId: OrganizationId) =>
      reads.page({ query: self, organizationId })
    )
    const facets: ItemStoreShape["facets"] = reads.facets
    return ItemStore.of({ page, facets })
  })
).pipe(Layer.provide(Drizzle.layer))
