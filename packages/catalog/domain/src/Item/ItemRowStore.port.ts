/**
 * Where `ItemRows` writes what one organization's item events say: the item's row, the copy a replace put aside, the record a
 * take-back put back, and the removal. Read as a namespace named `ItemRowStore`. It speaks the model's own words: the
 * record is the item's one text and the version is the id of the change that made it, as the `Item` aggregate holds
 * them. What the stored table makes of either (its columns, today's `revision` number) is the adapter's, at its
 * layer. Each write carries the place of the event it came from, so a write handed twice is written once: on D1 a
 * marker row keyed by that place, every other statement conditional on its absence (decision 18).
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import type * as HashMap from "effect/HashMap"

import type { StorageUnavailable } from "@inventory/kernel/Storage"

import type { Version } from "./ItemText.schema.ts"
import type { ItemInstance } from "./values/ItemInstance.value.ts"
import type { ItemRowWrite } from "./values/ItemRowWrite.value.ts"

/**
 * What `ItemRowStore` does.
 *
 * @category services
 */
export interface ItemRowStoreShape {
  /**
   * Writes one organization's writes, of one item or several, in order, each at most once by its place. A write of an
   * item another organization's instance names is never made.
   */
  readonly write: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Set up a later call)
     *
     * ```ts
     * import type { ItemRowStoreShape } from "@inventory/catalog-domain/Item/ItemRowStore.port"
     *
     * const request = (service: ItemRowStoreShape, self: Parameters<ItemRowStoreShape["write"]>[0], organizationId: Parameters<ItemRowStoreShape["write"]>[1]) => service.write(organizationId)(self)
     *
     * typeof request
     * // => "function"
     * ```
     */
    (organizationId: string): (self: ReadonlyArray<ItemRowWrite>) => Effect.Effect<void, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Pass the input first)
     *
     * ```ts
     * import type { ItemRowStoreShape } from "@inventory/catalog-domain/Item/ItemRowStore.port"
     *
     * const request = (service: ItemRowStoreShape, self: Parameters<ItemRowStoreShape["write"]>[0], organizationId: Parameters<ItemRowStoreShape["write"]>[1]) => service.write(self, organizationId)
     *
     * typeof request
     * // => "function"
     * ```
     */
    (self: ReadonlyArray<ItemRowWrite>, organizationId: string): Effect.Effect<void, StorageUnavailable>
  }
  /**
   * The version each of the items is on now in one organization, as the last write left its row. An item with no row
   * there (never created, removed, or another organization's) is not in the answer.
   */
  readonly versions: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Set up a later call)
     *
     * ```ts
     * import type { ItemRowStoreShape } from "@inventory/catalog-domain/Item/ItemRowStore.port"
     *
     * const request = (service: ItemRowStoreShape, self: Parameters<ItemRowStoreShape["versions"]>[0], organizationId: Parameters<ItemRowStoreShape["versions"]>[1]) => service.versions(organizationId)(self)
     *
     * typeof request
     * // => "function"
     * ```
     */
    (
      organizationId: string
    ): (self: ReadonlyArray<ItemInstance>) => Effect.Effect<HashMap.HashMap<ItemInstance, Version>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Pass the input first)
     *
     * ```ts
     * import type { ItemRowStoreShape } from "@inventory/catalog-domain/Item/ItemRowStore.port"
     *
     * const request = (service: ItemRowStoreShape, self: Parameters<ItemRowStoreShape["versions"]>[0], organizationId: Parameters<ItemRowStoreShape["versions"]>[1]) => service.versions(self, organizationId)
     *
     * typeof request
     * // => "function"
     * ```
     */
    (
      self: ReadonlyArray<ItemInstance>,
      organizationId: string
    ): Effect.Effect<HashMap.HashMap<ItemInstance, Version>, StorageUnavailable>
  }
}

/**
 * Where the rows of items are stored, as `ItemRows` writes them.
 *
 * **Details**
 *
 * `versions` reads what the rows hold now; the confirm planner stages it with a plan, so a batch later replaces an item
 * only on the version the person reviewed against.
 *
 * `write` is handed one organization's writes, as `ItemRows` (keyed by the organization) batches them: up to 100 of
 * its events, of several items, each item's in the order of its events. It writes them as one batch: on D1 one atomic
 * batch, every statement naming that organization. A write whose place was written before writes nothing, so a batch
 * handed twice, whole or in part, or one that overlaps a later batch, leaves what the first left.
 *
 * **Gotchas**
 *
 * It never fails: a store that cannot write dies, and the host hands the batch again (decision 19). A write of an item
 * whose instance names another organization, or a create whose row names one, dies too: it is a routing defect, and
 * nothing of it is written.
 *
 * @category services
 */
export class ItemRowStore extends Context.Service<ItemRowStore, ItemRowStoreShape>()(
  "@inventory/catalog-domain/Item/ItemRowStore.port/ItemRowStore"
) {}
