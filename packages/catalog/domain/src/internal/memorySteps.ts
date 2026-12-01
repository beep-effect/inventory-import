/**
 * The confirm and the take-back in memory, each as one pure step from a state to the next, as each is one atomic
 * batch on D1. Its package's own: `Catalog.memory.ts`'s import store runs them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import { decidedByNobody } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { Activity } from "@inventory/kernel/Activity"

import type { CatalogState } from "../Catalog.memory.ts"
import { plannedItems } from "../Confirm/Confirm.rules.ts"
import { stillAsRead } from "../Import/Rematch.rules.ts"
import type { ConfirmWrite } from "../Import/values/ConfirmWrite.value.ts"
import type { Confirmed } from "../Import/values/Confirmed.value.ts"
import { confirmClosed, confirmItemsChanged, confirmMoved, confirmWritten } from "../Import/values/Confirmed.value.ts"
import { DraftStatus } from "../Import/values/DraftStatus.value.ts"
import type { TakeBackWrite } from "../Import/values/TakeBackWrite.value.ts"
import type { TookBack } from "../Import/values/TookBack.value.ts"
import { nothingInForce, tookBack } from "../Import/values/TookBack.value.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import type { MemSet } from "./memoryRows.ts"
import { MemChange, MemConfirm, MemDecision, MemItem, MemOutcome, MemReplaced } from "./memoryRows.ts"
import { inForce, mapDraft, readNow, sameDraft } from "./memoryState.ts"

// The fields a replace writes over and a take-back puts back: every value but the SKU and the item's origin.
const withFields: {
  (fields: ItemFields): (item: StoredItem) => StoredItem
  (item: StoredItem, fields: ItemFields): StoredItem
} = dual(2, (item: StoredItem, fields: ItemFields): StoredItem => ({
  ...item,
  name: fields.name,
  description: fields.description,
  category: fields.category,
  uom: fields.uom,
  unitCost: fields.unitCost,
  quantityOnHand: fields.quantityOnHand,
  reorderPoint: fields.reorderPoint,
  stocking: fields.stocking,
  lotTracked: fields.lotTracked,
  tags: fields.tags,
  firstReceivedOn: fields.firstReceivedOn,
  dimensions: fields.dimensions,
  vendors: fields.vendors
}))

// -- The confirm, as one step -----------------------------------------------------------------------------------

const alreadyThere = "This SKU is already there. It is skipped, not changed."

export const commitStep: {
  (write: ConfirmWrite, unsaved: ReadonlyArray<MemSet>): (state: CatalogState) => readonly [Confirmed, CatalogState]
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
      (entry) => sameDraft(org, write.draft)(entry) && DraftStatus.is.open(entry.draft.status)
    )
    if (O.isNone(open)) return [confirmClosed, state]
    // Made on another revision than the draft is at: nothing is written.
    if (open.value.draft.revision !== write.expected) return [confirmMoved(open.value.draft.revision), state]
    // A stored item, created row or suggestion the confirm's judgement read changed since: nothing is written, and the
    // confirm is judged again.
    if (!stillAsRead(write.read)(readNow(state, org, write.draft))) return [confirmItemsChanged, state]
    const at = audit.createdAt
    const written = plannedItems(write.plan)
    const ready = A.filter(written, PlannedRow.guards.ready)
    const replacing = A.filter(written, PlannedRow.guards.update)
    const ownedKey = (entry: MemItem): string => skuKey(entry.item)

    // New items: a code the organization already has is left as it is.
    const created = A.reduce(A.zip(ready, write.itemIds), state.items, (items, [row, id]) =>
      A.some(items, (entry) => entry.organizationId === org && ownedKey(entry) === skuKey(row.item))
        ? items
        : A.append(
            items,
            MemItem.make(
              {
                organizationId: org,
                item: StoredItem.make(
                  { id, ...row.item, createdAt: at, createdBy: audit.actorName, revision: 1 },
                  { disableChecks: true }
                ),
                importId: write.draft,
                confirm: write.confirm,
                rowNumber: row.rowNumber,
                part: row.part,
                updatedBy: O.none(),
                updatedAt: O.none()
              },
              { disableChecks: true }
            )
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
                  MemReplaced.make(
                    {
                      organizationId: org,
                      importId: write.draft,
                      confirm: write.confirm,
                      itemId: stored.item.id,
                      rowNumber: row.rowNumber,
                      part: row.part,
                      before: stored,
                      revisionAfter: stored.item.revision + 1,
                      restored: false
                    },
                    { disableChecks: true }
                  )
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
              updatedBy: O.some<string>(audit.actorName),
              updatedAt: O.some(at)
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
      if (PlannedRow.guards.update(row))
        return MemOutcome.make({ ...at, outcome: "updated", reason: "", decidedBy: decidedByNobody })
      if (landed(row)) return MemOutcome.make({ ...at, outcome: "created", reason: "", decidedBy: decidedByNobody })
      return PlannedRow.match(row, {
        ready: (): MemOutcome =>
          MemOutcome.make({ ...at, outcome: "already", reason: alreadyThere, decidedBy: decidedByNobody }),
        update: (): MemOutcome =>
          MemOutcome.make({ ...at, outcome: "updated", reason: "", decidedBy: decidedByNobody }),
        already: (skipped): MemOutcome =>
          MemOutcome.make({
            ...at,
            outcome: "already",
            reason: skipped.reason,
            decidedBy: decidedByNobody
          }),
        notImported: (left): MemOutcome =>
          MemOutcome.make({
            ...at,
            outcome: "notImported",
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
        PlannedRow.guards.update(row) ||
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
              MemChange.make(
                {
                  organizationId: org,
                  importId: write.draft,
                  confirm: write.confirm,
                  rowNumber: row.rowNumber,
                  part: row.part,
                  sku: row.sku,
                  change: entry.change,
                  decidedByName: entry.decidedByName,
                  createdAt: at
                },
                { disableChecks: true }
              )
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
      updated: count("updated"),
      already: count("already"),
      notImported: count("notImported"),
      takeBack: O.none(),
      removed: 0,
      restored: 0,
      kept: 0
    })
    const said = Activity.make({
      ...audit,
      action: "Imported items",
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
          status: "imported",
          // One revision on: a confirmed import is never taken for the open one of the same revision.
          revision: entry.draft.revision + 1,
          // What its matches took back is let go: there is nothing left to name, and from this revision on it is kept again.
          takenBackJson: "[]",
          takenBackFrom: entry.draft.revision + 1,
          importedBy: O.some<string>(audit.actorName),
          importedAt: O.some(at)
        }
      })
    )
    return [confirmWritten, next]
  }
)

/**
 * A draft's stored decisions after one person's save: the same decision sent again leaves the row, who made it and the
 * revision it was saved at as they are; a new or changed one is theirs, saved at `savedAt`; a cleared row has none.
 * Every row the save names, changed or not, was last saved by them, on the revision the draft was at (`savedOn`).
 */
