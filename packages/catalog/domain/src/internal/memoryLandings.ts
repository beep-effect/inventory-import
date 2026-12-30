/**
 * What a confirm and a take-back leave in the catalog's memory, each as one pure step from a state to the next. The
 * model judged the press before either runs: a step writes what was planned and refuses nothing. The one thing not to
 * break: a press lands once, however often it is sent.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { changeFromStored, changeToStored } from "@inventory/catalog-contract/Import/values/Change.value"
import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { OutcomeKind } from "@inventory/catalog-contract/Import/values/OutcomeKind.value"
import { OutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StoredItem, fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { Activity } from "@inventory/kernel/Activity"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"
import type { ImportLine } from "@inventory/kernel/ImportLine"
import type { Member } from "@inventory/kernel/Member"

import type { CatalogState } from "../Catalog.memory.ts"
import {
  MemChange,
  MemConfirm,
  MemItem,
  MemOutcome,
  MemReplaced,
  MemTakeBack,
  MemUpdate
} from "../CatalogRows.memory.ts"
import { plannedItems } from "../Confirm/Confirm.rules.ts"
import { confirmLines, takeBackLine } from "../Draft/ImportBatches.rules.ts"
import { takeBackCounts } from "../Import/TakeBackHistory.rules.ts"
import type { Draft } from "../Import/values/Draft.value.ts"
import { DraftStamp } from "../Import/values/DraftStamp.value.ts"
import { DraftStatus } from "../Import/values/DraftStatus.value.ts"
import { itemIdOf } from "../Item/ItemPage.rules.ts"
import { itemKeyOf } from "../Item/ItemText.schema.ts"
import type { ItemRowsState } from "../Item/values/ItemRowsState.value.ts"
import type { ConfirmPlan } from "../values/ConfirmPlan.value.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import { inForce, line, mapDraft, sameDraft } from "./memoryState.ts"

/**
 * One press the model took: whose it is, when, its own id and the import it is on.
 *
 * @category models
 */
export interface PressLanding {
  readonly actor: Pick<Member, "id" | "name" | "organizationId">
  readonly at: DateTime.Utc
  readonly importId: ImportId
  readonly press: string
}

type Landing = PressLanding & { readonly state: CatalogState }
type Held = Pick<CatalogState, "items" | "replaced">
type WrittenRow = Extract<PlannedRow, { readonly status: "Ready" | "Update" }>

// The import's draft, while the press has not landed on it: one sent again finds nothing left to land.
const draftToLand = (input: Landing & { readonly landed: boolean }): O.Option<Draft> =>
  A.findFirst(input.state.drafts, sameDraft(input.actor.organizationId, input.importId)).pipe(
    O.filter(() => !input.landed),
    O.map((entry) => entry.draft)
  )

// The press's line in Activity, under the press's own id.
const saidBy = (input: Landing & { readonly words: Pick<Activity, "action" | "detail"> }): Activity =>
  line({
    id: input.press,
    organizationId: input.actor.organizationId,
    actorId: input.actor.id,
    actorName: input.actor.name,
    action: input.words.action,
    detail: input.words.detail,
    at: input.at
  })

// Where the model's own line of this press would be recorded: the words are worked out as the model works them out, and
// the line keeps the press's id.
const placeOf = ({ importId }: Landing) => ({ stream: importId, seq: 0 })

// The fields a replace writes over and a take-back puts back: every value of `ItemFields` but the SKU, over the item's
// origin.
const withFields: {
  (fields: ItemFields): (item: StoredItem) => StoredItem
  (item: StoredItem, fields: ItemFields): StoredItem
} = dual(2, (item: StoredItem, fields: ItemFields): StoredItem =>
  StoredItem.make(Struct.assign(item, Struct.omit(fields, ["sku"])))
)

const byWhen = Order.mapInput(DateTime.Order, (said: ImportLine) => said.createdAt)

