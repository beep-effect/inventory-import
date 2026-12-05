/**
 * The import store in memory, what its confirms left: the confirm and the take-back themselves, and what is read
 * back of them (the past imports, the outcomes, the changes, the history). Its package's own: `ImportStoreMemory` in
 * `Catalog.memory.ts` is built from it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { Change, changeDecidedBy } from "@inventory/catalog-contract/Import/values/Change.value"
import { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import { ChangedItem } from "@inventory/catalog-contract/Import/values/ChangedItem.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import type { RowOutcome } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { outcomeOf } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { TakeBackState, changedItemsShown } from "@inventory/catalog-contract/Import/values/TakeBackState.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { Activity } from "@inventory/kernel/Activity"
import type { OrganizationId } from "@inventory/kernel/Ids"

import type { CatalogState } from "../Catalog.memory.ts"
import type { MemConfirm, MemItem, MemOutcome, MemReplaced } from "../CatalogRows.memory.ts"
import type { ImportStoreShape } from "../Import/ImportStore.port.ts"
import { takeBackCounts as sumTakeBackHistory } from "../Import/TakeBackHistory.rules.ts"
import type { ConfirmWrite } from "../Import/values/ConfirmWrite.value.ts"
import type { Confirmed } from "../Import/values/Confirmed.value.ts"
import { failedAction } from "../Import/values/FailedKind.value.ts"
import { FailedWrite } from "../Import/values/FailedWrite.value.ts"
import type { PastImportListQuery } from "../Import/values/PastImportListQuery.value.ts"
import { TakeBackCounts } from "../Import/values/TakeBackCounts.value.ts"
import type { TakeBackWrite } from "../Import/values/TakeBackWrite.value.ts"
import type { TookBack } from "../Import/values/TookBack.value.ts"
import { FlagsText } from "../values/FlagsText.value.ts"
import { splitPartOf } from "../values/SplitPart.value.ts"
import type { TwinParts } from "./memoryState.ts"
import { inForce, sameDraft } from "./memoryState.ts"
import { commitStep, takeBackStep } from "./memorySteps.ts"
import { ownValue } from "./ownValue.ts"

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

/**
 * Build the in-memory operations for confirming an import and taking it back.
 *
 * @category constructors
 */
export const memoryConfirms = ({
  ref
}: TwinParts): Pick<
  ImportStoreShape,
  | "listPast"
  | "createdRows"
  | "changes"
  | "storedAmong"
  | "fixed"
  | "commit"
  | "takeBack"
  | "failed"
  | "confirmFailed"
  | "history"
  | "takeBackState"
  | "takeBackCounts"
  | "outcomes"
  | "items"
