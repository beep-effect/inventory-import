/**
 * `HeldItems` in memory: read from the state `ItemRows`' twin keeps (`ItemRowsMemory`), one database as on D1, where
 * each read is a `SELECT` of `itemRow` or `itemRowCopy` by the import.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"

import type { HeldItemsShape, HeldKey, ReplaceOf } from "./HeldItems.port.ts"
import { HeldItems } from "./HeldItems.port.ts"
import { ItemRowsMemory } from "./ItemRowStore.memory.ts"
import { HeldCreate } from "./values/HeldCreate.value.ts"
import { HeldReplace } from "./values/HeldReplace.value.ts"
import { ItemInstanceId } from "./values/ItemInstance.value.ts"
import type { ReplacedCopy } from "./values/ReplacedCopy.value.ts"

/**
 * Whether a copy is one of the import's in the organization: its item's instance reads as the organization's id and a
 * SKU's key (`ItemInstanceId`). One whose item is no longer stored is still read, and the item answers its restore
 * `Kept`.
 */
const copyOf =
  (key: HeldKey) =>
  (copy: ReplacedCopy): boolean =>
    copy.importId === key.importId &&
    O.exists(ItemInstanceId.decodeUnknownOption(copy.item), ([organizationId]) => organizationId === key.organizationId)

const madeBy =
  (replace: ReplaceOf) =>
  (copy: ReplacedCopy): boolean =>
    copy.item === replace.item && copy.replacedBy === replace.replacedBy

/**
 * `HeldItems` in memory, over the rows `ItemRows`' twin holds.
 *
 * @category layers
 */
export const HeldItemsMemory: Layer.Layer<HeldItems, never, ItemRowsMemory> = Layer.effect(
  HeldItems,
  Effect.gen(function* () {
    const { ref } = yield* ItemRowsMemory
    // The import's copies in the order they were written, put back or not.
    const copiesOf = (key: HeldKey) =>
      ref.pipe(
        Ref.get,
        Effect.map(({ copies }) => A.filter(copies, copyOf(key)))
      )
    const replaced: HeldItemsShape["replaced"] = Effect.fn("HeldItems.replaced")(function* (
      page: Parameters<HeldItemsShape["replaced"]>[0]
    ): Effect.fn.Return<ReadonlyArray<HeldReplace>> {
      const copies = yield* copiesOf(page)
      const older = O.match(page.before, {
        onNone: () => copies,
        onSome: (before) => (A.some(copies, madeBy(before)) ? A.takeWhile(copies, (copy) => !madeBy(before)(copy)) : [])
      })
      const held = A.reverse(A.filter(older, (copy) => !copy.restored))
      return A.map(A.take(held, page.take), (copy) => HeldReplace.make(copy))
    })
    const created: HeldItemsShape["created"] = Effect.fn("HeldItems.created")(function* (
      page: Parameters<HeldItemsShape["created"]>[0]
    ): Effect.fn.Return<ReadonlyArray<HeldCreate>> {
      const { rows } = yield* Ref.get(ref)
      const made = A.filter(
        rows.pipe(HashMap.values, A.fromIterable),
        (row) =>
          row.organizationId === page.organizationId &&
          row.importId === page.importId &&
          !O.exists(page.after, (after) => row.item <= after)
      )
      const byItem = A.sortWith(made, ({ item }) => item, Order.String)
      return A.map(A.take(byItem, page.take), (row) => HeldCreate.make(row))
    })
    const putAside: HeldItemsShape["putAside"] = Effect.fn("HeldItems.putAside")(function* (
      replace: Parameters<HeldItemsShape["putAside"]>[0]
    ): Effect.fn.Return<O.Option<string>> {
      const copies = yield* copiesOf(replace)
      return O.map(A.findFirst(copies, madeBy(replace)), ({ fields }) => fields)
    })
    return HeldItems.of({ replaced, created, putAside })
  })
)
