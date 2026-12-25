/**
 * `ItemRowStore` in memory: the twin a test runs `ItemRows` on, and `ItemPages` over the same rows, which the Items
 * page's queries read. One state holds what the tables would, and a batch is one pure step from a state to the next,
 * as one organization's batch on D1 is one atomic batch. The one thing not to break: a write whose place is among the
 * marks writes nothing, as the D1 batch's statements are conditional on its marker row, and every write that is made
 * leaves its mark.
 *
 * **Details**
 *
 * Its own rows feed the Items page. When the catalog twin is present, it also receives fresh edits so its
 * take-back sees the changed revisions, and the rows themselves so its confirm keeps an edit of an item it has not
 * written yet. Two things `ItemPages` here does
 * not imitate, and a test of them belongs on D1: the search's forgiveness of one wrong letter and its ranking, and
 * the creator's name, which the D1 adapter reads from the member record (here the creator is named by their member
 * id).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import type * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"

import type { ItemFacets } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ModelItemPage } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import { WritePlace } from "@inventory/kernel/EventPlace"
import { ActivityId, MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { ImportLine } from "@inventory/kernel/ImportLine"
import { Invariant, ownValue } from "@inventory/kernel/Invariant"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../internal/identity.ts"
import { facetsOf, pageOf, storedItemOf } from "./ItemPage.rules.ts"
import type { ItemPagesShape } from "./ItemPages.port.ts"
import { ItemPages } from "./ItemPages.port.ts"
import type { ItemRowStoreShape } from "./ItemRowStore.port.ts"
import { ItemRowStore } from "./ItemRowStore.port.ts"
import { editLineId, onlyOfOrganization } from "./ItemRowWrite.rules.ts"
import type { Version } from "./ItemText.schema.ts"
import { LegacyMemory } from "./LegacyMemory.port.ts"
import { ItemInstance } from "./values/ItemInstance.value.ts"
import { ItemRow } from "./values/ItemRow.value.ts"
import { ItemRowWrite } from "./values/ItemRowWrite.value.ts"
import { ReplacedCopy } from "./values/ReplacedCopy.value.ts"

/**
 * When a stored item was created and how many changes it has had since
 *
 * **Details**
 *
 * What D1 keeps beside a row in its `createdAt` and `revision` columns: the date the create carries, or else its
 * commit time, and 1 as the create made it, one more for each replace, restore and edit.
 *
 * @see {@link RowStanding.Encoded} for the `createdAt` and `revision` fields
 * @category models
 */
export class RowStanding extends S.Opaque<RowStanding, { readonly brand: unique symbol }>()(
  S.Struct({
    createdAt: S.DateTimeUtc.pipe(
      S.annotateKey({ description: "When the item was created: the date its create carries, or else its commit" })
    ),
    revision: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      S.annotateKey({ description: "1 as the create made it, one more for each replace, restore and edit since" })
    )
  }).pipe(
    $I.annotate("RowStanding", {
      description: "When a stored item was created and how many changes it has had since"
    })
  )
) {}
export declare namespace RowStanding {
  /**
   * The `RowStanding` shape as it is encoded.
   *
   * @see {@link RowStanding} for the schema that checks the `createdAt` and `revision` fields
   * @category models
   */
  export interface Encoded {
    readonly createdAt: DateTime.Utc
    readonly revision: number
  }
}

/**
 * The item projection's in-memory records and write marks.
 *
 * **Details**
 *
 * What the item rows in memory hold: each stored item's row by its instance, when it was created and how many changes
 * it has had (`standing`, by the same instance), every copy a replace put aside in the order they were written, and
 * the edit lines by Activity id and the place of every write already made.
 *
 * @see {@link ItemRowsState.Encoded} for the encoded state
 * @category models
 */