> => {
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

  const historyIn: {
    (importId: string): (organizationId: OrganizationId) => Effect.Effect<ReadonlyArray<ImportEvent>>
    (organizationId: OrganizationId, importId: string): Effect.Effect<ReadonlyArray<ImportEvent>>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      organizationId: OrganizationId,
      importId: string
    ): Effect.fn.Return<ReadonlyArray<ImportEvent>> {
      const state = yield* Ref.get(ref)
      const confirms = A.sort(
        A.filter(
          state.confirms,
          (confirm) => confirm.organizationId === organizationId && confirm.importId === importId
        ),
        byMoment
      )
      const takeBackId = (confirm: MemConfirm): O.Option<string> => O.map(confirm.takeBack, (taken) => taken.id)
      // One take-back can reverse several confirms: it is one event, with the sums over every confirm it reversed.
      const sameTakeBack = (row: MemConfirm) =>
        A.filter(confirms, (other) => O.isSome(takeBackId(row)) && Eq.equals(takeBackId(other), takeBackId(row)))
      const events = A.flatMap(confirms, (row): ReadonlyArray<ImportEvent> => [
        ImportEvent.cases.Confirmed.make({
          batchId: row.id,
          by: row.byName,
          at: row.at,
          created: row.created,
          updated: row.updated,
          already: row.already,
          notImported: row.notImported
        }),
        ...O.match(row.takeBack, {
          onNone: A.empty<ImportEvent>,
          onSome: (taken): ReadonlyArray<ImportEvent> =>
            O.exists(A.head(sameTakeBack(row)), (first) => first.id === row.id)
              ? [
                  ImportEvent.cases.TakenBack.make({
                    batchId: row.id,
                    by: taken.byName,
                    at: taken.at,
                    ...sumTakeBackHistory(
                      A.filterMap(
                        sameTakeBack(row),
                        Filter.fromPredicateOption((same) => same.takeBack)
                      )
                    )
                  })
                ]
              : []
        })
      ])
      return A.sort(
        events,
        Order.mapInput(DateTime.Order, (event: ImportEvent) => event.at)
      )
    })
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

  const takeBackState: ImportStoreShape["takeBackState"] = dual(
    2,
    Effect.fnUntraced(function* (importId: string, organizationId: OrganizationId): Effect.fn.Return<TakeBackState> {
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
  )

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
    const latest = R.fromEntries(A.map(confirmations, (last, position) => [last.importId, { last, position }] as const))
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
        return A.map(
          A.filter(
            state.outcomes,
            (row) =>
              row.organizationId === organizationId && row.importId === importId && OutcomeKind.is.Created(row.outcome)
          ),
          (row) => ({ rowNumber: row.rowNumber, part: row.part })
        )
      })
    )
    return perform(organizationId, self)
  })
  const changes: ImportStoreShape["changes"] = Effect.fnUntraced(function* (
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
  const fixed: ImportStoreShape["fixed"] = dual(2, (self: string, organizationId: OrganizationId) => {
    const perform: {
      (
        importId: string
      ): (organizationId: OrganizationId) => Effect.Effect<{ readonly rows: number; readonly cells: number }>
      (
        organizationId: OrganizationId,
        importId: string
      ): Effect.Effect<{ readonly rows: number; readonly cells: number }>
    } = dual(
      2,
      Effect.fnUntraced(function* (
        organizationId: OrganizationId,
        importId: string
      ): Effect.fn.Return<{ readonly rows: number; readonly cells: number }> {
        const state = yield* Ref.get(ref)
        // Only the changes of the confirm in force, the newest (the outcomes are its), as D1 counts them: a confirm
        // taken back and made again wrote its own, and the result never adds the two up.
        const inForce = A.last(
          A.sort(
            A.filter(
              state.confirms,
              (confirm) => confirm.organizationId === organizationId && confirm.importId === importId
            ),
            Order.combine(
              byMoment,
              Order.mapInput(Order.String, (confirm: MemConfirm) => confirm.id)
            )
          )
        )
        const written = A.filter(
          state.changes,
          (entry) =>
            entry.organizationId === organizationId &&
            entry.importId === importId &&
            O.exists(inForce, (confirm) => confirm.id === entry.confirm) &&
            changeDecidedBy(entry.change) === "Rule" &&
            Change.guards.AppliedByRule(entry.change) &&
            A.some(
              state.outcomes,
              (row) =>
                row.organizationId === organizationId &&
                row.importId === importId &&
                row.rowNumber === entry.rowNumber &&
                row.part === entry.part &&
                (OutcomeKind.is.Created(row.outcome) || OutcomeKind.is.Updated(row.outcome))
            )
        )
        return {
          rows: A.dedupe(A.map(written, (entry) => `${entry.rowNumber}.${entry.part}`)).length,
          cells: written.length
        }
      })
    )
    return perform(organizationId, self)
  })
  const commit: ImportStoreShape["commit"] = Effect.fnUntraced(function* (
    write: ConfirmWrite
  ): Effect.fn.Return<Confirmed, S.SchemaError> {
    const unsaved = yield* Effect.forEach(
      R.toEntries(write.unsaved.set),
      ([rowId, decision]) => Effect.map(S.encodeEffect(FlagsText)(decision), (json) => ({ rowId, json, decision })),
      { concurrency: 1 }
    )
    return yield* Ref.modify(ref, (state) => commitStep(state, write, unsaved))
  }, ownValue("ImportStore.commit: an unsaved decision did not encode"))
  const takeBack: ImportStoreShape["takeBack"] = Effect.fnUntraced(function* (
    write: TakeBackWrite
  ): Effect.fn.Return<TookBack> {
    return yield* Ref.modify(ref, (state) => takeBackStep(state, write))
  })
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
  // As the D1 store: the failed confirm's line, under the press's id, in the organization.
  const confirmFailed: ImportStoreShape["confirmFailed"] = (input) =>
    ref.pipe(
      Ref.get,
      Effect.map((state) =>
        A.some(
          state.activity,
          (line) =>
            line.organizationId === input.organizationId &&
            line.id === input.confirm &&
            line.action === failedAction.Confirm
        )
      )
    )
  const history: ImportStoreShape["history"] = dual(2, (self: string, organizationId: OrganizationId) =>
    historyIn(organizationId, self)
  )
  const takeBackCounts: ImportStoreShape["takeBackCounts"] = dual(
    2,
    Effect.fnUntraced(function* (importId: string, organizationId: OrganizationId): Effect.fn.Return<TakeBackCounts> {
      const state = yield* Ref.get(ref)
      const { changedCreated, changedReplaced } = takeBackRows(state, organizationId, importId)
      return TakeBackCounts.make({ kept: changedCreated(false).length, keptReplaced: changedReplaced(false).length })
    })
  )
  const outcomes: ImportStoreShape["outcomes"] = dual(2, (self: string, organizationId: OrganizationId) => {
    const perform: {
      (importId: string): (organizationId: OrganizationId) => Effect.Effect<ReadonlyArray<RowOutcome>>
      (organizationId: OrganizationId, importId: string): Effect.Effect<ReadonlyArray<RowOutcome>>
    } = dual(
      2,
      Effect.fnUntraced(function* (
        organizationId: OrganizationId,
        importId: string
      ): Effect.fn.Return<ReadonlyArray<RowOutcome>> {
        const state = yield* Ref.get(ref)
        const rows = A.sort(
          A.filter(state.outcomes, (row) => row.organizationId === organizationId && row.importId === importId),
          Order.combine(
            Order.mapInput(Order.Number, (row: MemOutcome) => row.rowNumber),
            Order.mapInput(Order.Number, (row: MemOutcome) => row.part)
          )
        )
        return A.map(rows, (row): RowOutcome =>
          outcomeOf({
            rowNumber: row.rowNumber,
            part: splitPartOf(row.part),
            sku: row.sku,
            name: row.name,
            outcome: row.outcome,
            reason: row.reason,
            decidedBy: row.decidedBy
          })
        )
      })
    )
    return perform(organizationId, self)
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
    fixed,
    commit,
    takeBack,
    failed,
    confirmFailed,
    history,
    takeBackState,
    takeBackCounts,
    outcomes,
    items
  }
}
