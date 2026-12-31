/**
 * Prepare the server command for one confirm press using the projected draft and its comparison items.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Schedule from "effect/Schedule"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"

import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { reviewDraft } from "../Draft/DraftReview.rules.ts"
import type { DraftCompared } from "../Draft/DraftStore.port.ts"
import { DraftStore } from "../Draft/DraftStore.port.ts"
import type { DraftRead } from "../Draft/values/DraftRead.value.ts"
import type { ImportNotFound } from "../Import/Import.rejection.ts"
import type { ReviewedImport } from "../Import/ImportCommands.port.ts"
import { notThere } from "../Import/ImportReader.rules.ts"
import * as ConfirmImport from "../Import/commands/ConfirmImport.command.ts"
import { ItemsStillBeingWritten } from "../Import/commands/TakeBackImport.command.ts"
import type { Digest } from "../Import/values/Digest.value.ts"
import { itemKeyOf } from "../Item/ItemText.schema.ts"
import type { ItemInstance } from "../Item/values/ItemInstance.value.ts"
import type { VersionedItem } from "../Item/values/VersionedItem.value.ts"
import type { Review } from "../Review/Review.rules.ts"
import type { Change } from "../values/Change.value.ts"
import type { ConfirmPlan } from "../values/ConfirmPlan.value.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import { confirmPlan, itemsWrittenBy, plannedItems } from "./Confirm.rules.ts"
import type { ConfirmPictureRow } from "./ConfirmDigest.rules.ts"
import { confirmPicture, digestOf } from "./ConfirmDigest.rules.ts"
import { ConfirmPlanStore } from "./ConfirmPlanStore.port.ts"
import { ConfirmStillSaving } from "./ConfirmStillSaving.rejection.ts"
import type { ConfirmReplacement } from "./values/ConfirmReplacement.value.ts"
import { StagedConfirmPlan } from "./values/StagedConfirmPlan.value.ts"
import { StagedReplacement } from "./values/StagedReplacement.value.ts"

/**
 * Wait for the stored draft place to cover the last committed change, for up to 10 seconds by default.
 *
 * @category programs
 */
export const waitForDraftRows = Effect.fn("Confirm.waitForDraftRows")(function* <E, R, PlaceE = never>(input: {
  readonly readLastChange: Effect.Effect<Change, E, R>
  readonly readPlace: Effect.Effect<Change, PlaceE>
  readonly timeout?: Duration.Input
}): Effect.fn.Return<void, ConfirmStillSaving | E | PlaceE, R> {
  const timeout = O.getOrElse(O.fromUndefinedOr(input.timeout), () => Duration.seconds(10))
  const last = yield* input.readLastChange
  yield* Effect.repeat(input.readPlace, {
    schedule: Schedule.spaced(Duration.millis(25)),
    until: (place) => place >= last
  }).pipe(
    Effect.timeoutOrElse({
      duration: timeout,
      orElse: () => Effect.fail(ConfirmStillSaving.make({}))
    })
  )
})

/** The rows `DraftRows` has written, reviewed once with the facts and what they are compared against. */
const readReviewed = Effect.fn("Confirm.readReviewed")(function* (input: {
  readonly importId: ImportKey
}): Effect.fn.Return<
  ReturnType<typeof reviewDraft> & { readonly written: DraftRead; readonly compared: DraftCompared },
  StorageUnavailable,
  DraftStore
> {
  const drafts = yield* DraftStore
  const written = yield* drafts.read(input.importId)
  const facts = yield* drafts.facts(input.importId)
  const compared = yield* drafts.compared({ importId: input.importId })
  return { ...reviewDraft({ written, facts, compared }), written, compared }
})

/** What a confirm of the review would do: its rows, with the stored items they were compared with. */
const pictureOf = (input: {
  readonly current: Review
  readonly compared: Pick<DraftCompared, "versioned">
}): ReadonlyArray<ConfirmPictureRow> =>
  confirmPicture({ rows: input.current.rows, storedItems: A.map(input.compared.versioned, (item) => item.stored) })

/**
 * An import reviewed as a confirm would be planned from now, by the one read the plan's builder makes too, so a screen
 * shown this review is refused only when something changed in between. An import the store holds no file for fails: a
 * review of no file would tell the person their file is empty.
 *
 * @category programs
 */
export const reviewedImport = Effect.fn("Confirm.reviewedImport")(function* (input: {
  readonly importId: ImportKey
}): Effect.fn.Return<ReviewedImport, StorageUnavailable, DraftStore> {
  const { written, compared, choices, decisions, current } = yield* readReviewed(input)
  if (O.isNone(compared.table)) return yield* StorageUnavailable.make({ during: "Read" })
  return { change: written.place.change, table: compared.table.value, compared, choices, decisions, current }
})

/**
 * What a press on the review names: the last change its stored rows had reached, and the digest of what a confirm
 * would do. The server answers it with the import's view, and the screen sends it back.
 *
 * @category programs
 */
