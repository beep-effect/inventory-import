/**
 * Where `ItemRows` writes what one item's events say: the item's row, the copy a replace put aside, the record a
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

import type { ItemRowWrite } from "./values/ItemRowWrite.value.ts"

/**
 * What `ItemRowStore` does.
 *
 * @category services
 * @since 0.0.0
 */
export interface ItemRowStoreShape {
  /** Writes one item's writes, in order, each at most once by its place. */
  readonly write: (writes: ReadonlyArray<ItemRowWrite>) => Effect.Effect<void>
}

/**
 * Where the rows of items are stored, as `ItemRows` writes them.
 *
 * **Details**
 *
 * `write` is handed one item's writes in the order of its events, and writes them as one batch: on D1 one batch per
 * item, never across items. A write whose place was written before writes nothing, so a batch handed twice, whole or
 * in part, leaves what the first left.
 *
 * **Gotchas**
 *
 * It never fails: a store that cannot write dies, and the host hands the batch again (decision 19).
 *
 * @category services
 * @since 0.0.0
 */
export class ItemRowStore extends Context.Service<ItemRowStore, ItemRowStoreShape>()(
  "@inventory/catalog-domain/Item/ItemRowStore.port/ItemRowStore"
) {}
