/**
 * Every item an organization holds in today's `item` table, by SKU, read through the import store the handlers write
 * with. The one thing not to break: it reads what a confirm, a take-back or an edit stored, the truth these tests
 * check, which `GET /items` answered before that endpoint gave way to the catalog's model (`ItemsBySku`). And the id
 * the Items page names an item by, which an edit is sent with: the one `ItemsPage` gives, never the `item` table's.
 * The confirmed imports are read the same way, since `GET /imports/past` gave way to the model's `PastImports`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { pastImportsShown } from "@inventory/catalog-contract/Import/Import.read"
import type { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import { PastImportListQuery } from "@inventory/catalog-domain/Import/values/PastImportListQuery.value"
import { itemIdOf } from "@inventory/catalog-domain/Item/ItemPage.rules"
import { itemInstanceOf } from "@inventory/catalog-domain/Item/values/ItemInstance.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

/**
 * Every item `organizationId` holds, by SKU (the seeded members Marcus, Priya and Dana are of `org_prairie`).
 *
 * @category programs
 */
export const storedItems = Effect.fn("test.storedItems")(function* (
  organizationId: string
): Effect.fn.Return<ReadonlyArray<StoredItem>, StorageUnavailable, ImportStore> {
  const store = yield* ImportStore
  return yield* store.items(OrganizationId.make(organizationId))
})

/**
 * The confirmed imports of `organizationId` as the first screen lists them: the newest, last confirmed first, each
 * with its items counted from what is stored.
 *
 * @category programs
 */
export const pastImportsOf = Effect.fn("test.pastImportsOf")(function* (
  organizationId: string
): Effect.fn.Return<ReadonlyArray<PastImport>, StorageUnavailable, ImportStore> {
  const store = yield* ImportStore
  const listed = yield* store.listPast(
    PastImportListQuery.make({
      organizationId: OrganizationId.make(organizationId),
      limit: O.some(pastImportsShown)
    })
  )
  return listed.imports
})

/**
 * The id the Items page names an item of `organizationId` by: the one the catalog's model's `ItemsPage` gives it,
 * worked out from its SKU's key. An edit on a server that runs the model is sent with this id; the `item` table's own
 * id names nothing there.
 *
 * @category converting
 */
export const pageIdOf = (item: { readonly organizationId: string; readonly sku: string }): ItemId =>
  itemIdOf(itemInstanceOf({ organizationId: item.organizationId, sku: skuKey(item) }))
