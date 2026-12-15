/**
 * Every item an organization holds in today's `item` table, by SKU, read through the import store the handlers write
 * with. The one thing not to break: it reads what a confirm, a take-back or an edit stored, the truth these tests
 * check, which `GET /items` answered before that endpoint gave way to the catalog's model (`ItemsBySku`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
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
