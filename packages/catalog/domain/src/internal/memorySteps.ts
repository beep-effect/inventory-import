/**
 * The confirm and the take-back in memory, each as one pure step from a state to the next, as each is one atomic
 * batch on D1. Its package's own: `Catalog.memory.ts`'s import store runs them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { changeFromStored, changeToStored } from "@inventory/catalog-contract/Import/values/Change.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { OutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { Activity } from "@inventory/kernel/Activity"

import type { CatalogState } from "../Catalog.memory.ts"
import type { MemSet } from "../CatalogRows.memory.ts"
import {
  MemChange,
  MemConfirm,
  MemDecision,
  MemItem,
  MemOutcome,
  MemReplaced,
  MemTakeBack,
  MemUpdate
} from "../CatalogRows.memory.ts"
import { plannedItems } from "../Confirm/Confirm.rules.ts"
import { stillAsRead } from "../Import/Rematch.rules.ts"
import { takeBackCounts } from "../Import/TakeBackHistory.rules.ts"
import type { ConfirmWrite } from "../Import/values/ConfirmWrite.value.ts"
import { Confirmed } from "../Import/values/Confirmed.value.ts"
import { DraftStamp } from "../Import/values/DraftStamp.value.ts"
import { DraftStatus } from "../Import/values/DraftStatus.value.ts"
import type { TakeBackWrite } from "../Import/values/TakeBackWrite.value.ts"
import { TookBack } from "../Import/values/TookBack.value.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import { inForce, mapDraft, readNow, sameDraft } from "./memoryState.ts"

// The fields a replace writes over and a take-back puts back: every value of `ItemFields` but the SKU, over the item's
// origin.
const withFields: {
  (fields: ItemFields): (item: StoredItem) => StoredItem
  (item: StoredItem, fields: ItemFields): StoredItem
} = dual(2, (item: StoredItem, fields: ItemFields): StoredItem =>
  StoredItem.make({ ...item, ...Struct.omit(fields, ["sku"]) })
)

// -- The confirm, as one step -----------------------------------------------------------------------------------

/**
 * Apply a confirm to in-memory storage and return its recorded result.
 *
 * @category combinators
 */
