/**
 * `ItemRowStore` in memory: the twin a test runs `ItemRows` on. One state holds what the tables would, and a batch is
 * one pure step from a state to the next, as one organization's batch on D1 is one atomic batch. The one thing not to break:
 * a write whose place is among the marks writes nothing, as the D1 batch's statements are conditional on its marker
 * row, and every write that is made leaves its mark.
 *
 * It keeps its own rows, not the `items` the other twins share (`Catalog.memory.ts`): those are today's Items table,
 * with its integer revision, and the Items page reads them from the confirm's write until move 4 moves that read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { Invariant } from "@inventory/kernel/Invariant"

import type { ItemRowStoreShape } from "./ItemRowStore.port.ts"
import { ItemRowStore } from "./ItemRowStore.port.ts"
import type { Version } from "./ItemText.schema.ts"
import { ItemInstance } from "./values/ItemInstance.value.ts"
import { ItemRow } from "./values/ItemRow.value.ts"
import { ItemRowWrite, isOfOrganization, itemOfWrite } from "./values/ItemRowWrite.value.ts"
import { ReplacedCopy } from "./values/ReplacedCopy.value.ts"
import { WritePlace } from "./values/WritePlace.value.ts"

/**
 * What the item rows in memory hold: each stored item's row by its instance, every copy a replace put aside in the
 * order they were written, and the place of every write already made.
 *
 * @category models
 * @since 0.0.0
 */
export class ItemRowsState extends S.Opaque<ItemRowsState, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: S.HashMap(ItemInstance, ItemRow).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    copies: S.Array(ReplacedCopy).pipe(S.withConstructorDefault(Effect.sync(A.empty<ReplacedCopy>))),
    marks: S.HashSet(WritePlace).pipe(S.withConstructorDefault(Effect.sync(HashSet.empty)))
  }).annotate({ identifier: "ItemRowsState", description: "The item projection's in-memory records and write marks." })
) {}
/** The item projection state on the wire. */
export declare namespace ItemRowsState {
  export interface Encoded {
    readonly rows: HashMap.HashMap<ItemInstance.Encoded, ItemRow.Encoded>
    readonly copies: ReadonlyArray<ReplacedCopy.Encoded>
    readonly marks: HashSet.HashSet<WritePlace.Encoded>
  }
}

const empty = ItemRowsState.make({})

/** The row of `item` with the record and version given; no row, nothing changes. */
const withRecord: {
  (
    item: ItemInstance,
    record: { readonly fields: string; readonly version: string }
  ): (rows: ItemRowsState["rows"]) => ItemRowsState["rows"]
  (
    rows: ItemRowsState["rows"],
    item: ItemInstance,
    record: { readonly fields: string; readonly version: string }
  ): ItemRowsState["rows"]
} = dual(
  3,
  (
    rows: ItemRowsState["rows"],
    item: ItemInstance,
    record: { readonly fields: string; readonly version: string }
  ): ItemRowsState["rows"] =>
    HashMap.modify(rows, item, (row) => ItemRow.make({ ...row, fields: record.fields, version: record.version }))
)

/**
 * A restore marks the copy it put back: the one of that item and import that is not restored yet and whose replace
 * made the version the row is on.
 */
const restoring: {
  (write: ItemRowWrite.Restored): (state: ItemRowsState) => ReadonlyArray<ReplacedCopy>
  (state: ItemRowsState, write: ItemRowWrite.Restored): ReadonlyArray<ReplacedCopy>
} = dual(2, (state: ItemRowsState, write: ItemRowWrite.Restored): ReadonlyArray<ReplacedCopy> => {
  const now = O.map(HashMap.get(state.rows, write.item), (row) => row.version)
  return A.map(state.copies, (copy) =>
    copy.item === write.item && copy.importId === write.importId && !copy.restored && O.contains(now, copy.replacedBy)
      ? ReplacedCopy.make({ ...copy, restored: true })
      : copy
  )
})

/** One write made on the state, as its statements are on D1. */
const applied: {
  (write: ItemRowWrite): (state: ItemRowsState) => ItemRowsState
  (state: ItemRowsState, write: ItemRowWrite): ItemRowsState
} = dual(2, (state: ItemRowsState, write: ItemRowWrite): ItemRowsState =>
  ItemRowWrite.match(write, {
    Created: (w) => ({ ...state, rows: HashMap.set(state.rows, w.row.item, w.row) }),
    Replaced: (w) => ({
      ...state,
      rows: withRecord(state.rows, w.copy.item, w),
      copies: A.append(state.copies, w.copy)
    }),
    Restored: (w) => ({ ...state, rows: withRecord(state.rows, w.item, w), copies: restoring(state, w) }),
    Removed: (w) => ({ ...state, rows: HashMap.remove(state.rows, w.item) })
  })
)

