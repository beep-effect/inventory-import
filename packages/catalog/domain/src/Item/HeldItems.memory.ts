/**
 * `HeldItems` in memory: read from the state `ItemRows`' twin keeps (`ItemRowsMemory`), one database as on D1, where
 * the read is two `SELECT`s of `itemRow` and `itemRowCopy` by the import.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import type { ImportKey } from "../values/ImportKey.id.ts"
import type { HeldItemsShape } from "./HeldItems.port.ts"
import { HeldItems } from "./HeldItems.port.ts"
import type { ItemRowsState } from "./ItemRowStore.memory.ts"
import { ItemRowsMemory } from "./ItemRowStore.memory.ts"
import { HeldByImport } from "./values/HeldByImport.value.ts"
import { ItemInstanceId } from "./values/ItemInstance.value.ts"

/** The import and organization a read is of. */
type ImportOf = { readonly organizationId: string; readonly importId: ImportKey }

/**
 * What the import's confirms wrote in the organization that a take-back can still reach: the stored rows it created
 * (in no order), and its copies not put back, in the order they were written. A copy is the organization's when its item's instance
 * reads as the organization's id and a SKU's key (`ItemInstanceId`); one whose item is no longer stored is still read, and the item answers its
 * restore `Kept`.
 *
 * @category getters
 */
export const heldIn: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Find the item created by the import)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { ItemRowsState } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { writeOnce } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
   * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   * import { WritePlace } from "@inventory/catalog-domain/Item/values/WritePlace.value"
   * import { heldIn } from "@inventory/catalog-domain/Item/HeldItems.memory"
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
   * const state = ItemRowsState.make({})
   * const written = writeOnce(state, write)
   * const after = heldIn({ organizationId: "org-1", importId: write.row.importId })(written)
   *
   * after.created[0]?.version // => "v1"
   * after.replaced // => []
   * ```
   */
  (key: ImportOf): (state: ItemRowsState) => HeldByImport
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Find the item created by the import)
   *
   * ```ts
   * import * as DateTime from "effect/DateTime"
   * import { ItemRowsState } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { writeOnce } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
   * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   * import { WritePlace } from "@inventory/catalog-domain/Item/values/WritePlace.value"
   * import { heldIn } from "@inventory/catalog-domain/Item/HeldItems.memory"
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
   * const state = ItemRowsState.make({})
   * const written = writeOnce(state, write)
   * const after = heldIn(written, { organizationId: "org-1", importId: write.row.importId })
   *
   * after.created[0]?.version // => "v1"
   * after.replaced // => []
   * ```
   */
  (state: ItemRowsState, key: ImportOf): HeldByImport
} = dual(2, (state: ItemRowsState, key: ImportOf): HeldByImport =>
  HeldByImport.make({
    created: state.rows.pipe(
      HashMap.values,
      A.fromIterable,
      A.filter((row) => row.organizationId === key.organizationId && row.importId === key.importId)
    ),
    replaced: A.filter(
      state.copies,
      (copy) =>
        copy.importId === key.importId &&
        !copy.restored &&
        O.exists(
          ItemInstanceId.decodeUnknownOption(copy.item),
          ([organizationId]) => organizationId === key.organizationId
        )
    )
  })
)

/**
 * `HeldItems` in memory, over the rows `ItemRows`' twin holds.
 *
 * @category layers
 */
export const HeldItemsMemory: Layer.Layer<HeldItems, never, ItemRowsMemory> = Layer.effect(
  HeldItems,
  Effect.gen(function* () {
    const { ref } = yield* ItemRowsMemory
    const ofImport: HeldItemsShape["ofImport"] = Effect.fn("HeldItems.ofImport")(function* (
      key: ImportOf
    ): Effect.fn.Return<HeldByImport> {
      const state = yield* Ref.get(ref)
      return heldIn(state, key)
    })
    return HeldItems.of({ ofImport })
  })
)