export const pressPicture = Effect.fn("Confirm.pressPicture")(function* (
  reviewed: Pick<ReviewedImport, "change" | "compared" | "current">
): Effect.fn.Return<PressPicture> {
  const shown = yield* digestOf(pictureOf(reviewed))
  return PressPicture.make({ seen: reviewed.change, shown })
})

/** The version of each stored item a plan was compared with, by the item's id: all that is kept of those items. */
type ComparedVersions = HashMap.HashMap<VersionedItem["stored"]["id"], VersionedItem["version"]>

/** The digest of what a confirm of the review would do, and the stored items it would replace. */
const pressedOf = Effect.fnUntraced(function* (
  reviewed: Parameters<typeof pictureOf>[0]
): Effect.fn.Return<{ readonly digest: Digest; readonly replaced: ReadonlyArray<ConfirmReplacement> }> {
  const picture = pictureOf(reviewed)
  const digest = yield* digestOf(picture)
  const replaced = A.filterMap(
    picture,
    Filter.fromPredicateOption((row) => (row.update ? O.map(row.compared, ([target]) => target) : O.none()))
  )
  return { digest, replaced }
})

/**
 * What the stored rows plan now: the plan with its digest, the change it was made at and the stored items it was compared
 * with.
 *
 * **Gotchas**
 *
 * A running function keeps every value it has named until it returns. The file's table, the review and the picture are
 * each the size of the file, so each is named only in the function that needs it, and none of them is held while the
 * plan is staged.
 */
const plannedNow = Effect.fn("Confirm.plannedNow")(function* (input: {
  readonly importId: ImportKey
  readonly readAuthor: ReadAuthor
}): Effect.fn.Return<
  {
    readonly planAt: Change
    readonly digest: Digest
    readonly plan: ConfirmPlan
    readonly replaced: ReadonlyArray<ConfirmReplacement>
    readonly versions: ComparedVersions
  },
  StorageUnavailable,
  DraftStore
> {
  const { compared, current, deciders, planAt } = yield* Effect.map(readReviewed(input), (reviewed) => ({
    compared: { versioned: reviewed.compared.versioned },
    current: reviewed.current,
    deciders: A.map(reviewed.written.decisions, (row) => Tuple.make(row.row, row.by)),
    planAt: reviewed.written.place.change
  }))
  const { digest, replaced } = yield* pressedOf({ compared, current })
  const names = yield* Effect.forEach(
    A.dedupe(A.map(deciders, ([, by]) => by)),
    (by) => Effect.map(input.readAuthor(by), (name) => Tuple.make(by, name)),
    { concurrency: 1 }
  )
  const nameOf = R.fromEntries(names)
  // By the row decided, as the plan looks them up: one member can have decided many rows.
  const authors = R.getSomes(R.fromIterableWith(deciders, ([row, by]) => [row, O.flatten(R.get(nameOf, by))] as const))
  return {
    planAt,
    digest,
    plan: confirmPlan({ draft: input.importId, review: current, authors }),
    replaced,
    versions: HashMap.fromIterable(A.map(compared.versioned, (item) => Tuple.make(item.stored.id, item.version)))
  }
})

/**
 * Whether one of the items `writes` names was written between the two reads: an item stored since, or one on another
 * version, whether another import or a person moved it.
 */
const writtenMeanwhile = (input: {
  readonly organizationId: string
  readonly writes: ReadonlyArray<ItemInstance>
  readonly before: ComparedVersions
  readonly now: ReadonlyArray<VersionedItem>
}): boolean => {
  const asked = HashSet.fromIterable(input.writes)
  return A.some(
    input.now,
    ({ stored, version }) =>
      HashSet.has(asked, itemKeyOf({ organizationId: input.organizationId, sku: skuKey(stored) }))
      && input.before.pipe(
        HashMap.get(stored.id),
        O.match({
          onNone: () => true,
          onSome: (was) => !Eq.equals(was, version)
        })
      )
  )
}

/** The name kept for a member who decided a row, or none. */
type ReadAuthor = (memberId: string) => Effect.Effect<O.Option<string>, StorageUnavailable>

/** The organization's items stored now under these SKU keys, each with its version. */
type ReadStoredItems = (keys: ReadonlyArray<string>) => Effect.Effect<ReadonlyArray<VersionedItem>, StorageUnavailable>

/**
 * Refuse the confirm while another import is writing one of the items it would write, or when such an item was written
 * after `compared` was read. `readWriting` answers false for an import that has just finished, so the stored items are
 * read once more after it.
 */
const refuseStillWriting = Effect.fnUntraced(function* (input: {
  readonly organizationId: string
  readonly writes: ReadonlyArray<ItemInstance>
  readonly plan: ConfirmPlan
  readonly compared: ComparedVersions
  readonly readStoredItems: ReadStoredItems
  readonly readWriting: (items: A.NonEmptyReadonlyArray<ItemInstance>) => Effect.Effect<boolean, StorageUnavailable>
}): Effect.fn.Return<void, ItemsStillBeingWritten | StorageUnavailable> {
  const { organizationId, writes, compared } = input
  if (!A.isReadonlyArrayNonEmpty(writes)) return
  const writing = yield* input.readWriting(writes)
  if (writing) return yield* ItemsStillBeingWritten.make({})
  // Every SKU the plan writes, stored when it was compared or not, one a person typed among them.
  const now = yield* input.readStoredItems(A.dedupe(A.map(plannedItems(input.plan), ({ item }) => skuKey(item))))
  if (writtenMeanwhile({ organizationId, writes, before: compared, now })) return yield* ItemsStillBeingWritten.make({})
})

