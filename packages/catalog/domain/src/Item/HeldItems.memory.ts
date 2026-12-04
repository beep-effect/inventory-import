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
import * as S from "effect/Schema"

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
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { heldIn } from "@inventory/catalog-domain/Item/HeldItems.memory"
   *
   * const apply = (state: Parameters<typeof heldIn>[0], key: Parameters<typeof heldIn>[1]) => heldIn(key)(state)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (key: ImportOf): (state: ItemRowsState) => HeldByImport
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { heldIn } from "@inventory/catalog-domain/Item/HeldItems.memory"
   *
   * const apply = (state: Parameters<typeof heldIn>[0], key: Parameters<typeof heldIn>[1]) => heldIn(state, key)
   *
   * typeof apply
   * // => "function"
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
          S.decodeUnknownOption(ItemInstanceId)(copy.item),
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
