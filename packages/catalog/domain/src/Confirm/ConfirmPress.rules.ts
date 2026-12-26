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

import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { reviewDraft } from "../Draft/DraftReview.rules.ts"
import { DraftStore } from "../Draft/DraftStore.port.ts"
import type { DraftRead } from "../Draft/values/DraftRead.value.ts"
import type { ImportNotFound } from "../Import/Import.rejection.ts"
import { notThere } from "../Import/ImportReader.rules.ts"
import * as ConfirmImport from "../Import/commands/ConfirmImport.command.ts"
import { ItemsStillBeingWritten } from "../Import/commands/TakeBackImport.command.ts"
import type { Digest } from "../Import/values/Digest.value.ts"
import { itemKeyOf } from "../Item/ItemText.schema.ts"
import type { ItemInstance } from "../Item/values/ItemInstance.value.ts"
import type { VersionedItem } from "../Item/values/VersionedItem.value.ts"
import type { Review } from "../Review/Review.rules.ts"
import type { Change } from "../values/Change.value.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import { confirmPlan, itemsWrittenBy, plannedItems } from "./Confirm.rules.ts"
import type { ConfirmPictureRow } from "./ConfirmDigest.rules.ts"
import { confirmPicture, digestOf } from "./ConfirmDigest.rules.ts"
import { ConfirmPlanStore } from "./ConfirmPlanStore.port.ts"
import { ConfirmStillSaving } from "./ConfirmStillSaving.rejection.ts"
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

/**
 * What a confirm would do now, as the plan reads it: the rows `DraftRows` has written, reviewed with the facts and
 * what they are compared against, and that review's digest. The plan's builder and the view's press read it through
 * this one function, so a screen shown the view's digest is refused only when something changed in between. The items
 * are answered with their versions, so what is staged of an item is what its row was compared with.
 */
const readPicture = Effect.fn("Confirm.readPicture")(function* (input: {
  readonly importId: ImportKey
  readonly readStoredItems: Effect.Effect<ReadonlyArray<VersionedItem>, StorageUnavailable>
}): Effect.fn.Return<
  {
    readonly written: DraftRead
    readonly current: Review
    readonly picture: ReadonlyArray<ConfirmPictureRow>
    readonly digest: Digest
    readonly compared: ReadonlyArray<VersionedItem>
  },
  StorageUnavailable,
  DraftStore
> {
  const drafts = yield* DraftStore
  const written = yield* drafts.read(input.importId)
  const facts = yield* drafts.facts(input.importId)
  const matched = yield* drafts.compared({ importId: input.importId })
  const compared = yield* input.readStoredItems
  const storedItems = A.map(compared, (item) => item.stored)
  const { current } = reviewDraft({
    written,
    facts,
    compared: { ...matched, storedItems: A.map(storedItems, fieldsOf) }
  })
  const picture = confirmPicture({ rows: current.rows, storedItems })
  const digest = yield* digestOf(picture)
  return { written, current, picture, digest, compared }
})

/**
 * What a press of the import names now: the last change `DraftRows` has written of it, and the digest of what a
 * confirm would do (`readPicture`). The server answers it with the import's view; the screen sends it back.
 *
 * @category programs
 */
export const pressPicture = Effect.fn("Confirm.pressPicture")(function* (input: {
  readonly importId: ImportKey
  readonly readStoredItems: Effect.Effect<ReadonlyArray<VersionedItem>, StorageUnavailable>
}): Effect.fn.Return<{ readonly seen: Change; readonly shown: Digest }, StorageUnavailable, DraftStore> {
  const { written, digest } = yield* readPicture(input)
  return { seen: written.place.change, shown: digest }
})

/**
 * Whether another import wrote one of the items `writes` names between the two reads: an item stored since, or one on
 * another version at the revision it had. A person's edit moves the version and the revision together, and is not
 * taken for an import's write.
 */
const writtenMeanwhile = (input: {
  readonly organizationId: string
  readonly writes: ReadonlyArray<ItemInstance>
  readonly before: ReadonlyArray<VersionedItem>
  readonly now: ReadonlyArray<VersionedItem>
}): boolean => {
  const asked = HashSet.fromIterable(input.writes)
  const compared = HashMap.fromIterable(A.map(input.before, (item) => Tuple.make(item.stored.id, item)))
  return A.some(
    input.now,
    ({ stored, version }) =>
      HashSet.has(asked, itemKeyOf({ organizationId: input.organizationId, sku: skuKey(stored) }))
      && compared.pipe(
        HashMap.get(stored.id),
        O.match({
          onNone: () => true,
          onSome: (was) => was.stored.revision === stored.revision && !Eq.equals(was.version, version)
        })
      )
  )
}

