/**
 * Items read as a member through the catalog model, or directly from the import store when the test checks
 * the old table or its memory twin. The two stores give an item different ids. Only the model's id names it
 * on the Items page.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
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

import { Models } from "../../../src/server/Models.service.ts"
import { as } from "./app.ts"

/**
 * All of the member's items in SKU order. The client's entries stream follows the cursor until the last page.
 * Wait for the import's write or take-back before asking when the test needs its result.
 *
 * @category programs
 */
export const itemsAs = Effect.fn("test.itemsAs")(function* (
  memberId: string
): Effect.fn.Return<ReadonlyArray<StoredItem>, never, Models | Scope.Scope> {
  const member = yield* (yield* Models).catalogMember
  return yield* member.ItemsBySku.entries({}, { headers: R.singleton(actingAsHeader, memberId), take: 50 }).pipe(
    Stream.runCollect,
    as(memberId),
    Effect.orDie
  )
}, Effect.scoped)

/**
 * Every item in the import store for `organizationId`, for checks of that store itself.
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