export class ItemRowsState extends S.Opaque<ItemRowsState, { readonly brand: unique symbol }>()(
  S.Struct({
    rows: S.HashMap(ItemInstance, ItemRow).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    standing: S.HashMap(ItemInstance, RowStanding).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    copies: S.Array(ReplacedCopy).pipe(S.withConstructorDefault(Effect.sync(A.empty<ReplacedCopy>))),
    editLines: S.HashMap(ActivityId, ImportLine).pipe(S.withConstructorDefault(Effect.sync(HashMap.empty))),
    marks: S.HashSet(WritePlace).pipe(S.withConstructorDefault(Effect.sync(HashSet.empty)))
  }).pipe($I.annotate("ItemRowsState", { description: "The item projection's in-memory records and write marks." }))
) {}
export declare namespace ItemRowsState {
  /**
   * The `ItemRowsState` shape as it is encoded.
   *
   * @see {@link ItemRowsState} for the decoded state
   * @category models
   */
  export interface Encoded {
    readonly rows: HashMap.HashMap<ItemInstance.Encoded, ItemRow.Encoded>
    readonly standing: HashMap.HashMap<ItemInstance.Encoded, RowStanding.Encoded>
    readonly copies: ReadonlyArray<ReplacedCopy.Encoded>
    readonly editLines: HashMap.HashMap<ActivityId.Encoded, ImportLine.Encoded>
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
// One more change on a stored item: its revision goes up by one, as D1's `revision + 1` on the same row.
const changedOnce: {
  (item: ItemInstance): (standing: ItemRowsState["standing"]) => ItemRowsState["standing"]
  (standing: ItemRowsState["standing"], item: ItemInstance): ItemRowsState["standing"]
} = dual(2, (standing: ItemRowsState["standing"], item: ItemInstance): ItemRowsState["standing"] =>
  HashMap.modify(standing, item, (was) => RowStanding.make(Struct.assign(was, { revision: was.revision + 1 })))
)

const applied: {
  (write: ItemRowWrite): (state: ItemRowsState) => ItemRowsState
  (state: ItemRowsState, write: ItemRowWrite): ItemRowsState
} = dual(2, (state: ItemRowsState, write: ItemRowWrite): ItemRowsState =>
  ItemRowWrite.match(write, {
    Created: (w) =>
      Struct.assign(state, {
        rows: HashMap.set(state.rows, w.row.item, w.row),
        standing: HashMap.set(state.standing, w.row.item, RowStanding.make({ createdAt: w.at, revision: 1 }))
      }),
    Replaced: (w) =>
      Struct.assign(state, {
        rows: withRecord(state.rows, w.copy.item, w),
        standing: changedOnce(state.standing, w.copy.item),
        copies: A.append(state.copies, w.copy)
      }),
    Restored: (w) =>
      Struct.assign(state, {
        rows: withRecord(state.rows, w.item, w),
        standing: changedOnce(state.standing, w.item),
        copies: restoring(state, w)
      }),
    Removed: (w) =>
      Struct.assign(state, {
        rows: HashMap.remove(state.rows, w.item),
        standing: HashMap.remove(state.standing, w.item)
      }),
    Edited: (w) => {
      const line = O.all({
        row: HashMap.get(state.rows, w.item),
        audit: w.audit,
        id: editLineId(w),
        fields: ItemFields.FromJson.decodeOption(w.fields)
      })
      const lines = state.editLines
      return Struct.assign(state, {
        editLines: O.match(line, {
          onNone: () => lines,
          onSome: ({ row, audit, id, fields }) =>
            HashMap.set(
              lines,
              id,
              ImportLine.make({
                id,
                organizationId: OrganizationId.make(row.organizationId),
                actorId: MemberId.make(w.by),
                // The twin holds no members, so the line names the member by id where D1 reads the name.
                actorName: w.by,
                createdAt: w.at,
                operator: DisplayName.decodeOption(audit.operator),
                action: "ItemEdited",
                detail: "",
                fact: O.some(ActivityFact.cases.ItemEdited.make({ sku: fields.sku, name: fields.name }))
              })
            )
        }),
        rows: HashMap.modify(state.rows, w.item, (row) =>
          ItemRow.make(Struct.assign(row, { fields: w.fields, aisle: w.aisle, version: w.version }))
        ),
        standing: changedOnce(state.standing, w.item)
      })
    }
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
   * import * as DateTime from "effect/DateTime"
   * import * as HashMap from "effect/HashMap"
   * import { ItemRowsState } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
   * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   * import { WritePlace } from "@inventory/kernel/EventPlace"
   * import { writeOnce } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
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
   * import * as DateTime from "effect/DateTime"
   * import * as HashMap from "effect/HashMap"
   * import { ItemRowsState } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
   * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   * import { WritePlace } from "@inventory/kernel/EventPlace"
   * import { writeOnce } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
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
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import { ItemRowsState } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { writeOnce } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
   * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   * import { WritePlace } from "@inventory/kernel/EventPlace"
   * import { versionsIn } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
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
   * import * as DateTime from "effect/DateTime"
   * import * as O from "effect/Option"
   * import * as HashMap from "effect/HashMap"
   * import { ItemRowsState } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { writeOnce } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
   * import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
   * import { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
   * import { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
   * import { WritePlace } from "@inventory/kernel/EventPlace"
   * import { versionsIn } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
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
    const legacy = yield* Effect.serviceOption(LegacyMemory)
    // The marks and the legacy mirror are two Refs, so they commit together by running without interruption: the mirror
    // cannot fail, and an edit is never left marked written with its mirror unmade, as D1 writes both in one batch.
    const write: ItemRowStoreShape["write"] = dual(
      2,
      Effect.fnUntraced(function* (self: ReadonlyArray<ItemRowWrite>, organizationId: string): Effect.fn.Return<void> {
        yield* onlyOfOrganization(self, organizationId)
        const { edits, rows, wrote } = yield* Ref.modify(ref, (state) => {
          let fresh: ReadonlyArray<ItemRowWrite.Edited> = []
          const next = A.reduce(self, state, (before, change) => {
            const after = writeOnce(before, change)
            if (
              before !== after &&
              ItemRowWrite.guards.Edited(change) &&
              O.isSome(change.audit) &&
              HashMap.has(before.rows, change.item)
            )
              fresh = A.append(fresh, change)
            return after
          })
          return Tuple.make({ edits: fresh, rows: next, wrote: next !== state }, next)
        })
        if (O.isSome(legacy) && wrote) yield* legacy.value.mirror({ rows, edits })
      }, Effect.uninterruptible)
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

const bySkuOrder = Order.mapInput(Order.String, (item: StoredItem) => item.sku)

/**
 * `ItemPages` over the item rows in memory: an organization's rows, each with when it was created and its revision,
 * read as the Items page reads them.
 *
 * @category layers
 */
export const ItemPagesMemory: Layer.Layer<ItemPages, never, ItemRowsMemory> = Layer.effect(
  ItemPages,
  Effect.gen(function* () {
    const { ref } = yield* ItemRowsMemory
    const itemsOf = Effect.fn("ItemPages.itemsOf")(function* (
      organizationId: OrganizationId
    ): Effect.fn.Return<ReadonlyArray<StoredItem>> {
      const state = yield* Ref.get(ref)
      const rows = state.rows.pipe(
        HashMap.values,
        A.fromIterable,
        A.filter((row) => row.organizationId === organizationId)
      )
      const standing = A.filterMap(
        rows,
        Filter.fromPredicateOption((row: ItemRow) =>
          state.standing.pipe(
            HashMap.get(row.item),
            O.map((stood) => ({
              row,
              createdAt: stood.createdAt,
              createdBy: row.createdBy,
              revision: stood.revision
            }))
          )
        )
      )
      // A row's fields were checked when it was written, so one that no longer reads is a defect of the twin.
      return yield* Effect.forEach(standing, storedItemOf, { concurrency: 1 }).pipe(
        ownValue("ItemPages.itemsOf: a row the twin wrote no longer reads as an item")
      )
    })
    const page: ItemPagesShape["page"] = Effect.fn("ItemPages.page")(function* ({
      organizationId,
      query
    }): Effect.fn.Return<ModelItemPage> {
      const items = yield* itemsOf(organizationId)
      const result = pageOf(items, query)
      if (ModelItemPage.is(result)) return result
      return yield* Effect.die(Invariant.make({ message: "The memory page lost an item version" }))
    })
    const facets: ItemPagesShape["facets"] = Effect.fn("ItemPages.facets")(
      function* (organizationId): Effect.fn.Return<ItemFacets> {
        const items = yield* itemsOf(organizationId)
        return facetsOf(items)
      }
    )
    const bySku: ItemPagesShape["bySku"] = Effect.fn("ItemPages.bySku")(function* ({
      organizationId,
      after,
      take
    }): Effect.fn.Return<ReadonlyArray<StoredItem>> {
      const items = yield* itemsOf(organizationId)
      const sorted = A.sort(items, bySkuOrder)
      const past = O.match(after, {
        onNone: () => sorted,
        onSome: (sku) => A.filter(sorted, (item) => item.sku > sku)
      })
      return A.take(past, take)
    })
    return ItemPages.of({ page, facets, bySku })
  })
)

/**
 * `ItemRowStore` in memory with its own empty state, which a test reads through `ItemRowsMemory`, and `ItemPages`
 * over the same rows.
 *
 * @category layers
 */
export const itemRowsMemory: Layer.Layer<ItemRowStore | ItemPages | ItemRowsMemory> = Layer.merge(
  ItemRowStoreMemory,
  ItemPagesMemory
).pipe(Layer.provideMerge(ItemRowsMemory.layer))
