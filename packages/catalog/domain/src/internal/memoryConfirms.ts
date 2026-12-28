/**
 * The import store in memory, what is read back of its confirms (the past imports, the items, the changes, what a
 * take-back would do) and the line of a write that failed. Its package's own: `ImportStoreMemory` in
 * `Catalog.memory.ts` is built from it, `ImportListStoreMemory` reads its two lists through it, and
 * `TakeBackPreviewStoreMemory` what a take-back would do.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Struct from "effect/Struct"

import { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import { ChangedItem } from "@inventory/catalog-contract/Import/values/ChangedItem.value"
import { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import { TakeBackState, changedItemsShown } from "@inventory/catalog-contract/Import/values/TakeBackState.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { Activity } from "@inventory/kernel/Activity"
import type { OrganizationId } from "@inventory/kernel/Ids"

import type { CatalogState } from "../Catalog.memory.ts"
import type { MemConfirm, MemItem, MemReplaced } from "../CatalogRows.memory.ts"
import type { ImportListStoreShape } from "../Import/ImportListStore.port.ts"
import type { ImportStoreShape } from "../Import/ImportStore.port.ts"
import { FailedWrite } from "../Import/values/FailedWrite.value.ts"
import type { PastImportListQuery } from "../Import/values/PastImportListQuery.value.ts"
import { TakeBackCounts } from "../Import/values/TakeBackCounts.value.ts"
import { splitPartOf } from "../values/SplitPart.value.ts"
import type { TwinParts } from "./memoryState.ts"
import { createdRowsOf, inForce, sameDraft } from "./memoryState.ts"

const byMoment = Order.mapInput(DateTime.Order, (confirm: MemConfirm) => confirm.at)

/** What a take-back reads of one organization's import: its confirms in force, and the items they wrote or replaced. */
type TakeBackRows = {
  readonly confirms: ReadonlyArray<MemConfirm>
  readonly live: (confirm: ConfirmId) => boolean
  readonly mine: ReadonlyArray<MemItem>
  readonly copies: ReadonlyArray<MemReplaced>
  readonly itemOf: (copy: MemReplaced) => O.Option<MemItem>
  readonly changedCreated: (kept: boolean) => ReadonlyArray<MemItem>
  readonly changedReplaced: (kept: boolean) => ReadonlyArray<MemItem>
}

/** Whose import a take-back is asked about. */
type TakeBackAsked = { readonly organizationId: OrganizationId; readonly importId: string }

/**
 * What a take-back of an import would do, asked of the confirms, items and copies the memory holds.
 *
 * @category models
 */
export interface MemoryTakeBackReads {
  readonly takeBackState: (asked: TakeBackAsked) => Effect.Effect<TakeBackState>
  readonly takeBackCounts: (asked: TakeBackAsked) => Effect.Effect<TakeBackCounts>
}

/**
 * Build the in-memory reads of what an import's confirms stored.
 *
 * @category constructors
 */
