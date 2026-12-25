/**
 * Finishing a confirm that was cut off between the catalog's model and today's tables. The model took the press and
 * writes its items whatever happens to the page; today's half was left to the request, which a reload ends. Here that
 * half is written from the plan the model took, as the person who pressed Import, at the time they pressed it. The one
 * thing not to break: it is the store's own confirm, one atomic batch written only while the import is open, so of two
 * writers at once the second writes nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { DecidedBy } from "@inventory/catalog-contract/Import/values/DecidedBy.value"
import { OutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { Activity } from "@inventory/kernel/Activity"
import { ActingOperator } from "@inventory/kernel/Actor"
import type { OrganizationId } from "@inventory/kernel/Ids"
import { ActivityId } from "@inventory/kernel/Ids"
import type { OrganizationRecordsShape } from "@inventory/kernel/OrganizationRecords"
import { scheduledWrite } from "@inventory/kernel/OrganizationRecords"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { skipKeyOf } from "../Draft/ImportBatches.rules.ts"
import { ImportStore } from "../Import/ImportStore.port.ts"
import { ConfirmWrite } from "../Import/values/ConfirmWrite.value.ts"
import { Confirmed } from "../Import/values/Confirmed.value.ts"
import { ItemsAsRead, noItemsRead } from "../Import/values/ItemsAsRead.value.ts"
import { LineKept } from "../Import/values/LineKept.value.ts"
import { SuggestionStore } from "../Suggestion/SuggestionStore.port.ts"
import { ConfirmPlan } from "../values/ConfirmPlan.value.ts"
import { PlannedNotImported, PlannedRow } from "../values/PlannedRow.value.ts"
import { ConfirmPlanStore } from "./ConfirmPlanStore.port.ts"
import { CutOffConfirms } from "./CutOffConfirms.port.ts"
import type { CutOffConfirm } from "./values/CutOffConfirm.value.ts"
import type { StagedConfirmPlan } from "./values/StagedConfirmPlan.value.ts"
import type { StagedReplacement } from "./values/StagedReplacement.value.ts"

/**
 * How long a confirm is left to the request that pressed it before the schedule finishes it. One finished later than
 * this is said to the person; one finished sooner looks like any other.
 */
const leftToItsRequest = { minutes: 1 } as const

/** How long a confirm may wait to be finished before the log says it as an error, for an operator to look at. */
const longestWait = { hours: 1 } as const

/** The most cut-off confirms one run of the schedule tries. */
const mostInOneRun = 100

type ToFinish = {
  readonly cutOff: CutOffConfirm
  readonly staged: StagedConfirmPlan
}

/** The row of a plan that replaces a stored item, and that item at the revision the person was shown. */
type Replacing = Pick<StagedReplacement, "row" | "itemId" | "revision">

/** A confirm's plan to compare with what is stored now. */
type ToCompare = {
  readonly importId: ImportId
  readonly organizationId: OrganizationId
  readonly plan: ConfirmPlan
  readonly replacements: ReadonlyArray<Replacing>
}

// The plan, with each replacement whose stored item is no longer the one the person was shown left out and said so: the
// stored item keeps the later change.
// decision: 2026-11-30-keep-the-edit-when-an-item-changed-after-confirm
const planAgainst = ({
  plan,
  replacements,
  stored
}: Pick<ToCompare, "plan" | "replacements"> & {
  readonly stored: ReadonlyArray<StoredItem>
}): ConfirmPlan => {
  const revisions = HashMap.fromIterable(A.map(stored, (item) => [item.id, item.revision] as const))
  const standing = HashSet.fromIterable(
    A.map(
      A.filter(replacements, (one) => O.contains(HashMap.get(revisions, one.itemId), one.revision)),
      (one) => one.row
    )
  )
  return ConfirmPlan.make({
    draft: plan.draft,
    rows: A.map(plan.rows, (row) =>
      !PlannedRow.guards.Update(row) || HashSet.has(standing, skipKeyOf(row))
        ? row
        : PlannedNotImported.make({
            rowNumber: row.rowNumber,
            part: row.part,
            sku: row.sku,
            name: row.name,
            reason: OutcomeReason.cases.ChangedAfterConfirm.make({ sku: row.sku }),
            decidedBy: DecidedBy.cases.Nobody.make({})
          })
    )
  })
}

/**
 * Compare a confirm's plan with the stored items as they are now, right before it is written.
 *
 * **When to use**
 *
 * Use to work out what a confirm the model already took may still write: an item edited since the person was shown it
 * keeps the edit, and its row is left out and says so.
 *
 * **Details**
 *
 * Answers the plan as it can be written, with what it was compared with, which the store checks again in its batch: on
 * `ItemsChanged` nothing was written, so compare again. A plan that replaces nothing depends on no stored item.
 *
 * @see {@link finishCutOffConfirm} for the write of a confirm its own request did not finish
 * @category programs
 */