/**
 * Refuse the confirm while another import is writing one of the items it would write, or when one wrote such an item
 * after `compared` was read. `readWriting` answers false for an import that has just finished, so the stored items are
 * read once more after it.
 */
const refuseStillWriting = Effect.fnUntraced(function* (input: {
  readonly organizationId: string
  readonly writes: ReadonlyArray<ItemInstance>
  readonly compared: ReadonlyArray<VersionedItem>
  readonly readStoredItems: Effect.Effect<ReadonlyArray<VersionedItem>, StorageUnavailable>
  readonly readWriting: (items: A.NonEmptyReadonlyArray<ItemInstance>) => Effect.Effect<boolean, StorageUnavailable>
}): Effect.fn.Return<void, ItemsStillBeingWritten | StorageUnavailable> {
  const { organizationId, writes, compared } = input
  if (!A.isReadonlyArrayNonEmpty(writes)) return
  const writing = yield* input.readWriting(writes)
  if (writing) return yield* ItemsStillBeingWritten.make({})
  const now = yield* input.readStoredItems
  if (writtenMeanwhile({ organizationId, writes, before: compared, now })) return yield* ItemsStillBeingWritten.make({})
})

/**
 * Prepare a confirm for an already authorized import. The handler supplies its organization, current aggregate
 * change, stored items with their ids and revisions, and display names for the draft's decision makers.
 * Each replacement is staged with the `Item` aggregate's version of its item that `readStoredItems` answered with the
 * values its row is compared with, and no version is read again, so the batch replaces an item only on the version the
 * person reviewed against: an edit landing after that read is kept.
 * Send the returned command using the same command id. Replays use the first staged input, including its place and
 * digest, even if the first send already advanced the import. `replacements` are the stored items as they were staged:
 * today's write compares with these, so an item edited since is not taken for the one the person saw.
 *
 * **Details**
 *
 * `readWriting` is asked about every item the confirm would write, the new ones as well as those it replaces: when
 * another import is still writing one of them, the confirm is refused with `ItemsStillBeingWritten` and nothing is
 * staged, so the person presses again once that import's items are written, and a row counted as new then reads as
 * already there. It is asked after the items are read, since the plan says which items are written. An import may end
 * its writing between the two, so the stored items are then read a second time, and the confirm is refused the same
 * way when one it would write is stored since, or is on another version at the same revision. Staged with the older
 * version, the model would leave that item as it is while D1, which compares its id and revision only, replaced it. A
 * person's edit moves the revision too: it goes on, and D1's write refuses it. A replacement of an item the model
 * holds no row of, stored before the model and not reached by the seed, is staged with no version: the model leaves
 * it, and D1 replaces it.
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
  readonly readStoredItems: Effect.Effect<ReadonlyArray<VersionedItem>, StorageUnavailable>
  readonly readAuthor: (memberId: string) => Effect.Effect<O.Option<string>, StorageUnavailable>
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
      const { written, current, picture, digest, compared } = yield* readPicture(input).pipe(
        Effect.provideService(DraftStore, drafts)
      )
      const names = yield* Effect.forEach(
        A.dedupe(A.map(written.decisions, (row) => row.by)),
        (by) => Effect.map(input.readAuthor(by), (name) => Tuple.make(by, name)),
        { concurrency: 1 }
      )
      const authors = R.getSomes(R.fromEntries(names))
      const plan = confirmPlan({ draft: input.importId, review: current, authors })
      const writes = itemsWrittenBy({ organizationId: input.organizationId, plan })
      yield* refuseStillWriting({
        organizationId: input.organizationId,
        writes,
        compared,
        readStoredItems: input.readStoredItems,
        readWriting: input.readWriting
      })
      const replaced = A.filterMap(
        picture,
        Filter.fromPredicateOption((row) => (row.update ? O.map(row.compared, ([target]) => target) : O.none()))
      )
      const versions = HashMap.fromIterable(A.map(compared, (item) => Tuple.make(item.stored.id, item.version)))
      return yield* plans.stage({
        organizationId: input.organizationId,
        plan: StagedConfirmPlan.make({
          commandId: input.commandId,
          seen: input.seen,
          shown: input.shown,
          planAt: written.place.change,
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
