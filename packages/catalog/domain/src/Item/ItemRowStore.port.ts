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

import { $I } from "../internal/identity.ts"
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
   * item another organization's instance names is never made. In one batch a fresh edit updates the projected row,
   * writes its Activity line when the event carries audit, mirrors the change into the legacy item if present,
   * then marks the event. An older edit updates both rows without adding a line.
   */
  readonly write: {
    /**
     * Data-last. Set the other arguments before supplying the input.
     *
     * **Example** (Read the version after a batch writes an item)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     * import * as Effect from "effect/Effect"
     * import * as HashMap from "effect/HashMap"
     * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
     * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
     * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
     * import { WritePlace } from "@inventory/kernel/EventPlace"
     * import type { ItemRowStoreShape } from "@inventory/catalog-domain/Item/ItemRowStore.port"
     * import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
     * import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
     *
     * const item = "org-1/BOLT"
     * const write = ItemRowWrite.cases.Created.make({
     *   place: WritePlace.make({ stream: `Item/${item}`, seq: 1 }),
     *   row: ItemRow.make({
     *     item, organizationId: "org-1", createdBy: "ana", importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
     *     confirm: "plan-1", row: 2, part: 0, fields: '{"sku":"BOLT"}', version: "v1"
     *   }),
     *   at: DateTime.makeUnsafe(0)
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ItemRowStoreShape = yield* ItemRowStore
     *   yield* service.write("org-1")([write])
     *     return yield* service.versions([item], "org-1")
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(itemRowsMemory)))
     *
     * HashMap.size(after) // => 1
     * ```
     */
    (organizationId: string): (self: ReadonlyArray<ItemRowWrite>) => Effect.Effect<void, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Read the version after a batch writes an item)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     * import * as Effect from "effect/Effect"
     * import * as HashMap from "effect/HashMap"
     * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
     * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
     * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
     * import { WritePlace } from "@inventory/kernel/EventPlace"
     * import type { ItemRowStoreShape } from "@inventory/catalog-domain/Item/ItemRowStore.port"
     * import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
     * import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
     *
     * const item = "org-1/BOLT"
     * const write = ItemRowWrite.cases.Created.make({
     *   place: WritePlace.make({ stream: `Item/${item}`, seq: 1 }),
     *   row: ItemRow.make({
     *     item, organizationId: "org-1", createdBy: "ana", importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
     *     confirm: "plan-1", row: 2, part: 0, fields: '{"sku":"BOLT"}', version: "v1"
     *   }),
     *   at: DateTime.makeUnsafe(0)
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ItemRowStoreShape = yield* ItemRowStore
     *   yield* service.write([write], "org-1")
     *     return yield* service.versions([item], "org-1")
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(itemRowsMemory)))
     *
     * HashMap.size(after) // => 1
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
     * **Example** (Keep item versions scoped to their organization)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     * import * as Effect from "effect/Effect"
     * import * as HashMap from "effect/HashMap"
     * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
     * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
     * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
     * import { WritePlace } from "@inventory/kernel/EventPlace"
     * import type { ItemRowStoreShape } from "@inventory/catalog-domain/Item/ItemRowStore.port"
     * import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
     * import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
     *
     * const item = "org-1/BOLT"
     * const write = ItemRowWrite.cases.Created.make({
     *   place: WritePlace.make({ stream: `Item/${item}`, seq: 1 }),
     *   row: ItemRow.make({
     *     item, organizationId: "org-1", createdBy: "ana", importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
     *     confirm: "plan-1", row: 2, part: 0, fields: '{"sku":"BOLT"}', version: "v1"
     *   }),
     *   at: DateTime.makeUnsafe(0)
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ItemRowStoreShape = yield* ItemRowStore
     *   yield* service.write([write], "org-1")
     *     return yield* service.versions("org-2")([item])
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(itemRowsMemory)))
     *
     * HashMap.size(after) // => 0
     * ```
     */
    (
      organizationId: string
    ): (self: ReadonlyArray<ItemInstance>) => Effect.Effect<HashMap.HashMap<ItemInstance, Version>, StorageUnavailable>
    /**
     * Data-first. Pass the input before the other arguments.
     *
     * **Example** (Keep item versions scoped to their organization)
     *
     * ```ts
     * import * as DateTime from "effect/DateTime"
     * import * as Effect from "effect/Effect"
     * import * as HashMap from "effect/HashMap"
     * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
     * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
     * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
     * import { WritePlace } from "@inventory/kernel/EventPlace"
     * import type { ItemRowStoreShape } from "@inventory/catalog-domain/Item/ItemRowStore.port"
     * import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
     * import { itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
     *
     * const item = "org-1/BOLT"
     * const write = ItemRowWrite.cases.Created.make({
     *   place: WritePlace.make({ stream: `Item/${item}`, seq: 1 }),
     *   row: ItemRow.make({
     *     item, organizationId: "org-1", createdBy: "ana", importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
     *     confirm: "plan-1", row: 2, part: 0, fields: '{"sku":"BOLT"}', version: "v1"
     *   }),
     *   at: DateTime.makeUnsafe(0)
     * })
     *
     * const program = Effect.gen(function* () {
     *   const service: ItemRowStoreShape = yield* ItemRowStore
     *   yield* service.write([write], "org-1")
     *     return yield* service.versions([item], "org-2")
     * })
     * const after = await Effect.runPromise(program.pipe(Effect.provide(itemRowsMemory)))
     *
     * HashMap.size(after) // => 0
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
export class ItemRowStore extends Context.Service<ItemRowStore, ItemRowStoreShape>()($I.id("ItemRowStore")) {}