export const commitStep: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { commitStep } from "./memorySteps.ts"
   *
   * const apply = (state: Parameters<typeof commitStep>[0], write: Parameters<typeof commitStep>[1], unsaved: Parameters<typeof commitStep>[2]) => commitStep(write, unsaved)(state)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (write: ConfirmWrite, unsaved: ReadonlyArray<MemSet>): (state: CatalogState) => readonly [Confirmed, CatalogState]
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { commitStep } from "./memorySteps.ts"
   *
   * const apply = (state: Parameters<typeof commitStep>[0], write: Parameters<typeof commitStep>[1], unsaved: Parameters<typeof commitStep>[2]) => commitStep(state, write, unsaved)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (state: CatalogState, write: ConfirmWrite, unsaved: ReadonlyArray<MemSet>): readonly [Confirmed, CatalogState]
} = dual(
  3,
  (
    state: CatalogState,
    write: ConfirmWrite,
    /** The confirming person's unsaved decisions, encoded as they are stored. */
    unsaved: ReadonlyArray<MemSet>
  ): readonly [Confirmed, CatalogState] => {
    const audit = write.audit
    const org = audit.organizationId
    const open = A.findFirst(
      state.drafts,
      (entry) => sameDraft(org, write.draft)(entry) && DraftStatus.is.Open(entry.draft.status)
    )
    if (O.isNone(open)) return [Confirmed.cases.Closed.make({}), state]
    // Made on another revision than the draft is at: nothing is written.
    if (open.value.draft.revision !== write.expected)
      return [Confirmed.cases.Moved.make({ revision: open.value.draft.revision }), state]
    // A stored item, created row or suggestion the confirm's judgement read changed since: nothing is written, and the
    // confirm is judged again.
    if (!stillAsRead(write.read)(readNow(state, org, write.draft)))
      return [Confirmed.cases.ItemsChanged.make({}), state]
    const at = audit.createdAt
    const written = plannedItems(write.plan)
    const ready = A.filter(written, PlannedRow.guards.Ready)
    const replacing = A.filter(written, PlannedRow.guards.Update)
    const ownedKey = (entry: MemItem): string => skuKey(entry.item)

    // New items: a code the organization already has is left as it is.
    const created = A.reduce(A.zip(ready, write.itemIds), state.items, (items, [row, id]) =>
      A.some(items, (entry) => entry.organizationId === org && ownedKey(entry) === skuKey(row.item))
        ? items
        : A.append(
            items,
            MemItem.make({
              organizationId: org,
              item: StoredItem.make({ id, ...row.item, createdAt: at, createdBy: audit.actorName, revision: 1 }),
              importId: write.draft,
              confirm: write.confirm,
              rowNumber: row.rowNumber,
              part: row.part,
              updated: O.none()
            })
          )
    )
    // The copies first, one per item, then the replaces.
    const copies = A.reduce(replacing, state.replaced, (replaced, row) =>
      O.match(
        A.findFirst(created, (entry) => entry.organizationId === org && ownedKey(entry) === skuKey(row.item)),
        {
          onNone: () => replaced,
          onSome: (stored) =>
            A.some(
              replaced,
              (copy) => copy.organizationId === org && copy.confirm === write.confirm && copy.itemId === stored.item.id
            )
              ? replaced
              : A.append(
                  replaced,
                  MemReplaced.make({
                    organizationId: org,
                    importId: write.draft,
                    confirm: write.confirm,
                    itemId: stored.item.id,
                    rowNumber: row.rowNumber,
                    part: row.part,
                    before: stored,
                    revisionAfter: stored.item.revision + 1,
                    restored: false
                  })
                )
        }
      )
    )
    const items = A.reduce(replacing, created, (list, row) =>
      A.map(list, (entry) =>
        entry.organizationId === org && ownedKey(entry) === skuKey(row.item)
          ? {
              ...entry,
              item: { ...withFields(entry.item, row.item), revision: entry.item.revision + 1 },
              updated: O.some(MemUpdate.make({ by: audit.actorName, at }))
            }
          : entry
      )
    )
    // A row counts as created only if its item is really there.
    const landed = (row: PlannedRow): boolean =>
      A.some(
        items,
        (entry) =>
          entry.organizationId === org &&
          entry.importId === write.draft &&
          entry.rowNumber === row.rowNumber &&
          entry.part === row.part
      )
    const outcomeFor = (row: PlannedRow): MemOutcome => {
      const at = {
        organizationId: org,
        importId: write.draft,
        rowNumber: row.rowNumber,
        part: row.part,
        sku: row.sku,
        name: row.name
      }
      if (PlannedRow.guards.Update(row))
        return MemOutcome.make({ ...at, outcome: "Updated", reason: "", decidedBy: DecidedBy.cases.Nobody.make({}) })
      if (landed(row))
        return MemOutcome.make({ ...at, outcome: "Created", reason: "", decidedBy: DecidedBy.cases.Nobody.make({}) })
      return PlannedRow.match(row, {
        Ready: (): MemOutcome =>
          MemOutcome.make({
            ...at,
            outcome: "Already",
            reason: OutcomeReason.cases.AlreadyStoredAtWrite.make({}),
            decidedBy: DecidedBy.cases.Nobody.make({})
          }),
        Update: (): MemOutcome =>
          MemOutcome.make({ ...at, outcome: "Updated", reason: "", decidedBy: DecidedBy.cases.Nobody.make({}) }),
        Already: (skipped): MemOutcome =>
          MemOutcome.make({
            ...at,
            outcome: "Already",
            reason: skipped.reason,
            decidedBy: DecidedBy.cases.Nobody.make({})
          }),
        NotImported: (left): MemOutcome =>
          MemOutcome.make({
            ...at,
            outcome: "NotImported",
            reason: left.reason,
            decidedBy: left.decidedBy
          })
      })
    }
    const fresh = A.map(write.plan.rows, outcomeFor)
    const sameRow: {
      (b: MemOutcome): (a: MemOutcome) => boolean
      (a: MemOutcome, b: MemOutcome): boolean
    } = dual(
      2,
      (a: MemOutcome, b: MemOutcome): boolean =>
        a.organizationId === b.organizationId &&
        a.importId === b.importId &&
        a.rowNumber === b.rowNumber &&
        a.part === b.part
    )
    const outcomes = [...A.filter(state.outcomes, (old) => !A.some(fresh, (next) => sameRow(old, next))), ...fresh]
    // A changed value is recorded only for a row this confirm really wrote, and only once.
    const changes = A.reduce(written, state.changes, (list, row) => {
      const wrote =
        PlannedRow.guards.Update(row) ||
        A.some(
          items,
          (entry) =>
            entry.organizationId === org &&
            entry.confirm === write.confirm &&
            entry.rowNumber === row.rowNumber &&
            entry.part === row.part
        )
      if (!wrote) return list
      return A.reduce(row.changes, list, (all, entry) =>
        A.some(
          all,
          (old) =>
            old.organizationId === org &&
            old.confirm === write.confirm &&
            old.rowNumber === row.rowNumber &&
            old.part === row.part &&
            old.change.field === entry.change.field
        )
          ? all
          : A.append(
              all,
              MemChange.make({
                organizationId: org,
                importId: write.draft,
                confirm: write.confirm,
                rowNumber: row.rowNumber,
                part: row.part,
                sku: row.sku,
                change: changeFromStored(changeToStored(entry.change)),
                decidedByName: entry.decidedByName,
                createdAt: at
              })
            )
      )
    })
    const count = (outcome: OutcomeKind): number =>
      A.countBy(
        outcomes,
        (row) => row.organizationId === org && row.importId === write.draft && row.outcome === outcome
      )
    const confirm = MemConfirm.make({
      organizationId: org,
      importId: write.draft,
      id: write.confirm,
      byName: audit.actorName,
      at,
      created: A.countBy(items, (entry) => entry.organizationId === org && entry.confirm === write.confirm),
      updated: count("Updated"),
      already: count("Already"),
      notImported: count("NotImported"),
      takeBack: O.none()
    })
    const said = Activity.make({
      ...audit,
      action: "ImportedItems",
      detail: `Created ${confirm.created} items${confirm.updated === 0 ? "" : ` and replaced ${confirm.updated}`} from ${write.fileName}`
    })
    const next = mapDraft(
      {
        ...state,
        items,
        replaced: copies,
        outcomes,
        changes,
        confirms: A.append(state.confirms, confirm),
        activity: A.append(state.activity, said)
      },
      org,
      write.draft,
      (entry) => ({
        ...entry,
        // The confirming person's own decisions not saved yet, in the confirm's own write.
        decisions: withSaved(entry.decisions, {
          sets: unsaved,
          clear: write.unsaved.clear,
          author: audit.actorName,
          authorId: audit.actorId,
          savedAt: entry.draft.revision + 1,
          savedOn: entry.draft.revision
        }),
        draft: {
          ...entry.draft,
          status: "Imported",
          // One revision on: a confirmed import is never taken for the open one of the same revision.
          revision: entry.draft.revision + 1,
          // What its matches took back is let go: there is nothing left to name, and from this revision on it is kept again.
          takenBack: [],
          takenBackFrom: entry.draft.revision + 1,
          confirmed: O.some(DraftStamp.make({ by: audit.actorName, at }))
        }
      })
    )
    return [Confirmed.cases.Confirmed.make({}), next]
  }
)

