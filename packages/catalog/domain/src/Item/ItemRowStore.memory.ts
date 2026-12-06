/**
 * `ItemRowStore` in memory: the twin a test runs `ItemRows` on. One state holds what the tables would, and a batch is
 * one pure step from a state to the next, as one organization's batch on D1 is one atomic batch. The one thing not to break:
 * a write whose place is among the marks writes nothing, as the D1 batch's statements are conditional on its marker
 * row, and every write that is made leaves its mark.
 *
 * **Details**
 *
 * It keeps its own rows, not the `items` the other twins share (`Catalog.memory.ts`): those are today's Items table,
 * with its integer revision, and the Items page reads them from the confirm's write until move 4 moves that read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"

import { Invariant } from "@inventory/kernel/Invariant"

import { $I } from "../internal/identity.ts"
import type { ItemRowStoreShape } from "./ItemRowStore.port.ts"
import { ItemRowStore } from "./ItemRowStore.port.ts"
import type { Version } from "./ItemText.schema.ts"
import { ItemInstance } from "./values/ItemInstance.value.ts"
import { ItemRow } from "./values/ItemRow.value.ts"
import { ItemRowWrite, isOfOrganization, itemOfWrite } from "./values/ItemRowWrite.value.ts"
import { ReplacedCopy } from "./values/ReplacedCopy.value.ts"
import { WritePlace } from "./values/WritePlace.value.ts"

/**
 * The item projection's in-memory records and write marks.
 *
 * **Details**
 *
 * What the item rows in memory hold: each stored item's row by its instance, every copy a replace put aside in the
 * order they were written, and the place of every write already made.
 *
 * @category models
 */
export class ItemRowsState extends S.Opaque<ItemRowsState, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: S.HashMap(ItemInstance, ItemRow).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    copies: S.Array(ReplacedCopy).pipe(S.withConstructorDefault(Effect.sync(A.empty<ReplacedCopy>))),
    marks: S.HashSet(WritePlace).pipe(S.withConstructorDefault(Effect.sync(HashSet.empty)))
  }).pipe($I.annotate("ItemRowsState", { description: "The item projection's in-memory records and write marks." }))
) {}
export declare namespace ItemRowsState {
  /**
   * The `ItemRowsState` shape as it is encoded.
   *
   * @category models
   */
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
    HashMap.modify(rows, item, (row) =>
      ItemRow.make(Struct.assign(row, { fields: record.fields, version: record.version }))
    )
)

/**
 * A restore marks the copy it put back: the one of that item and import that is not restored yet and whose replace
 * made the version the row is on.
 */
const restoring: {
  (write: ItemRowWrite.Restored): (state: ItemRowsState) => ReadonlyArray<ReplacedCopy>
  (state: ItemRowsState, write: ItemRowWrite.Restored): ReadonlyArray<ReplacedCopy>
} = dual(2, (state: ItemRowsState, write: ItemRowWrite.Restored): ReadonlyArray<ReplacedCopy> => {
  const now = state.rows.pipe(
    HashMap.get(write.item),
    O.map((row) => row.version)
  )
  return A.map(state.copies, (copy) =>
    copy.item === write.item && copy.importId === write.importId && !copy.restored && O.contains(now, copy.replacedBy)
      ? ReplacedCopy.make(Struct.assign(copy, { restored: true }))
      : copy
  )
})

/** One write made on the state, as its statements are on D1. */
const applied: {
  (write: ItemRowWrite): (state: ItemRowsState) => ItemRowsState
  (state: ItemRowsState, write: ItemRowWrite): ItemRowsState
} = dual(2, (state: ItemRowsState, write: ItemRowWrite): ItemRowsState =>
  ItemRowWrite.match(write, {
    Created: (w) => Struct.assign(state, { rows: HashMap.set(state.rows, w.row.item, w.row) }),
    Replaced: (w) =>
      Struct.assign(state, {
        rows: withRecord(state.rows, w.copy.item, w),
        copies: A.append(state.copies, w.copy)
      }),
    Restored: (w) => Struct.assign(state, { rows: withRecord(state.rows, w.item, w), copies: restoring(state, w) }),
    Removed: (w) => Struct.assign(state, { rows: HashMap.remove(state.rows, w.item) })
  })
)

/**
 * One write, made once: a write whose place is marked leaves the state as it is, and any other is made and marked.
 *
 * @category combinators
 */