export const withSaved: {
  (save: {
    readonly sets: ReadonlyArray<MemSet>
    readonly clear: ReadonlyArray<string>
    readonly author: string
    readonly authorId: string
    readonly savedAt: number
    readonly savedOn: number
  }): (stored: ReadonlyArray<MemDecision>) => ReadonlyArray<MemDecision>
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

export const takeBackStep: {
  (state: CatalogState, write: TakeBackWrite): readonly [TookBack, CatalogState]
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
  if (A.isReadonlyArrayEmpty(marked)) return [nothingInForce, state]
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
            updatedBy: copy.before.updatedBy,
            updatedAt: copy.before.updatedAt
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
          takeBack: O.some({ id: write.takeBack, byName: takenBackBy, at }),
          removed: A.countBy(put.items, (entry) => ofConfirm(confirm.id)(entry) && entry.item.revision === 1),
          restored: A.countBy(put.replaced, (copy) => copiesOf(confirm.id)(copy) && copy.restored),
          kept:
            A.countBy(put.items, (entry) => ofConfirm(confirm.id)(entry) && entry.item.revision > 1) +
            A.countBy(put.replaced, (copy) => copiesOf(confirm.id)(copy) && !copy.restored)
        }
      : confirm
  )
  const sum = (read: (confirm: MemConfirm) => number): number =>
    A.reduce(
      A.filter(confirms, (confirm) => isMarked(confirm.id) && confirm.organizationId === org),
      0,
      (total, confirm) => total + read(confirm)
    )
  const removed = sum((confirm) => confirm.removed)
  const restored = sum((confirm) => confirm.restored)
  const kept = sum((confirm) => confirm.kept)
  const said = Activity.make({
    ...audit,
    action: "Took back an import",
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
      OutcomeKind.is.created(row.outcome) &&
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
      OutcomeKind.is.updated(row.outcome) &&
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
    return going || undone ? { ...row, outcome: "takenBack", reason: "", decidedBy: decidedByNobody } : row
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
        status: DraftStatus.is.imported(entry.draft.status) && !anyInForce ? "takenBack" : entry.draft.status
      }
    })
  )
  return [tookBack, next]
})