// An item the model created can be edited before the confirm lands here: the edit then found no item to change. So an
// item just landed whose row in the model is past its first revision takes that row's values and revision, with who
// edited it last and when.
const withEditKept: {
  (model: ItemRowsState): (entry: MemItem) => MemItem
  (entry: MemItem, model: ItemRowsState): MemItem
} = dual(2, (entry: MemItem, model: ItemRowsState): MemItem => {
  const sku = skuKey(entry.item)
  const at = itemKeyOf({ organizationId: entry.organizationId, sku })
  const lastEdit = (since: DateTime.Utc): O.Option<ImportLine> =>
    model.editLines.pipe(
      HashMap.values,
      A.fromIterable,
      A.filter(
        (said) =>
          said.organizationId === entry.organizationId &&
          O.exists(said.fact, (fact) => ActivityFact.guards.ItemEdited(fact) && skuKey(fact) === sku) &&
          DateTime.isGreaterThanOrEqualTo(said.createdAt, since)
      ),
      A.sort(byWhen),
      A.last
    )
  return O.all({ row: HashMap.get(model.rows, at), standing: HashMap.get(model.standing, at) }).pipe(
    O.filter(({ row, standing }) => row.importId === entry.importId && standing.revision > 1),
    O.flatMap(({ row, standing }) =>
      O.all({
        fields: ItemFields.FromJson.decodeOption(row.fields),
        edit: lastEdit(standing.createdAt),
        aisle: O.some(row.aisle),
        revision: O.some(standing.revision)
      })
    ),
    O.match({
      onNone: () => entry,
      onSome: ({ fields, edit, aisle, revision }) =>
        Struct.assign(entry, {
          item: StoredItem.make(
            Struct.assign(withFields(entry.item, fields), {
              aisleLabel: O.liftPredicate(aisle, Str.isNonEmpty),
              revision
            })
          ),
          updated: O.some(MemUpdate.make({ by: edit.actorName, at: edit.createdAt }))
        })
    })
  )
})

// -- A confirm ----------------------------------------------------------------------------------------------------

// Whether the entry is the organization's item under the row's code.
const itemOfRow = (input: Landing & { readonly row: WrittenRow }) => (entry: MemItem) =>
  entry.organizationId === input.actor.organizationId && skuKey(entry.item) === skuKey(input.row.item)

// The new items. A code the organization already has is left as it is.
const withCreated = (input: Landing & { readonly written: ReadonlyArray<WrittenRow> }): ReadonlyArray<MemItem> =>
  A.reduce(A.filter(input.written, PlannedRow.guards.Ready), input.state.items, (items, row) => {
    if (A.some(items, itemOfRow(Struct.assign(input, { row })))) return items
    const organizationId = input.actor.organizationId
    const id = itemIdOf(itemKeyOf({ organizationId, sku: skuKey(row.item) }))
    const item = StoredItem.make(
      Struct.assign(Struct.assign({ id }, row.item), {
        createdAt: input.at,
        createdBy: input.actor.name,
        revision: 1
      })
    )
    const entry = MemItem.make({
      organizationId,
      item,
      importId: input.importId,
      confirm: ConfirmId.make(input.press),
      rowNumber: row.rowNumber,
      part: row.part,
      updated: O.none()
    })
    return A.append(items, withEditKept(entry, input.state.model))
  })

// One row that replaces a stored item: a copy of the item as it was, one per item, then its new values. It never asks
// whether the item changed after the confirm was sent: the model leaves such a row out, and only its own tests see that.
const replacedBy = (input: Landing & { readonly held: Held; readonly row: WrittenRow }): Held => {
  const { held, row } = input
  const isItem = itemOfRow(input)
  const organizationId = input.actor.organizationId
  const confirm = ConfirmId.make(input.press)
  const copied = (before: MemItem): boolean =>
    A.some(
      held.replaced,
      (copy) => copy.organizationId === organizationId && copy.confirm === confirm && copy.itemId === before.item.id
    )
  const copy = A.findFirst(held.items, isItem).pipe(
    O.filter((before) => !copied(before)),
    O.map((before) =>
      MemReplaced.make({
        organizationId,
        importId: input.importId,
        confirm,
        itemId: before.item.id,
        rowNumber: row.rowNumber,
        part: row.part,
        before,
        revisionAfter: before.item.revision + 1,
        restored: false
      })
    )
  )
  return {
    replaced: A.appendAll(held.replaced, O.toArray(copy)),
    items: A.map(held.items, (entry) =>
      isItem(entry)
        ? Struct.assign(entry, {
            item: Struct.assign(withFields(entry.item, row.item), { revision: entry.item.revision + 1 }),
            updated: O.some(MemUpdate.make({ by: input.actor.name, at: input.at }))
          })
        : entry
    )
  }
}