export const writeOnce: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Apply a create event once)
   *
   * ```ts
   * import * as HashMap from "effect/HashMap"
   * import { ItemRowsState } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
   * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   * import { WritePlace } from "@inventory/catalog-domain/Item/values/WritePlace.value"
   * import { writeOnce } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   *
   * const item = "org-1/BOLT"
   * const write = ItemRowWrite.cases.Created.make({
   *   place: WritePlace.make({ stream: `Item/${item}`, seq: 1 }),
   *   row: ItemRow.make({
   *     item, organizationId: "org-1", createdBy: "ana", importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
   *     confirm: "plan-1", row: 2, part: 0, fields: '{"sku":"BOLT"}', version: "v1"
   *   })
   * })
   * const state = ItemRowsState.make({})
   * const after = writeOnce(write)(state)
   *
   * HashMap.size(after.rows) // => 1
   * writeOnce(after, write) === after // => true
   * ```
   */
  (write: ItemRowWrite): (state: ItemRowsState) => ItemRowsState
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Apply a create event once)
   *
   * ```ts
   * import * as HashMap from "effect/HashMap"
   * import { ItemRowsState } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
   * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   * import { WritePlace } from "@inventory/catalog-domain/Item/values/WritePlace.value"
   * import { writeOnce } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   *
   * const item = "org-1/BOLT"
   * const write = ItemRowWrite.cases.Created.make({
   *   place: WritePlace.make({ stream: `Item/${item}`, seq: 1 }),
   *   row: ItemRow.make({
   *     item, organizationId: "org-1", createdBy: "ana", importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
   *     confirm: "plan-1", row: 2, part: 0, fields: '{"sku":"BOLT"}', version: "v1"
   *   })
   * })
   * const state = ItemRowsState.make({})
   * const after = writeOnce(state, write)
   *
   * HashMap.size(after.rows) // => 1
   * writeOnce(after, write) === after // => true
   * ```
   */
  (state: ItemRowsState, write: ItemRowWrite): ItemRowsState
} = dual(2, (state: ItemRowsState, write: ItemRowWrite): ItemRowsState => {
  // The mark a write leaves is its place: its event's stream and number, as the D1 marker row is keyed.
  const mark = write.place
  return HashSet.has(state.marks, mark)
    ? state
    : Struct.assign(applied(state, write), { marks: HashSet.add(state.marks, mark) })
})

/**
 * The version each of `items` is on in one organization, read from the rows as the D1 store's `SELECT` reads them:
 * an item with no row of that organization is left out.
 *
 * @category getters
 */
export const versionsIn: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Read a newly created version in its organization)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import { ItemRowsState } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { writeOnce } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
   * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   * import { WritePlace } from "@inventory/catalog-domain/Item/values/WritePlace.value"
   * import { versionsIn } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   *
   * const item = "org-1/BOLT"
   * const write = ItemRowWrite.cases.Created.make({
   *   place: WritePlace.make({ stream: `Item/${item}`, seq: 1 }),
   *   row: ItemRow.make({
   *     item, organizationId: "org-1", createdBy: "ana", importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
   *     confirm: "plan-1", row: 2, part: 0, fields: '{"sku":"BOLT"}', version: "v1"
   *   })
   * })
   * const state = ItemRowsState.make({})
   * const written = writeOnce(state, write)
   * const after = versionsIn("org-1", [item])(written)
   *
   * const version = HashMap.get(after, item)
   * O.isSome(version) && version.value // => "v1"
   * ```
   */
  (
    organizationId: string,
    items: ReadonlyArray<ItemInstance>
  ): (state: ItemRowsState) => HashMap.HashMap<ItemInstance, Version>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Read a newly created version in its organization)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import { ItemRowsState } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { writeOnce } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
   * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   * import { WritePlace } from "@inventory/catalog-domain/Item/values/WritePlace.value"
   * import { versionsIn } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   *
   * const item = "org-1/BOLT"
   * const write = ItemRowWrite.cases.Created.make({
   *   place: WritePlace.make({ stream: `Item/${item}`, seq: 1 }),
   *   row: ItemRow.make({
   *     item, organizationId: "org-1", createdBy: "ana", importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"),
   *     confirm: "plan-1", row: 2, part: 0, fields: '{"sku":"BOLT"}', version: "v1"
   *   })
   * })
   * const state = ItemRowsState.make({})
   * const written = writeOnce(state, write)
   * const after = versionsIn(written, "org-1", [item])
   *
   * const version = HashMap.get(after, item)
   * O.isSome(version) && version.value // => "v1"
   * ```
   */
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
      A.filterMap(
        items,
        Filter.fromPredicateOption((item) =>
          state.rows.pipe(
            HashMap.get(item),
            O.filter((row) => row.organizationId === organizationId),
            O.map((row) => Tuple.make(item, row.version))
          )
        )
      )
    )
)

/**
 * What `ItemRowsMemory` holds: the state the twin keeps, as one `Ref`.
 *
 * @category services
 */
export interface ItemRowsMemoryShape {
  /** The rows, copies and marks, as the last batch left them. */
  readonly ref: Ref.Ref<ItemRowsState>
}

/**
 * The state the twin keeps. A test reads it to see what `ItemRows` stored.
 *
 * @category services
 */
export class ItemRowsMemory extends Context.Service<ItemRowsMemory, ItemRowsMemoryShape>()($I.id("ItemRowsMemory")) {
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
 */
export const itemRowsMemory: Layer.Layer<ItemRowStore | ItemRowsMemory> = ItemRowStoreMemory.pipe(
  Layer.provideMerge(ItemRowsMemory.layer)
)
