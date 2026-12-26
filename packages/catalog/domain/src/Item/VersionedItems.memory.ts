/**
 * `VersionedItems` in memory, over the twins of the stored items and of the model's rows. The two are read one after
 * the other, so a test of an edit landing between them belongs on D1.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"

import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { ImportStore } from "../Import/ImportStore.port.ts"
import { ItemRowStore } from "./ItemRowStore.port.ts"
import { itemKeyOf } from "./ItemText.schema.ts"
import type { VersionedItemsShape } from "./VersionedItems.port.ts"
import { VersionedItems } from "./VersionedItems.port.ts"
import { VersionedItem } from "./values/VersionedItem.value.ts"

/**
 * The organization's `items`, each with the version `ItemRowStore` holds of it now.
 *
 * @category programs
 */
export const withVersions = Effect.fn("VersionedItems.withVersions")(function* (input: {
  readonly organizationId: string
  readonly items: ReadonlyArray<StoredItem>
}): Effect.fn.Return<ReadonlyArray<VersionedItem>, StorageUnavailable, ItemRowStore> {
  const rows = yield* ItemRowStore
  const keyOf = (item: StoredItem) => itemKeyOf({ organizationId: input.organizationId, sku: skuKey(item) })
  const versions = yield* rows.versions(A.map(input.items, keyOf), input.organizationId)
  return A.map(input.items, (stored) => VersionedItem.make({ stored, version: HashMap.get(versions, keyOf(stored)) }))
})

/**
 * `VersionedItems` over the in-memory catalog and the in-memory rows of the model.
 *
 * @category layers
 */
export const VersionedItemsMemory: Layer.Layer<VersionedItems, never, ImportStore | ItemRowStore> = Layer.effect(
  VersionedItems,
  Effect.gen(function* () {
    const imports = yield* ImportStore
    const rows = yield* ItemRowStore
    const among: VersionedItemsShape["among"] = Effect.fn("VersionedItems.among")(function* ({
      organizationId,
      keys
    }): Effect.fn.Return<ReadonlyArray<VersionedItem>, StorageUnavailable> {
      const items = yield* imports.storedAmong(keys, organizationId)
      return yield* withVersions({ organizationId, items }).pipe(Effect.provideService(ItemRowStore, rows))
    })
    return VersionedItems.of({ among })
  })
)