/**
 * Prepare a confirm for an already authorized import. The handler supplies its organization, current aggregate
 * change, the stored items under the keys it is asked for, and display names for the draft's decision makers.
 * Each replacement is staged with the `Item` aggregate's version of its item that the draft's comparison answered with
 * the values its row is compared with, and no version is read again, so the batch replaces an item only on the version the
 * person reviewed against: an edit landing after that read is kept.
 * Send the returned command using the same command id. Replays use the first staged input, including its place and
 * digest, even if the first send already advanced the import. `replacements` are the stored items as they were staged.
 *
 * **Details**
 *
 * `readWriting` is asked about every item the confirm would write, the new ones as well as those it replaces: when
 * another import is still writing one of them, the confirm is refused with `ItemsStillBeingWritten` and nothing is
 * staged, so the person presses again once that import's items are written, and a row counted as new then reads as
 * already there. It is asked after the items are read, since the plan says which items are written. An import may end
 * its writing between the two, so the stored items are then read a second time, and the confirm is refused the same
 * way when one it would write is stored since, or is on another version, whoever moved it. Staged with the older
 * version, the model would leave that item as it is, and the person would read of a replacement that was not made.
 *
 * decision: 2026-12-15-a-confirm-waits-for-the-items-still-being-written
 * decision: 2026-12-26-a-confirm-waits-for-new-items-still-being-written-too
 *
 * @category programs
 */
export const prepareConfirm = Effect.fn("Confirm.prepare")(function* <E, R>(input: {
  readonly importId: ImportKey
  readonly organizationId: string
  readonly commandId: ConfirmId
  readonly seen: Change
  readonly shown: Digest
  readonly readLastChange: Effect.Effect<Change, E, R>
  readonly readStoredItems: ReadStoredItems
  readonly readAuthor: ReadAuthor
  /** Whether another import is still writing any of these items, the ones the confirm would create or replace. */
  readonly readWriting: (items: A.NonEmptyReadonlyArray<ItemInstance>) => Effect.Effect<boolean, StorageUnavailable>
  readonly timeout?: Duration.Input
}): Effect.fn.Return<
  { readonly command: ConfirmImport.Command; readonly replacements: StagedConfirmPlan["replacements"] },
  E | ConfirmStillSaving | ImportNotFound | ItemsStillBeingWritten | StorageUnavailable,
  R | DraftStore | ConfirmPlanStore
> {
  const drafts = yield* DraftStore
  const plans = yield* ConfirmPlanStore
  const first = yield* plans.get({ organizationId: input.organizationId, commandId: input.commandId })
  const staged = yield* O.match(first, {
    onSome: Effect.succeed,
    onNone: Effect.fn("Confirm.buildPlan")(function* (): Effect.fn.Return<
      StagedConfirmPlan,
      E | ConfirmStillSaving | ItemsStillBeingWritten | StorageUnavailable,
      R
    > {
      yield* waitForDraftRows({
        ...input,
        readPlace: Effect.map(drafts.read(input.importId), (read) => read.place.change)
      })
      const { digest, plan, planAt, replaced, versions } = yield* plannedNow(input).pipe(
        Effect.provideService(DraftStore, drafts)
      )
      const writes = itemsWrittenBy({ organizationId: input.organizationId, plan })
      yield* refuseStillWriting({
        organizationId: input.organizationId,
        writes,
        plan,
        compared: versions,
        readStoredItems: input.readStoredItems,
        readWriting: input.readWriting
      })
      return yield* plans.stage({
        organizationId: input.organizationId,
        plan: StagedConfirmPlan.make({
          commandId: input.commandId,
          seen: input.seen,
          shown: input.shown,
          planAt,
          digest,
          plan,
          replacements: A.map(replaced, (target) =>
            StagedReplacement.make(
              Struct.assign(target, { version: versions.pipe(HashMap.get(target.itemId), O.flatten) })
            )
          )
        })
      })
    })
  })
  if (staged.plan.draft !== input.importId) return yield* notThere
  const items = plannedItems(staged.plan)
  const command = ConfirmImport.Command.make({
    importId: staged.plan.draft,
    seen: staged.seen,
    shown: staged.shown,
    planAt: staged.planAt,
    plan: staged.digest,
    planId: staged.commandId,
    created: A.countBy(items, PlannedRow.guards.Ready),
    updated: A.countBy(items, PlannedRow.guards.Update),
    already: A.countBy(staged.plan.rows, PlannedRow.guards.Already),
    notImported: A.countBy(staged.plan.rows, PlannedRow.guards.NotImported)
  })
  return { command, replacements: staged.replacements }
})