export const comparedNow = Effect.fnUntraced(function* ({
  importId,
  organizationId,
  plan,
  replacements
}: ToCompare): Effect.fn.Return<
  { readonly plan: ConfirmPlan; readonly read: ItemsAsRead },
  StorageUnavailable,
  ImportStore | SuggestionStore
> {
  const replaced = A.filter(plan.rows, PlannedRow.guards.Update)
  if (A.isReadonlyArrayEmpty(replaced)) return { plan, read: noItemsRead }
  const imports = yield* ImportStore
  const suggestionStore = yield* SuggestionStore
  const keys = A.dedupe(A.map(replaced, (row) => skuKey(row.item)))
  const stored = yield* imports.storedAmong(keys, organizationId)
  const created = yield* imports.createdRows(importId, organizationId)
  const suggestions = yield* suggestionStore.list(importId, organizationId)
  return {
    plan: planAgainst({ plan, replacements, stored }),
    read: ItemsAsRead.cases.Performed.make({
      keys,
      items: A.map(stored, (item) => ({ id: item.id, revision: item.revision })),
      created: A.map(created, (row) => ({ rowNumber: row.rowNumber, part: row.part })),
      suggestions: A.map(suggestions, (suggestion) => suggestion.id)
    })
  }
})

// The line of a confirm finished late: who pressed Import, and when it was finished. None for one finished in time.
// decision: 2026-12-25-a-confirm-finished-late-is-said
const lateLine = Effect.fnUntraced(function* (
  audit: Activity
): Effect.fn.Return<O.Option<Activity>, never, SecureRandom.SecureRandom> {
  const now = yield* DateTime.now
  if (!DateTime.isGreaterThan(now, DateTime.add(audit.createdAt, leftToItsRequest))) return O.none()
  const random = yield* SecureRandom.SecureRandom
  const id = yield* random.uuidV4()
  return O.some(
    Activity.make(Struct.assign(audit, { id: ActivityId.make(id), action: "FinishedACutOffImport", createdAt: now }))
  )
})

/**
 * Write a cut-off confirm in today's tables, from the plan the model took.
 *
 * **Details**
 *
 * Answers whether the import is confirmed there now, by this write or by one that came first. `false` when the draft or
 * a stored item changed while this was worked out: nothing was written, and the next try reads them again.
 *
 * Written later than a minute after the press, the same batch says so in a second Activity line.
 *
 * @category programs
 */
export const finishCutOffConfirm = Effect.fn("CutOffConfirms.finish")(function* ({
  cutOff,
  staged
}: ToFinish): Effect.fn.Return<boolean, StorageUnavailable, ImportStore | SuggestionStore | SecureRandom.SecureRandom> {
  const imports = yield* ImportStore
  const random = yield* SecureRandom.SecureRandom
  const { plan, read } = yield* comparedNow({
    importId: cutOff.importId,
    organizationId: cutOff.organizationId,
    plan: staged.plan,
    replacements: staged.replacements
  })
  const itemIds = yield* Effect.forEach(
    A.filter(plan.rows, PlannedRow.guards.Ready),
    () => Effect.map(random.uuidV4(), (id) => ItemId.make(id)),
    { concurrency: 1 }
  )
  const line = yield* random.uuidV4()
  const audit = Activity.make({
    id: ActivityId.make(line),
    organizationId: cutOff.organizationId,
    actorId: cutOff.confirmedById,
    actorName: cutOff.confirmedByName,
    action: "ImportedItems",
    detail: "",
    agent: O.none(),
    operator: cutOff.confirmedOperator,
    createdAt: cutOff.confirmedAt
  })
  const finishedLate = yield* lateLine(audit)
  const write = imports.commit(
    ConfirmWrite.make({
      draft: cutOff.importId,
      fileName: cutOff.fileName,
      confirm: cutOff.confirm,
      // The plan does not keep the language of the press, and a guess would be stored as a fact.
      stamp: O.none(),
      expected: cutOff.revision,
      read,
      plan,
      itemIds,
      audit,
      // The model took the press, so it keeps the line.
      line: LineKept.Enum.ByTheModel,
      finishedLate
    })
  )
  // An operator reading the import is not the one who pressed Import.
  const done = yield* Effect.updateContext(write, (context: Context.Context<never>) =>
    Context.omit(ActingOperator)(context)
  )
  const said = Effect.annotateLogs({ "import.id": cutOff.importId, "domain.correlation_id": cutOff.confirm })
  const notYet = Effect.logWarning("A cut-off confirm could not be finished yet: what it was read with changed").pipe(
    said,
    Effect.as(false)
  )
  return yield* Confirmed.match(done, {
    Confirmed: () =>
      Effect.logWarning("A confirm cut off between the catalog's model and D1 was finished").pipe(
        said,
        Effect.as(true)
      ),
    // Its own request, or another reader, wrote it first.
    Closed: () => Effect.succeed(true),
    Moved: () => notYet,
    ItemsChanged: () => notYet
  })
})

