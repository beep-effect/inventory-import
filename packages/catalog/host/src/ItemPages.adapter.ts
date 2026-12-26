/**
 * `ItemPages` on D1: the Items page's questions asked of the rows the catalog's model writes (`itemRow`, which
 * `ItemRows` keeps), through the SQL of `itemPageReads`. Each column the table may filter or sort by is read
 * out of the row's record with SQLite's JSON functions, the search reads the `itemRowSearch` index the table's
 * triggers keep, and the creator is named from the member record. The one rule not to break: every read says the
 * organization, outside any filter's group.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as SqlSchema from "effect/sql/SqlSchema"

import { sql } from "drizzle-orm"

import type { D1 } from "@beep/d1/D1"
import type { D1Error } from "@beep/d1/D1Error"
import { Drizzle, drizzleReads } from "@beep/d1/Drizzle"

import { ModelItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ItemPagesShape } from "@inventory/catalog-domain/Item/ItemPages.port"
import { ItemPages } from "@inventory/catalog-domain/Item/ItemPages.port"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { itemRow } from "./ItemRow.table.ts"
import { $I } from "./internal/identity.ts"
import type { ItemSource } from "./internal/itemPageReads.ts"
import { itemPageReads } from "./internal/itemPageReads.ts"
import { StoredItemFromItemRow, isActiveRow, itemRowSelection, recorded } from "./internal/itemRowReads.ts"
import { storageRefused } from "./internal/storage.ts"

const sku = recorded("sku")

const itemRowSource: ItemSource = {
  table: itemRow,
  organizationId: itemRow.organizationId,
  columns: {
    name: recorded("name"),
    sku,
    description: recorded("description"),
    category: recorded("category"),
    uom: recorded("uom"),
    isActive: isActiveRow,
    lotTracked: recorded("lotTracked"),
    quantityOnHand: recorded("quantityOnHand"),
    unitCost: recorded("unitCost"),
    reorderPoint: recorded("reorderPoint"),
    firstReceivedOn: recorded("firstReceivedOn"),
    createdAt: itemRow.createdAt
  },
  key: itemRow.item,
  searchKey: sql`${itemRow}.rowid`,
  search: sql.raw("itemRowSearch"),
  selection: itemRowSelection,
  row: StoredItemFromItemRow
}

class BySkuAsked extends S.Opaque<BySkuAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    organizationId: OrganizationId,
    after: S.OptionFromNullOr(S.String),
    take: S.Int
  }).pipe($I.annotate("BySkuAsked", { description: "Whose items, after which SKU, and how many" }))
) {}

/**
 * `ItemPages` on D1: the page and the facets through the SQL of `itemPageReads`, and every item by SKU a page at a
 * time.
 *
 * @category layers
 */
export const ItemPagesD1: Layer.Layer<ItemPages, never, D1Client.D1Client | D1> = Layer.effect(
  ItemPages,
  Effect.gen(function* () {
    const query = yield* drizzleReads
    const reads = yield* itemPageReads(itemRowSource)

    // In SKU order, ignoring case as the page's SKU order does: the index's own order, so it is a walk, not a sort.
    const findBySku = SqlSchema.findAll({
      Request: BySkuAsked,
      Result: StoredItemFromItemRow,
      execute: ({ organizationId, after, take }) =>
        query((db) =>
          db
            .select(itemRowSelection)
            .from(itemRow)
            .where(
              sql`${itemRow.organizationId} = ${organizationId} AND (${after} IS NULL OR ${sku} COLLATE NOCASE > ${after})`
            )
            .orderBy(sql`${sku} COLLATE NOCASE`, itemRow.item)
            .limit(take)
        )
    })

    const bySku: ItemPagesShape["bySku"] = Effect.fn("ItemPages.bySku")(
      function* (asked): Effect.fn.Return<ReadonlyArray<StoredItem>, S.SchemaError | D1Error> {
        return yield* findBySku(BySkuAsked.make(asked))
      },
      storageRefused({ step: "ItemPages.bySku", during: "Read" })
    )

    const page: ItemPagesShape["page"] = Effect.fn("ItemPages.page")(function* ({
      organizationId,
      query: asked
    }): Effect.fn.Return<ModelItemPage, StorageUnavailable> {
      const result = yield* reads.page({ query: asked, organizationId })
      if (ModelItemPage.is(result)) return result
      return yield* Effect.die(Invariant.make({ message: "ItemPages read an item without its version" }))
    })
    const facets: ItemPagesShape["facets"] = reads.facets

    return ItemPages.of({ page, facets, bySku })
  })
).pipe(Layer.provide(Drizzle.layer))
