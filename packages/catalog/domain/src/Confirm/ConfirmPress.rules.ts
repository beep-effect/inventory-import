/**
 * Prepare the server command for one confirm press using the projected draft and its comparison items.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Schedule from "effect/Schedule"
import * as Struct from "effect/Struct"
import * as Tuple from "effect/Tuple"

import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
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
import { ItemRowStore } from "../Item/ItemRowStore.port.ts"
import { itemKeyOf } from "../Item/ItemText.schema.ts"
import type { ItemInstance } from "../Item/values/ItemInstance.value.ts"
import type { Review } from "../Review/Review.rules.ts"
import type { Change } from "../values/Change.value.ts"
import type { ImportKey } from "../values/ImportKey.id.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import { confirmPlan, plannedItems } from "./Confirm.rules.ts"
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
 * this one function, so a screen shown the view's digest is refused only when something changed in between.
 */
const readPicture = Effect.fn("Confirm.readPicture")(function* (input: {
  readonly importId: ImportKey
  readonly readStoredItems: Effect.Effect<ReadonlyArray<StoredItem>, StorageUnavailable>
}): Effect.fn.Return<
  {
    readonly written: DraftRead
    readonly current: Review
    readonly picture: ReadonlyArray<ConfirmPictureRow>
    readonly digest: Digest
  },
  StorageUnavailable,
  DraftStore
> {
  const drafts = yield* DraftStore
  const written = yield* drafts.read(input.importId)
  const facts = yield* drafts.facts(input.importId)
  const compared = yield* drafts.compared({ importId: input.importId })
  const storedItems = yield* input.readStoredItems
  const { current } = reviewDraft({
    written,
    facts,
    compared: { ...compared, storedItems: A.map(storedItems, fieldsOf) }
  })
  const picture = confirmPicture({ rows: current.rows, storedItems })
  const digest = yield* digestOf(picture)
  return { written, current, picture, digest }
})

/**
 * What a press of the import names now: the last change `DraftRows` has written of it, and the digest of what a
 * confirm would do (`readPicture`). The server answers it with the import's view; the screen sends it back.
 *
 * @category programs
 */
export const pressPicture = Effect.fn("Confirm.pressPicture")(function* (input: {
  readonly importId: ImportKey
  readonly readStoredItems: Effect.Effect<ReadonlyArray<StoredItem>, StorageUnavailable>
}): Effect.fn.Return<{ readonly seen: Change; readonly shown: Digest }, StorageUnavailable, DraftStore> {
  const { written, digest } = yield* readPicture(input)
  return { seen: written.place.change, shown: digest }
})

/**
 * Prepare a confirm for an already authorized import. The handler supplies its organization, current aggregate
 * change, stored items with their ids and revisions, and display names for the draft's decision makers.
 * Each replacement is staged with the `Item` aggregate's version of its item as `ItemRowStore` holds it then, read
 * once here and never again, so the batch replaces an item only on the version the person reviewed against.
 * Send the returned command using the same command id. Replays use the first staged input, including its place and
 * digest, even if the first send already advanced the import. `replacements` are the stored items as they were staged:
 * today's write compares with these, so an item edited since is not taken for the one the person saw.
 *
 * **Details**
 *
 * A replacement whose item `ItemRowStore` holds no row of is staged with no version, and the batch then leaves the
 * item as the model holds it. `readWriting` is asked about those items: when one of them is an item an earlier import
 * the model holds is still writing, the confirm is refused with `ItemsStillBeingWritten` and nothing is staged, so the
 * person presses again once that import's items are written. An item stored before the model, which the seed has not
 * reached, goes on as before.
 *
 * decision: 2026-12-15-a-confirm-waits-for-the-items-still-being-written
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
  readonly readStoredItems: Effect.Effect<ReadonlyArray<StoredItem>, StorageUnavailable>
  readonly readAuthor: (memberId: string) => Effect.Effect<O.Option<string>, StorageUnavailable>
  /** Whether any of these items, which `ItemRowStore` holds no row of, is one a held import still writes. */
  readonly readWriting: (items: A.NonEmptyReadonlyArray<ItemInstance>) => Effect.Effect<boolean, StorageUnavailable>
  readonly timeout?: Duration.Input
}): Effect.fn.Return<
  { readonly command: ConfirmImport.Command; readonly replacements: StagedConfirmPlan["replacements"] },
  E | ConfirmStillSaving | ImportNotFound | ItemsStillBeingWritten | StorageUnavailable,
  R | DraftStore | ConfirmPlanStore | ItemRowStore
> {
  const drafts = yield* DraftStore
  const plans = yield* ConfirmPlanStore
  const itemRows = yield* ItemRowStore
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
      const { written, current, picture, digest } = yield* readPicture(input).pipe(
        Effect.provideService(DraftStore, drafts)
      )
      const names = yield* Effect.forEach(
        A.dedupe(A.map(written.decisions, (row) => row.by)),
        (by) => Effect.map(input.readAuthor(by), (name) => Tuple.make(by, name)),
        { concurrency: 1 }
      )
      const authors = R.getSomes(R.fromEntries(names))
      // The item a replacement names, keyed as the `Item` aggregate keys it (`itemKeyOf` of the SKU's key).
      const replaced = A.filterMap(
        picture,
        Filter.fromPredicateOption((row) =>
          row.update
            ? O.map(row.compared, ([target, fields]) =>
                Tuple.make(target, itemKeyOf({ organizationId: input.organizationId, sku: skuKey(fields) }))
              )
            : O.none()
        )
      )
      const replacedItems = A.dedupe(A.map(replaced, ([, item]) => item))
      const versions = yield* itemRows.versions(replacedItems, input.organizationId)
      // An item the model has no row of yet, of an import still writing its items: refused, and nothing staged.
      const unheld = A.filter(replacedItems, (item) => !HashMap.has(versions, item))
      if (A.isReadonlyArrayNonEmpty(unheld) && (yield* input.readWriting(unheld))) {
        return yield* ItemsStillBeingWritten.make({})
      }
      return yield* plans.stage({
        organizationId: input.organizationId,
        plan: StagedConfirmPlan.make({
          commandId: input.commandId,
          seen: input.seen,
          shown: input.shown,
          planAt: written.place.change,
          digest,
          plan: confirmPlan({ draft: input.importId, review: current, authors }),
          replacements: A.map(replaced, ([target, item]) =>
            StagedReplacement.make(Struct.assign(target, { version: HashMap.get(versions, item) }))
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