/**
 * A draft's stored decisions after one person's save: the same decision sent again leaves the row, who made it and the
 * revision it was saved at as they are; a new or changed one is theirs, saved at `savedAt`; a cleared row has none.
 * Every row the save names, changed or not, was last saved by them, on the revision the draft was at (`savedOn`).
 *
 * @category combinators
 */
export const withSaved: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { withSaved } from "./memorySteps.ts"
   *
   * const apply = (stored: Parameters<typeof withSaved>[0], save: Parameters<typeof withSaved>[1]) => withSaved(save)(stored)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (save: {
    readonly sets: ReadonlyArray<MemSet>
    readonly clear: ReadonlyArray<string>
    readonly author: string
    readonly authorId: string
    readonly savedAt: number
    readonly savedOn: number
  }): (stored: ReadonlyArray<MemDecision>) => ReadonlyArray<MemDecision>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { withSaved } from "./memorySteps.ts"
   *
   * const apply = (stored: Parameters<typeof withSaved>[0], save: Parameters<typeof withSaved>[1]) => withSaved(stored, save)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (
    stored: ReadonlyArray<MemDecision>,
    save: {
      readonly sets: ReadonlyArray<MemSet>
      readonly clear: ReadonlyArray<string>
      readonly author: string
      readonly authorId: string
      readonly savedAt: number
      readonly savedOn: number
    }
  ): ReadonlyArray<MemDecision>
} = dual(
  2,
  (
    stored: ReadonlyArray<MemDecision>,
    save: {
      readonly sets: ReadonlyArray<MemSet>
      readonly clear: ReadonlyArray<string>
      readonly author: string
      readonly authorId: string
      readonly savedAt: number
      readonly savedOn: number
    }
  ): ReadonlyArray<MemDecision> => {
    const last = { lastSavedBy: save.authorId, lastSavedOn: save.savedOn }
    const kept = A.map(stored, (old) =>
      O.match(
        A.findFirst(save.sets, (set) => set.rowId === old.rowId),
        {
          onNone: () => old,
          onSome: (set) =>
            set.json === old.json
              ? { ...old, ...last }
              : MemDecision.make({
                  ...set,
                  author: save.author,
                  authorId: save.authorId,
                  savedAt: save.savedAt,
                  ...last
                })
        }
      )
    )
    const added = A.map(
      A.filter(save.sets, (set) => !A.some(stored, (old) => old.rowId === set.rowId)),
      (set) =>
        MemDecision.make({ ...set, author: save.author, authorId: save.authorId, savedAt: save.savedAt, ...last })
    )
    return A.filter([...kept, ...added], (entry) => !A.contains(save.clear, entry.rowId))
  }
)