type Became = Pick<MemOutcome, "decidedBy" | "outcome" | "reason">

type RowPlace = { readonly rowNumber: number; readonly part: number }

const samePlace = (at: RowPlace) => (entry: RowPlace) => entry.rowNumber === at.rowNumber && entry.part === at.part

// What became of each row of the plan. A row counts as created only if its item is really there.
const outcomesOf = (
  input: Landing & { readonly items: ReadonlyArray<MemItem>; readonly plan: ConfirmPlan }
): ReadonlyArray<MemOutcome> => {
  const organizationId = input.actor.organizationId
  const mine = A.filter(
    input.items,
    (entry) => entry.organizationId === organizationId && entry.importId === input.importId
  )
  const nobody = DecidedBy.cases.Nobody.make({})
  return A.map(input.plan.rows, (row) =>
    MemOutcome.make({
      ...Struct.pick(row, ["rowNumber", "part", "sku", "name"]),
      organizationId,
      importId: input.importId,
      ...PlannedRow.match(row, {
        Ready: (ready): Became =>
          A.some(mine, samePlace(ready))
            ? { outcome: "Created", reason: "", decidedBy: nobody }
            : { outcome: "Already", reason: OutcomeReason.cases.AlreadyStoredAtWrite.make({}), decidedBy: nobody },
        Update: (): Became => ({ outcome: "Updated", reason: "", decidedBy: nobody }),
        Already: ({ reason }): Became =>
          A.some(mine, samePlace(row))
            ? { outcome: "Created", reason: "", decidedBy: nobody }
            : { outcome: "Already", reason, decidedBy: nobody },
        NotImported: ({ decidedBy, reason }): Became => ({ outcome: "NotImported", reason, decidedBy })
      })
    })
  )
}

// The changed values of the rows this confirm really wrote, each field of a row once.
const changesOf = (
  input: Landing & { readonly items: ReadonlyArray<MemItem>; readonly written: ReadonlyArray<WrittenRow> }
): ReadonlyArray<MemChange> => {
  const organizationId = input.actor.organizationId
  const confirm = ConfirmId.make(input.press)
  const created = A.filter(input.items, (entry) => entry.organizationId === organizationId && entry.confirm === confirm)
  return pipe(
    input.written,
    A.filter((row) => PlannedRow.guards.Update(row) || A.some(created, samePlace(row))),
    A.flatMap((row) =>
      A.map(
        A.dedupeWith(row.changes, (one, other) => one.change.field === other.change.field),
        (entry) =>
          MemChange.make({
            ...Struct.pick(row, ["rowNumber", "part", "sku"]),
            organizationId,
            importId: input.importId,
            confirm,
            change: changeFromStored(changeToStored(entry.change)),
            decidedByName: entry.decidedByName,
            createdAt: input.at
          })
      )
    )
  )
}

/**
 * The state once a confirm the model took is written: its items, what it replaced, each row's outcome and changes, its
 * line in Activity and the draft marked imported.
 *
 * **Details**
 *
 * A confirm that landed already, one on an import that is not open, and one on an import the state does not hold, leave
 * the state as it is.
 *
 * @category combinators
 */