/**
 * What finishing a cut-off confirm found by the schedule needs.
 *
 * @category services
 */
export type FinishingNeeds = ConfirmPlanStore | ImportStore | SuggestionStore | SecureRandom.SecureRandom

// One found by the schedule. Not finished, the next run finds it again.
const finishFound = Effect.fnUntraced(function* (
  cutOff: CutOffConfirm
): Effect.fn.Return<boolean, StorageUnavailable, FinishingNeeds> {
  const plans = yield* ConfirmPlanStore
  const staged = yield* plans.get({ organizationId: cutOff.organizationId, commandId: cutOff.confirm })
  if (O.isNone(staged)) {
    yield* Effect.logError("A cut-off confirm has no staged plan to be finished from").pipe(
      Effect.annotateLogs({ "import.id": cutOff.importId, "domain.correlation_id": cutOff.confirm })
    )
    return false
  }
  return yield* finishCutOffConfirm({ cutOff, staged: staged.value })
})

// How many of the `waiting` confirms this run passes over. Of more than one run can try, each minute's run takes the next
// hundred and then starts again, so confirms that fail every time never keep the others from being tried.
const passedOver = ({ now, waiting }: { readonly now: DateTime.Utc; readonly waiting: number }): number => {
  const minute = now.pipe(DateTime.startOf("day"), DateTime.distance(now), Duration.toMinutes, Math.floor)
  return (minute % Math.ceil(waiting / mostInOneRun)) * mostInOneRun
}

// Whatever stops one, a store that is away or a record that cannot be read, is logged and costs the others nothing.
// Only what kind of thing it was is said: a defect can quote what is stored.
const leftForNext = Effect.fnUntraced(function* ({
  cutOff,
  errorType
}: {
  readonly cutOff: CutOffConfirm
  readonly errorType: string
}): Effect.fn.Return<boolean> {
  yield* Effect.logWarning("A cut-off confirm could not be finished; the next run tries again").pipe(
    Effect.annotateLogs({
      "import.id": cutOff.importId,
      "domain.correlation_id": cutOff.confirm,
      "error.type": errorType
    })
  )
  return false
})

// One confirm tried by a run at `now`: whether it is finished. The person is told that an import waiting this long is a
// problem on our side that is being worked on, so the log says it as an error, in the same words each time.
// decision: 2026-12-25-an-import-unfinished-for-an-hour-says-it-cannot-be-taken-back-yet
const triedAt = Effect.fnUntraced(function* ({
  cutOff,
  now,
  records
}: {
  readonly cutOff: CutOffConfirm
  readonly now: DateTime.Utc
  readonly records: Pick<OrganizationRecordsShape, "write"> | undefined
}): Effect.fn.Return<boolean, never, FinishingNeeds> {
  const tried = yield* scheduledWrite({
    records,
    organizationId: cutOff.organizationId,
    // Caught inside the write: a run that dies keeps its writer's ticket, and a ticket kept blocks closing the
    // organization.
    run: finishFound(cutOff).pipe(Effect.catchDefect(() => leftForNext({ cutOff, errorType: "Defect" })))
  }).pipe(
    Effect.catchTag("StorageUnavailable", () => Effect.asSome(leftForNext({ cutOff, errorType: "StorageUnavailable" })))
  )
  // A closed organization has nothing left to finish, and answers none.
  if (O.contains(tried, false) && DateTime.isGreaterThan(now, DateTime.add(cutOff.confirmedAt, longestWait))) {
    yield* Effect.logError("A confirm the catalog's model took has waited more than an hour to be finished").pipe(
      Effect.annotateLogs({ "import.id": cutOff.importId, "domain.correlation_id": cutOff.confirm })
    )
  }
  return O.contains(tried, true)
})

/**
 * Finish every confirm cut off at least a minute ago, in every organization, and answer how many were.
 *
 * **When to use**
 *
 * On a schedule, so a confirm is finished with no page open. A read of the import finishes its own sooner.
 *
 * **Details**
 *
 * One run tries at most a hundred, the longest waiting first; of more, the runs of the following minutes take the rest
 * in turn. One still not finished an hour after it was confirmed is said as an error at each try.
 *
 * @category programs
 */
export const finishCutOffConfirms = Effect.fn("CutOffConfirms.finishAll")(function* (
  records?: Pick<OrganizationRecordsShape, "write">
): Effect.fn.Return<number, StorageUnavailable, CutOffConfirms | FinishingNeeds> {
  const cutOffs = yield* CutOffConfirms
  const now = yield* DateTime.now
  const at = DateTime.subtract(now, leftToItsRequest)
  const waiting = yield* cutOffs.countBefore(at)
  if (waiting === 0) return 0
  const found = yield* cutOffs.before({ at, skip: passedOver({ now, waiting }), take: mostInOneRun })
  const finished = yield* Effect.forEach(found, (cutOff) => triedAt({ cutOff, now, records }), { concurrency: 1 })
  return A.filter(finished, (one) => one).length
})