// -- The take-back, as one step -----------------------------------------------------------------------------------

/**
 * Apply a take-back to in-memory storage and return its recorded result.
 *
 * @category combinators
 */
export const takeBackStep: {
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Pass the input first)
   *
   * ```ts
   * import { takeBackStep } from "./memorySteps.ts"
   * import type { CatalogState } from "../Catalog.memory.ts"
   * import type { TakeBackWrite } from "../Import/values/TakeBackWrite.value.ts"
   *
   * const apply = (state: CatalogState, write: TakeBackWrite) => takeBackStep(state, write)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (state: CatalogState, write: TakeBackWrite): readonly [TookBack, CatalogState]
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Set up a later call)
   *
   * ```ts
   * import { takeBackStep } from "./memorySteps.ts"
   * import type { CatalogState } from "../Catalog.memory.ts"
   * import type { TakeBackWrite } from "../Import/values/TakeBackWrite.value.ts"
   *
   * const apply = (state: CatalogState, write: TakeBackWrite) => takeBackStep(write)(state)
   *
   * typeof apply
   * // => "function"
   * ```
   */
  (write: TakeBackWrite): (state: CatalogState) => readonly [TookBack, CatalogState]
} = dual(2, (state: CatalogState, write: TakeBackWrite): readonly [TookBack, CatalogState] => {
  const audit = write.audit
  const org = audit.organizationId
  const at = audit.createdAt
  const mine = (confirm: MemConfirm): boolean =>
    confirm.organizationId === org &&
    confirm.importId === write.draft &&
    inForce(confirm) &&
    A.contains(write.confirms, confirm.id)
  const marked = A.map(A.filter(state.confirms, mine), (confirm) => confirm.id)
  if (A.isReadonlyArrayEmpty(marked)) return [TookBack.cases.NothingInForce.make({}), state]
  const isMarked = (confirm: ConfirmId): boolean => A.contains(marked, confirm)

  // One pass marks the copies it will use, then writes them; a second pass reaches an item two confirms of this
  // take-back replaced in turn.
  const pass = (from: {
    readonly items: ReadonlyArray<MemItem>
    readonly replaced: ReadonlyArray<MemReplaced>
  }): { readonly items: ReadonlyArray<MemItem>; readonly replaced: ReadonlyArray<MemReplaced> } => {
    const usable: {
      (items: ReadonlyArray<MemItem>): (copy: MemReplaced) => boolean
      (copy: MemReplaced, items: ReadonlyArray<MemItem>): boolean
    } = dual(2, (copy: MemReplaced, items: ReadonlyArray<MemItem>): boolean =>
      A.some(
        items,
        (entry) =>
          entry.organizationId === org && entry.item.id === copy.itemId && entry.item.revision === copy.revisionAfter
      )
    )
    const replaced = A.map(from.replaced, (copy) =>
      copy.organizationId === org && !copy.restored && isMarked(copy.confirm) && usable(copy, from.items)
        ? { ...copy, restored: true }
        : copy
    )
    const items = A.map(from.items, (entry) =>
      O.match(
        A.findFirst(
          replaced,
          (copy) =>
            copy.organizationId === org &&
            copy.restored &&
            isMarked(copy.confirm) &&
            copy.itemId === entry.item.id &&
            entry.item.revision === copy.revisionAfter
        ),
        {
          onNone: () => entry,
          onSome: (copy) => ({
            ...entry,
            item: { ...withFields(entry.item, fieldsOf(copy.before.item)), revision: copy.before.item.revision },
            updated: copy.before.updated
          })
        }
      )
    )
    return { items, replaced }
  }
  const passes = Math.min(Math.max(write.confirms.length, 1), 10)
  const put = A.reduce(A.range(1, passes), { items: state.items, replaced: state.replaced }, pass)

  const ofConfirm = (confirm: ConfirmId) => (entry: MemItem) =>
    entry.organizationId === org && entry.confirm === confirm
  const copiesOf = (confirm: ConfirmId) => (copy: MemReplaced) =>
    copy.organizationId === org && copy.confirm === confirm
  const takenBackBy: string = audit.actorName
  const confirms = A.map(state.confirms, (confirm) =>
    isMarked(confirm.id) && confirm.organizationId === org
      ? {
          ...confirm,
          takeBack: O.some(
            MemTakeBack.make({
              id: write.takeBack,
              byName: takenBackBy,
              at,
              removed: A.countBy(put.items, (entry) => ofConfirm(confirm.id)(entry) && entry.item.revision === 1),
              restored: A.countBy(put.replaced, (copy) => copiesOf(confirm.id)(copy) && copy.restored),
              kept:
                A.countBy(put.items, (entry) => ofConfirm(confirm.id)(entry) && entry.item.revision > 1) +
                A.countBy(put.replaced, (copy) => copiesOf(confirm.id)(copy) && !copy.restored)
            })
          )
        }
      : confirm
  )
  const { removed, restored, kept } = takeBackCounts(
    A.getSomes(
      A.map(
        A.filter(confirms, (confirm) => isMarked(confirm.id) && confirm.organizationId === org),
        (confirm) => confirm.takeBack
      )
    )
  )
  const said = Activity.make({
    ...audit,
    action: "TookBackAnImport",
    detail: `${write.fileName}: removed ${removed}${removed === 1 ? " item" : " items"}${
      restored === 0
        ? ""
        : restored === 1
          ? ", restored 1 item it had replaced"
          : `, restored ${restored} items it had replaced`
    }${kept === 0 ? "" : kept === 1 ? ", kept 1 that had changed since" : `, kept ${kept} that had changed since`}`
  })
  // The rows whose items go, while the items are still there to say which rows they are.
  const outcomes = A.map(state.outcomes, (row): MemOutcome => {
    if (row.organizationId !== org || row.importId !== write.draft) return row
    const going =
      OutcomeKind.is.Created(row.outcome) &&
      A.some(
        put.items,
        (entry) =>
          entry.organizationId === org &&
          entry.importId === write.draft &&
          entry.rowNumber === row.rowNumber &&
          entry.part === row.part &&
          entry.item.revision === 1 &&
          isMarked(entry.confirm)
      )
    const undone =
      OutcomeKind.is.Updated(row.outcome) &&
      A.some(
        put.replaced,
        (copy) =>
          copy.organizationId === org &&
          copy.importId === write.draft &&
          copy.rowNumber === row.rowNumber &&
          copy.part === row.part &&
          copy.restored &&
          isMarked(copy.confirm)
      )
    return going || undone
      ? { ...row, outcome: "TakenBack", reason: "", decidedBy: DecidedBy.cases.Nobody.make({}) }
      : row
  })
  const items = A.filter(
    put.items,
    (entry) => !(entry.organizationId === org && entry.item.revision === 1 && isMarked(entry.confirm))
  )
  const anyInForce = A.some(
    confirms,
    (confirm) => confirm.organizationId === org && confirm.importId === write.draft && inForce(confirm)
  )
  const next = mapDraft(
    { ...state, items, replaced: put.replaced, confirms, outcomes, activity: A.append(state.activity, said) },
    org,
    write.draft,
    (entry) => ({
      ...entry,
      draft: {
        ...entry.draft,
        revision: entry.draft.revision + 1,
        status: DraftStatus.is.Imported(entry.draft.status) && !anyInForce ? "TakenBack" : entry.draft.status
      }
    })
  )
  return [TookBack.cases.TookBack.make({}), next]
})