/**
 * One write, made once: a write whose place is marked leaves the state as it is, and any other is made and marked.
 *
 * @category behavior
 * @since 0.0.0
 */
export const writeOnce: {
  (write: ItemRowWrite): (state: ItemRowsState) => ItemRowsState
  (state: ItemRowsState, write: ItemRowWrite): ItemRowsState
} = dual(2, (state: ItemRowsState, write: ItemRowWrite): ItemRowsState => {
  // The mark a write leaves is its place: its event's stream and number, as the D1 marker row is keyed.
  const mark = write.place
  return HashSet.has(state.marks, mark) ? state : { ...applied(state, write), marks: HashSet.add(state.marks, mark) }
})

/**
 * The version each of `items` is on in one organization, read from the rows as the D1 store's `SELECT` reads them:
 * an item with no row of that organization is left out.
 *
 * @category behavior
 * @since 0.0.0
 */
export const versionsIn: {
  (
    organizationId: string,
    items: ReadonlyArray<ItemInstance>
  ): (state: ItemRowsState) => HashMap.HashMap<ItemInstance, Version>
  (
    state: ItemRowsState,
    organizationId: string,
    items: ReadonlyArray<ItemInstance>
  ): HashMap.HashMap<ItemInstance, Version>
} = dual(
  3,
  (
    state: ItemRowsState,
    organizationId: string,
    items: ReadonlyArray<ItemInstance>
  ): HashMap.HashMap<ItemInstance, Version> =>
    HashMap.fromIterable(
      A.getSomes(
        A.map(items, (item) =>
          O.map(
            O.filter(HashMap.get(state.rows, item), (row) => row.organizationId === organizationId),
            (row) => Tuple.make(item, row.version)
          )
        )
      )
    )
)

/**
 * What `ItemRowsMemory` holds: the state the twin keeps, as one `Ref`.
 *
 * @category services
 * @since 0.0.0
 */
export interface ItemRowsMemoryShape {
  /** The rows, copies and marks, as the last batch left them. */
  readonly ref: Ref.Ref<ItemRowsState>
}

/**
 * The state the twin keeps. A test reads it to see what `ItemRows` stored.
 *
 * @category services
 * @since 0.0.0
 */
export class ItemRowsMemory extends Context.Service<ItemRowsMemory, ItemRowsMemoryShape>()(
  "@inventory/catalog-domain/Item/ItemRowStore.memory/ItemRowsMemory"
) {
  /** No rows, no copies, no marks. */
  static readonly layer: Layer.Layer<ItemRowsMemory> = Layer.effect(
    ItemRowsMemory,
    Effect.gen(function* () {
      const ref: ItemRowsMemoryShape["ref"] = yield* Ref.make(empty)
      return ItemRowsMemory.of({ ref })
    })
  )
}

/**
 * `ItemRowStore` in memory: a batch is made in order, all at once, and a batch with a write of another organization's
 * item dies with nothing made.
 *
 * @category layers
 * @since 0.0.0
 */
export const ItemRowStoreMemory: Layer.Layer<ItemRowStore, never, ItemRowsMemory> = Layer.effect(
  ItemRowStore,
  Effect.gen(function* () {
    const { ref } = yield* ItemRowsMemory
    const write: ItemRowStoreShape["write"] = dual(
      2,
      Effect.fnUntraced(function* (self: ReadonlyArray<ItemRowWrite>, organizationId: string): Effect.fn.Return<void> {
        // As on D1, a batch with a write of another organization's item is a routing defect, and none of it is made.
        const stray = A.findFirst(self, (w) => !isOfOrganization(w, organizationId))
        if (O.isSome(stray))
          return yield* Effect.die(
            Invariant.make({ message: `ItemRows handed ${itemOfWrite(stray.value)} under ${organizationId}` })
          )
        yield* Ref.update(ref, (state) => A.reduce(self, state, writeOnce))
      })
    )
    const versions: ItemRowStoreShape["versions"] = dual(
      2,
      Effect.fnUntraced(function* (
        self: ReadonlyArray<ItemInstance>,
        organizationId: string
      ): Effect.fn.Return<HashMap.HashMap<ItemInstance, Version>> {
        const state = yield* Ref.get(ref)
        return versionsIn(state, organizationId, self)
      })
    )
    return ItemRowStore.of({ write, versions })
  })
)

/**
 * `ItemRowStore` in memory with its own empty state, which a test reads through `ItemRowsMemory`.
 *
 * @category layers
 * @since 0.0.0
 */
export const itemRowsMemory: Layer.Layer<ItemRowStore | ItemRowsMemory> = ItemRowStoreMemory.pipe(
  Layer.provideMerge(ItemRowsMemory.layer)
)