export const confirmStep = (input: Landing & { readonly plan: ConfirmPlan }): CatalogState => {
  const { actor, at, importId, plan, press, state } = input
  const organizationId = actor.organizationId
  const landed = A.some(state.confirms, (one) => one.organizationId === organizationId && one.id === press)
  const open = O.filter(draftToLand(Struct.assign(input, { landed })), (draft) => DraftStatus.is.Open(draft.status))
  return O.match(open, {
    onNone: () => state,
    onSome: (draft) => {
      const written = plannedItems(plan)
      const { items, replaced } = A.reduce(
        A.filter(written, PlannedRow.guards.Update),
        { items: withCreated(Struct.assign(input, { written })), replaced: state.replaced },
        (held: Held, row) => replacedBy(Struct.assign(input, { held, row }))
      )
      const fresh = outcomesOf(Struct.assign(input, { items }))
      const ofImport = (row: MemOutcome): boolean => row.organizationId === organizationId && row.importId === importId
      const outcomes = A.appendAll(
        A.filter(state.outcomes, (old) => !(ofImport(old) && A.some(fresh, samePlace(old)))),
        fresh
      )
      const count = (outcome: OutcomeKind): number =>
        A.countBy(outcomes, (row) => ofImport(row) && row.outcome === outcome)
      const confirm = MemConfirm.make({
        organizationId,
        importId,
        id: ConfirmId.make(press),
        byName: actor.name,
        at,
        created: A.countBy(items, (entry) => entry.organizationId === organizationId && entry.confirm === press),
        updated: count("Updated"),
        already: count("Already"),
        notImported: count("NotImported"),
        takeBack: O.none()
      })
      const { created, updated } = confirm
      const said = A.map(
        confirmLines({ place: placeOf(input), created, updated, fileName: draft.fileName, pressedAt: at, at }),
        (words) => saidBy(Struct.assign(input, { words }))
      )
      const next = Struct.assign(state, {
        items,
        replaced,
        outcomes,
        changes: A.appendAll(state.changes, changesOf(Struct.assign(input, { items, written }))),
        confirms: A.append(state.confirms, confirm),
        activity: A.appendAll(state.activity, said)
      })
      return mapDraft(next, organizationId, importId, (entry) =>
        Struct.assign(entry, {
          draft: Struct.assign(entry.draft, {
            status: "Imported",
            // One change on: a confirmed import is never taken for the open one of the same change.
            change: entry.draft.change + 1,
            // What its matches took back is let go: there is nothing left to name.
            takenBack: [],
            confirmed: O.some(DraftStamp.make({ by: actor.name, at }))
          } as const)
        })
      )
    }
  })
}

// -- A take-back --------------------------------------------------------------------------------------------------

type Taking = {
  readonly isMine: (entry: { readonly organizationId: string; readonly confirm: ConfirmId }) => boolean
}

// Whether the item still stands as the replace the copy was taken for left it.
const standsAsReplaced = (copy: MemReplaced) => (entry: MemItem) =>
  entry.organizationId === copy.organizationId &&
  entry.item.id === copy.itemId &&
  entry.item.revision === copy.revisionAfter

// One pass marks the copies it will use, then puts their values back; a second pass reaches an item two confirms of
// this take-back replaced in turn.
const restoringPass =
  ({ isMine }: Taking) =>
  (held: Held): Held => {
    const replaced = A.map(held.replaced, (copy) =>
      !copy.restored && isMine(copy) && A.some(held.items, standsAsReplaced(copy))
        ? Struct.assign(copy, { restored: true })
        : copy
    )
    const usable = A.filter(replaced, (copy) => copy.restored && isMine(copy))
    const items = A.map(held.items, (entry) =>
      O.match(
        A.findFirst(usable, (copy) => standsAsReplaced(copy)(entry)),
        {
          onNone: () => entry,
          onSome: ({ before }) =>
            Struct.assign(entry, {
              item: Struct.assign(withFields(entry.item, fieldsOf(before.item)), { revision: before.item.revision }),
              updated: before.updated
            })
        }
      )
    )
    return { items, replaced }
  }

const goes =
  ({ isMine }: Taking) =>
  (entry: MemItem): boolean =>
    isMine(entry) && entry.item.revision === 1