export const memoryConfirms = ({
  ref
}: Pick<TwinParts, "ref">): Pick<ImportStoreShape, "listPast" | "createdRows" | "storedAmong" | "failed" | "items"> &
  Pick<ImportListStoreShape, "changes"> &
  MemoryTakeBackReads => {
  const itemsOfOrg: {
    (organizationId: OrganizationId): (state: CatalogState) => ReadonlyArray<StoredItem>
    (state: CatalogState, organizationId: OrganizationId): ReadonlyArray<StoredItem>
  } = dual(2, (state: CatalogState, organizationId: OrganizationId): ReadonlyArray<StoredItem> =>
    A.sort(
      A.map(
        A.filter(state.items, (entry) => entry.organizationId === organizationId),
        (entry) => entry.item
      ),
      Order.mapInput(Order.String, (item: StoredItem) => item.sku)
    )
  )

  const takeBackRows: {
    (organizationId: OrganizationId, importId: string): (state: CatalogState) => TakeBackRows
    (state: CatalogState, organizationId: OrganizationId, importId: string): TakeBackRows
  } = dual(3, (state: CatalogState, organizationId: OrganizationId, importId: string): TakeBackRows => {
    const confirms = A.sort(
      A.filter(
        state.confirms,
        (confirm) => confirm.organizationId === organizationId && confirm.importId === importId && inForce(confirm)
      ),
      byMoment
    )
    const live = (confirm: ConfirmId): boolean => A.some(confirms, (entry) => entry.id === confirm)
    const mine = A.filter(
      state.items,
      (entry) => entry.organizationId === organizationId && entry.importId === importId
    )
    const copies = A.filter(
      state.replaced,
      (copy) => copy.organizationId === organizationId && copy.importId === importId
    )
    const itemOf = (copy: MemReplaced): O.Option<MemItem> =>
      A.findFirst(state.items, (entry) => entry.organizationId === organizationId && entry.item.id === copy.itemId)
    const changedCreated = (kept: boolean) =>
      A.filter(mine, (entry) => entry.item.revision > 1 && live(entry.confirm) !== kept)
    const changedReplaced = (kept: boolean) =>
      A.filterMap(
        A.filter(copies, (copy) => live(copy.confirm) !== kept),
        Filter.fromPredicateOption((copy) =>
          O.filter(itemOf(copy), (entry) => (kept ? !copy.restored : entry.item.revision !== copy.revisionAfter))
        )
      )
    return { confirms, live, mine, copies, itemOf, changedCreated, changedReplaced }
  })

  const takeBackState: MemoryTakeBackReads["takeBackState"] = Effect.fnUntraced(function* ({
    importId,
    organizationId
  }): Effect.fn.Return<TakeBackState> {
    const state = yield* Ref.get(ref)
    const { confirms, live, mine, copies, itemOf, changedCreated, changedReplaced } = takeBackRows(
      state,
      organizationId,
      importId
    )
    const changedOf = (kept: boolean): ReadonlyArray<MemItem> => {
      const created = changedCreated(kept)
      const replaced = changedReplaced(kept)
      const all = A.dedupeWith([...created, ...replaced], (a, b) => a.item.id === b.item.id)
      // An item with no recorded update sorts after every one that has one.
      const when = (entry: MemItem): O.Option<DateTime.Utc> => O.map(entry.updated, (update) => update.at)
      return A.sort(
        all,
        Order.combine(
          Order.flip(Order.mapInput(O.makeOrder(DateTime.Order), when)),
          Order.mapInput(Order.String, (entry: MemItem) => entry.item.sku)
        )
      )
    }
    const named = (rows: ReadonlyArray<MemItem>) =>
      A.map(A.take(rows, changedItemsShown), (entry) =>
        ChangedItem.make({
          sku: entry.item.sku,
          name: entry.item.name,
          changedBy: O.map(entry.updated, (update) => update.by),
          changedAt: O.map(entry.updated, (update) => update.at)
        })
      )
    const changed = changedOf(false)
    const kept = changedOf(true)
    const answer: TakeBackState = TakeBackState.make({
      confirms: A.map(confirms, (confirm) => confirm.id),
      removable: A.filter(mine, (entry) => entry.item.revision === 1 && live(entry.confirm)).length,
      restorable: A.filter(
        copies,
        (copy) => live(copy.confirm) && O.exists(itemOf(copy), (entry) => entry.item.revision === copy.revisionAfter)
      ).length,
      changed: named(changed),
      changedCount: changed.length,
      kept: named(kept),
      keptCount: kept.length
    })
    return answer
  })

  const listPast: ImportStoreShape["listPast"] = Effect.fn("ImportStore.listPast")(function* ({
    organizationId,
    limit
  }: PastImportListQuery): Effect.fn.Return<{ readonly imports: ReadonlyArray<PastImport>; readonly total: number }> {
    const state = yield* Ref.get(ref)
    // The last appended confirmation wins a tie, as the stored batch's rowid does.
    const confirmations = A.sort(
      A.filter(state.confirms, (confirm) => confirm.organizationId === organizationId),
      byMoment
    )
    const latest = R.fromIterableWith(
      confirmations.entries(),
      ([position, last]) => [last.importId, { last, position }] as const
    )
    const past = A.filterMap(
      A.filter(state.drafts, (entry) => entry.organizationId === organizationId),
      Filter.fromPredicateOption((entry) =>
        O.map(R.get(latest, entry.draft.id), ({ last, position }) => ({ entry, last, position }))
      )
    )
    const newest = A.sortWith(past, (row) => row.position, Order.flip(Order.Number))
    const listed = O.match(limit, { onNone: () => newest, onSome: (maximum) => A.take(newest, maximum) })
    const imports = A.map(listed, ({ entry, last }): PastImport =>
      PastImport.make({
        id: entry.draft.id,
        fileName: entry.draft.fileName,
        rowCount: entry.draft.rowCount,
        status: entry.draft.status,
        confirmedByName: last.byName,
        confirmedAt: last.at,
        items: A.filter(
          state.items,
          (item) => item.organizationId === organizationId && item.importId === entry.draft.id
        ).length,
        notImported: last.notImported
      })
    )
    return { imports, total: newest.length }
  })
  const createdRows: ImportStoreShape["createdRows"] = dual(2, (self: string, organizationId: OrganizationId) => {
    const perform: {
      (
        importId: string
      ): (
        organizationId: OrganizationId
      ) => Effect.Effect<ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>>
      (
        organizationId: OrganizationId,
        importId: string
      ): Effect.Effect<ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>>
    } = dual(
      2,
      Effect.fnUntraced(function* (
        organizationId: OrganizationId,
        importId: string
      ): Effect.fn.Return<ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>> {
        const state = yield* Ref.get(ref)
        return createdRowsOf(state, organizationId, importId)
      })
    )
    return perform(organizationId, self)
  })
  const changes: ImportListStoreShape["changes"] = Effect.fnUntraced(function* (
    organizationId: OrganizationId
  ): Effect.fn.Return<ReadonlyArray<ChangeRecord>> {
    const state = yield* Ref.get(ref)
    const mine = A.filter(state.changes, (entry) => entry.organizationId === organizationId)
    return A.filterMap(
      A.reverse(mine),
      Filter.fromPredicateOption((entry): O.Option<ChangeRecord> =>
        O.map(A.findFirst(state.drafts, sameDraft(organizationId, entry.importId)), (draft) =>
          ChangeRecord.make({
            importId: entry.importId,
            fileName: draft.draft.fileName,
            rowNumber: entry.rowNumber,
            part: splitPartOf(entry.part),
            sku: entry.sku,
            change: entry.change,
            decidedByName: entry.decidedByName,
            createdAt: entry.createdAt,
            // Taken back when its confirm was and the item it went into is gone, or was put back as it was.
            takenBack:
              A.some(state.confirms, (confirm) => confirm.id === entry.confirm && !inForce(confirm)) &&
              !A.some(
                state.items,
                (item) =>
                  item.organizationId === organizationId &&
                  item.confirm === entry.confirm &&
                  item.rowNumber === entry.rowNumber &&
                  item.part === entry.part
              ) &&
              !A.some(
                state.replaced,
                (copy) =>
                  copy.organizationId === organizationId &&
                  copy.confirm === entry.confirm &&
                  copy.rowNumber === entry.rowNumber &&
                  copy.part === entry.part &&
                  !copy.restored
              )
          })
        )
      )
    )
  })
  const storedAmong: ImportStoreShape["storedAmong"] = dual(
    2,
    (self: ReadonlyArray<string>, organizationId: OrganizationId) => {
      const perform: {
        (keys: ReadonlyArray<string>): (organizationId: OrganizationId) => Effect.Effect<ReadonlyArray<StoredItem>>
        (organizationId: OrganizationId, keys: ReadonlyArray<string>): Effect.Effect<ReadonlyArray<StoredItem>>
      } = dual(
        2,
        Effect.fnUntraced(function* (
          organizationId: OrganizationId,
          keys: ReadonlyArray<string>
        ): Effect.fn.Return<ReadonlyArray<StoredItem>> {
          const state = yield* Ref.get(ref)
          return A.filter(itemsOfOrg(state, organizationId), (item) => A.contains(keys, skuKey(item)))
        })
      )
      return perform(organizationId, self)
    }
  )
  // As the D1 store: only while nothing the attempt sent is stored, with the import's file name as its detail.
  const failed: ImportStoreShape["failed"] = Effect.fnUntraced(function* (
    write: FailedWrite
  ): Effect.fn.Return<boolean> {
    return yield* Ref.modify(ref, (state): readonly [boolean, CatalogState] => {
      const org = write.line.organizationId
      const ofOrg = A.filter(state.confirms, (confirm) => confirm.organizationId === org)
      const landed = FailedWrite.match(write, {
        Confirm: (tried) => A.some(ofOrg, (confirm) => A.contains(tried.confirms, confirm.id)),
        TakeBack: (tried) =>
          A.some(ofOrg, (confirm) => O.exists(confirm.takeBack, (taken) => taken.id === tried.takeBack))
      })
      const draft = A.findFirst(state.drafts, sameDraft(org, write.draft))
      if (landed || O.isNone(draft)) return [false, state]
      const said = Activity.make(Struct.assign(write.line, { detail: draft.value.draft.fileName }))
      return [true, Struct.assign(state, { activity: A.append(state.activity, said) })]
    })
  })
  const takeBackCounts: MemoryTakeBackReads["takeBackCounts"] = Effect.fnUntraced(function* ({
    importId,
    organizationId
  }): Effect.fn.Return<TakeBackCounts> {
    const state = yield* Ref.get(ref)
    const { changedCreated, changedReplaced } = takeBackRows(state, organizationId, importId)
    return TakeBackCounts.make({ kept: changedCreated(false).length, keptReplaced: changedReplaced(false).length })
  })
  const items: ImportStoreShape["items"] = Effect.fnUntraced(function* (
    organizationId: OrganizationId
  ): Effect.fn.Return<ReadonlyArray<StoredItem>> {
    const state = yield* Ref.get(ref)
    return itemsOfOrg(state, organizationId)
  })
  return {
    listPast,
    createdRows,
    changes,
    storedAmong,
    failed,
    takeBackState,
    takeBackCounts,
    items
  }
}