/**
 * The state once a take-back the model finished is written: every confirm of the import in force is taken back, what it
 * created is gone, what it replaced is as it was, and what changed since is kept.
 *
 * **Details**
 *
 * A take-back that landed already leaves the state as it is, also when the import was confirmed again since. So does one
 * on an import with no confirm in force.
 *
 * @category combinators
 */
export const takeBackStep = (input: Landing): CatalogState => {
  const { actor, at, importId, press, state } = input
  const organizationId = actor.organizationId
  const standing = (confirm: MemConfirm): boolean =>
    confirm.organizationId === organizationId && confirm.importId === importId && inForce(confirm)
  const marked = A.map(A.filter(state.confirms, standing), (confirm) => confirm.id)
  const sentAgain = A.some(
    state.confirms,
    (confirm) => confirm.organizationId === organizationId && O.exists(confirm.takeBack, (taken) => taken.id === press)
  )
  const landed = sentAgain || A.isReadonlyArrayEmpty(marked)
  return O.match(draftToLand(Struct.assign(input, { landed })), {
    onNone: () => state,
    onSome: (draft) => {
      const taking: Taking = {
        isMine: (entry) => entry.organizationId === organizationId && A.contains(marked, entry.confirm)
      }
      const put = A.reduce(marked, Struct.pick(state, ["items", "replaced"]), restoringPass(taking))
      const takeBackOf = (id: ConfirmId): MemTakeBack => {
        const items = A.filter(put.items, (entry) => taking.isMine(entry) && entry.confirm === id)
        const copies = A.filter(put.replaced, (copy) => taking.isMine(copy) && copy.confirm === id)
        const removed = A.countBy(items, goes(taking))
        const restored = A.countBy(copies, (copy) => copy.restored)
        return MemTakeBack.make({
          id: press,
          byName: actor.name,
          at,
          removed,
          restored,
          kept: items.length - removed + copies.length - restored
        })
      }
      const confirms = A.map(state.confirms, (confirm) =>
        standing(confirm) ? Struct.assign(confirm, { takeBack: O.some(takeBackOf(confirm.id)) }) : confirm
      )
      const { removed, restored, kept } = takeBackCounts(A.map(marked, takeBackOf))
      const said = O.map(
        takeBackLine({
          place: placeOf(input),
          removed,
          restored,
          kept,
          fileName: draft.fileName,
          pressedAt: at,
          at
        }),
        (words) => saidBy(Struct.assign(input, { words }))
      )
      // The rows whose items go, while the items are still there to say which rows they are.
      const going = A.filter(put.items, goes(taking))
      const copies = A.filter(put.replaced, taking.isMine)
      const undone = A.filter(copies, (copy) => copy.restored)
      const stays: ReadonlyArray<RowPlace> = A.appendAll(
        A.filter(copies, (copy) => !copy.restored),
        A.filter(put.items, (entry) => taking.isMine(entry) && !goes(taking)(entry))
      )
      const outcomes = A.map(state.outcomes, (row): MemOutcome => {
        // Whatever a later confirm said of the row. One that still has a write standing is not taken back.
        const gone = A.some(going, samePlace(row)) || (A.some(undone, samePlace(row)) && !A.some(stays, samePlace(row)))
        return row.organizationId === organizationId && row.importId === importId && gone
          ? Struct.assign(row, {
              outcome: "TakenBack",
              reason: "",
              decidedBy: DecidedBy.cases.Nobody.make({})
            } as const)
          : row
      })
      const next = Struct.assign(state, {
        activity: A.appendAll(state.activity, O.toArray(said)),
        items: A.filter(put.items, (entry) => !goes(taking)(entry)),
        replaced: put.replaced,
        confirms,
        outcomes
      })
      return mapDraft(next, organizationId, importId, (entry) =>
        Struct.assign(entry, {
          draft: Struct.assign(entry.draft, {
            change: entry.draft.change + 1,
            status: DraftStatus.is.Imported(entry.draft.status) ? "TakenBack" : entry.draft.status
          } as const)
        })
      )
    }
  })
}
