/**
 * The import and item endpoints. The one thing a reader must not break: the browser never sends a row to write.
 * `commit` reads the staged file back from storage and runs the same pure `review` the screen ran, so a row the screen
 * refused cannot be written by a crafted request.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { SourceHash } from "@beep/locale/Entry"
import { ReaderLocale } from "@beep/locale/ReaderLocale"
import { wordsFor } from "@beep/locale/Words"
import type { SpanAttributes } from "@beep/observability/Keys"
import * as Meter from "@beep/observability/Meter"
import * as Span from "@beep/observability/Span"

import { ConfirmRequest, rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import { ImportView, OpenImports, openImportsShown } from "@inventory/catalog-contract/Import/Import.read"
import {
  AlreadyImported,
  DraftBusy,
  DraftMoved,
  ImportKept,
  ImportNotFound,
  UploadNotFound
} from "@inventory/catalog-contract/Import/Import.rejection"
import type {
  DownloadRequest,
  PressPicture,
  RemoveRequest,
  ReviewDownloadRequest,
  TakeBackRequest
} from "@inventory/catalog-contract/Import/Press.payload"
import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { CatalogStamp, stampFor } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ImportPlace } from "@inventory/catalog-contract/Import/values/ImportPlace.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { ReviewOutcome } from "@inventory/catalog-contract/Import/values/ReviewOutcome.value"
import type { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { OutcomeReason, RowOutcome, sayOutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { UploadDiscard } from "@inventory/catalog-contract/Staging/Upload.payload"
import { UploadChunk, UploadStart, uploadDiscard } from "@inventory/catalog-contract/Staging/Upload.payload"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import type { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import type { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import { Activity, activityActionWord } from "@inventory/kernel/Activity"
import type { DownloadFact } from "@inventory/kernel/ActivityCatalog"
import { ActivityFact, sayActivity } from "@inventory/kernel/ActivityCatalog"
import { CurrentActor, requireRole } from "@inventory/kernel/Actor"
import { ActivityId, currentReference } from "@inventory/kernel/Ids"
import { ownValue } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { confirmPlan, plannedItems } from "../Confirm/Confirm.rules.ts"
import { itemsChangedFailure } from "../Confirm/ConfirmChanged.rules.ts"
import { comparedNow, finishCutOffConfirm } from "../Confirm/CutOffConfirms.handler.ts"
import { ConfirmHeld } from "../Confirm/values/ConfirmHeld.value.ts"
import { ConfirmReplacement } from "../Confirm/values/ConfirmReplacement.value.ts"
import { skipKeyOf } from "../Draft/ImportBatches.rules.ts"
import { ImportResultStore } from "../Draft/ImportResultStore.port.ts"
import type { FixedCounts } from "../Draft/values/StoredResult.value.ts"
import { StoredResult } from "../Draft/values/StoredResult.value.ts"
import { ItemsOfRow } from "../Review/ItemsOfRow.reference.ts"
import { notImportedCsv } from "../Review/NotImported.rules.ts"
import type { Review } from "../Review/Review.rules.ts"
import { carryDecisions, needsAtStart, noHistory, review, ruleFixes } from "../Review/Review.rules.ts"
import { stagingProblem } from "../Staging/Staging.rules.ts"
import { chunkProblem } from "../Staging/Upload.rules.ts"
import { SuggestionStore } from "../Suggestion/SuggestionStore.port.ts"
import { UploadCommands } from "../Upload/UploadCommands.port.ts"
import { $I } from "../internal/identity.ts"
import type { ConfirmPlan } from "../values/ConfirmPlan.value.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import { splitPartOf } from "../values/SplitPart.value.ts"
import { importRows } from "./Import.metrics.ts"
import type { ImportCommandsShape } from "./ImportCommands.port.ts"
import { ImportCommands } from "./ImportCommands.port.ts"
import { ImportStore, draftTries } from "./ImportStore.port.ts"
import { StageUpload } from "./StageUpload.port.ts"
import { TakeBackPreviewStore } from "./TakeBackPreviewStore.port.ts"
import { ConfirmTaken } from "./values/ConfirmTaken.value.ts"
import { ConfirmWrite } from "./values/ConfirmWrite.value.ts"
import { Confirmed } from "./values/Confirmed.value.ts"
import { Draft } from "./values/Draft.value.ts"
import { DraftStatus } from "./values/DraftStatus.value.ts"
import type { FailedKind } from "./values/FailedKind.value.ts"
import { failedAction } from "./values/FailedKind.value.ts"
import { FailedWrite } from "./values/FailedWrite.value.ts"
import { ImportListQuery } from "./values/ImportListQuery.value.ts"
import { LineKept, takeBackLineKept } from "./values/LineKept.value.ts"
import { outcomeWord } from "./values/OutcomeWord.value.ts"
import { PastImportListQuery } from "./values/PastImportListQuery.value.ts"
import { TakeBackHeld } from "./values/TakeBackHeld.value.ts"
import { TakeBackPreviewRead } from "./values/TakeBackPreviewRead.value.ts"
import { TakeBackWrite } from "./values/TakeBackWrite.value.ts"
import { TookBack } from "./values/TookBack.value.ts"
import type { Upload } from "./values/Upload.value.ts"

/** How a confirm's send to the catalog's model is refused, in today's words: before anything is written. */
type ConfirmSendRefused = AlreadyImported | DraftBusy | DraftMoved | Forbidden | ImportNotFound | StorageUnavailable

const failure = ReviewFailure.cases

/** The write a take-back's request came to; `unrecorded` where the catalog's model has no record of the import. */
type TakeBackTried = {
  readonly actor: Member
  readonly write: TakeBackWrite
  readonly unrecorded: boolean
}

/** An import's review as the server works it out, with what it was worked out from. */
type ServerReview = {
  readonly table: StagedTable
  readonly suggestions: ReadonlyArray<Suggestion>
  readonly choices: ReadonlyArray<MappingChoice>
  readonly storedItems: ReadonlyArray<ItemFields>
  /** The stored items behind `storedItems`, each with its id and the revision the review compared the file with. */
  readonly compared: ReadonlyArray<StoredItem>
  readonly createdRows: ReadonlyArray<number>
  readonly createdIds: ReadonlyArray<RowId>
  readonly decisions: SavedDecisions
  readonly saved: SavedDecisions
  readonly authors: R.ReadonlyRecord<string, string>
  readonly current: Review
}

/** A row a confirm created an item from: its row in the file, and its part when the row holds several items. */
type CreatedFrom = { readonly rowNumber: number; readonly part: O.Option<number> }

/** The same from a stored row, whose part is 0 when it holds one item. */
const createdFrom = ({ rowNumber, part }: { readonly rowNumber: number; readonly part: number }): CreatedFrom => ({
  rowNumber,
  part: splitPartOf(part)
})

/** What the model's rows say an import created and still has, and what the rules fixed in its last confirm. */
type WrittenByModel = { readonly created: ReadonlyArray<CreatedFrom>; readonly fixed: FixedCounts }

/** The id of the confirm in force or last taken back: the last one of the import's history. */
const lastConfirm = (history: ReadonlyArray<ImportEvent>): O.Option<string> =>
  O.map(A.findLast(history, ImportEvent.guards.Confirmed), ({ batchId }): string => batchId)

/** How many of a review's rows have an outcome. */
const rowsWith =
  (counts: Review["counts"]) =>
  (outcome: ReviewOutcome): number =>
    ReviewOutcome.match(outcome, {
      Ready: () => counts.ready,
      Decision: () => counts.decision,
      Cannot: () => counts.cannot,
      Out: () => counts.out,
      Already: () => counts.already
    })

/** A review's rows by the five outcome words, as a span says them: they add up to `import.rows`. */
const rowCounts = (counts: Review["counts"]): SpanAttributes => ({
  "import.rows": counts.rows,
  ...R.fromIterableWith(
    ReviewOutcome.literals,
    (outcome) => [`import.rows.${outcomeWord(outcome)}`, rowsWith(counts)(outcome)] as const
  )
})

/** How many rows of the file a written plan leaves out because their item was edited after the press. */
const changedAfterConfirm = (plan: ConfirmPlan): number =>
  pipe(
    plan.rows,
    A.filter((row) => PlannedRow.guards.NotImported(row) && OutcomeReason.guards.ChangedAfterConfirm(row.reason)),
    A.map((row) => row.rowNumber),
    A.dedupe,
    A.length
  )

/**
 * A confirmed review's rows on the metric: one count for each of the five outcome words, and one for the rows whose
 * item changed after the press. The review had those rows Ready, so they leave that count, and the six add up to the
 * rows in the file.
 */
const countRows = ({
  counts,
  plan
}: {
  readonly counts: Review["counts"]
  readonly plan: ConfirmPlan
}): Effect.Effect<void> => {
  const changed = changedAfterConfirm(plan)
  const written = rowsWith(Struct.assign(counts, { ready: counts.ready - changed }))
  return Effect.forEach(
    ReviewOutcome.literals,
    (outcome) => Meter.put(importRows, { "import.row.outcome": outcomeWord(outcome) }, written(outcome)),
    { discard: true, concurrency: 1 }
  ).pipe(Effect.andThen(Meter.put(importRows, { "import.row.outcome": "changed_after_confirm" }, changed)))
}

/**
 * A press on an import the catalog's model has no record of: written as before, with its own line, and its warning
 * logged with the import and the press.
 */
const writtenAsBefore = (unrecorded: {
  readonly warning: Effect.Effect<void>
  readonly importId: string
  readonly commandId: string
}): Effect.Effect<LineKept> =>
  unrecorded.warning.pipe(
    Effect.annotateLogs({ "import.id": unrecorded.importId, "domain.correlation_id": unrecorded.commandId }),
    Effect.as<LineKept>(LineKept.Enum.WithTheWrite)
  )

/** The import changed while it was being read: it is read again, at most `draftTries` times. */
class DraftContention extends S.TaggedError<DraftContention, { readonly brand: unique symbol }>(
  $I.id("DraftContention")
)("DraftContention", {}, { description: "The import changed while it was being read: it is read again." }) {
  static readonly is = S.is(this)
}

const contentionRetry = {
  schedule: Schedule.recurs(draftTries - 1),
  while: DraftContention.is
}

/**
 * What each endpoint of the imports group does: staging, reading, suggesting for, confirming, taking back, reopening and removing an import, and its downloads. The ports are resolved once,
 * when the group is built; an endpoint then needs only the actor, and the download, review-download and confirm endpoints also the reader's locale.
 *
 * @category programs
 */
export const importsEndpoints = Effect.gen(function* () {
  const imports = yield* ImportStore
  const suggestionStore = yield* SuggestionStore
  const random = yield* SecureRandom.SecureRandom
  // How a row becomes items: the screen's own `itemsOfRow`, so both review the same items.
  const itemsOf = yield* ItemsOfRow
  const stageUpload = yield* Effect.serviceOption(StageUpload)
  // Confirm, Take back, Remove and the reopen record their command in the catalog's model where the server runs one;
  // without one they write only what they write today.
  const commands = yield* Effect.serviceOption(ImportCommands)
  // An upload's beginning and its cancelling are recorded in the catalog's model first where the server runs one.
  const uploads = yield* Effect.serviceOption(UploadCommands)
  // What a take-back would do now is read from the model's rows where the server holds them.
  const previews = yield* Effect.serviceOption(TakeBackPreviewStore)
  // The rows the Result step lists, where the server holds the model's rows: the download is made from the same ones.
  const results = yield* Effect.serviceOption(ImportResultStore)

  // The audit line of something the actor did to an import, stamped now. Its detail is the store's to fill in, from
  // what the write counted.
  const auditLine: {
    (action: string): (actor: Member) => Effect.Effect<Activity>
    (actor: Member, action: string): Effect.Effect<Activity>
  } = dual(
    2,
    Effect.fnUntraced(function* (actor: Member, action: string): Effect.fn.Return<Activity> {
      const id = yield* random.uuidV4()
      const createdAt = yield* DateTime.now
      return Activity.make({
        id: ActivityId.make(id),
        organizationId: actor.organizationId,
        actorId: actor.id,
        actorName: actor.name,
        action,
        detail: "",
        agent: O.none(),
        createdAt
      })
    })
  )

  // A confirm or a take-back that fails on our side leaves its audit line ("ImportFailed", "TakeBackFailed"), so the
  // person and their colleagues see in Activity that it was tried and that nothing changed. Where a model runs, only a
  // press the model is known not to hold leaves it, and none is left when that cannot be read (`finishedForThem`).
  // Failing on our side is a defect, or the records not being reached (`StorageUnavailable`), which was a defect until
  // it was typed: the other typed failures are refusals the person reads (not allowed, the import gone or no longer
  // open, busy, a row the review refused, a draft moved on) and leave nothing, and an interrupt is not a failure. The
  // line is written after the failed write and on its own, so the write's rollback cannot take it along, and the store
  // writes it only while nothing the attempt sent is stored. The failure goes on to the person and to the log as it
  // was: the line never replaces it, and a line that cannot be written is logged at Warn and let go.
  const failedOnOurSide = <E>(cause: Cause.Cause<E>): boolean =>
    Cause.hasDies(cause) || cause.pipe(Cause.findErrorOption, O.exists(StorageUnavailable.is))
  /** Whether today's tables refused a write because the draft, or a stored item it was compared with, moved. */
  const refusedByTheStore = <E>(cause: Cause.Cause<E>): boolean =>
    cause.pipe(
      Cause.findErrorOption,
      O.exists((error) => DraftMoved.is(error) || DraftBusy.is(error))
    )
  /** Writes a failed write's audit line on its own; a line that cannot be written is logged at Warn and let go. */
  const sayFailed = (failure: {
    readonly actor: Member
    readonly kind: FailedKind
    readonly write: (line: Activity) => Effect.Effect<FailedWrite>
  }): Effect.Effect<void> =>
    Effect.flatMap(currentReference, (reference) =>
      auditLine(failure.actor, failedAction[failure.kind]).pipe(
        Effect.map((line) => Activity.make(Struct.assign(line, { reference }))),
        Effect.flatMap(failure.write),
        Effect.flatMap(imports.failed),
        Effect.flatMap((written) => {
          if (!written)
            return Effect.logDebug("A write died after it was stored, or its import is gone: no failure line")
          const message: string = activityActionWord(failedAction[failure.kind])
          const line = Effect.logInfo(message)
          return O.match(reference, {
            onNone: () => line,
            onSome: (id) => line.pipe(Effect.annotateLogs("reference", id))
          })
        }),
        Effect.ignoreCause({ log: "Warn", message: "The audit line of a failed write could not be written" })
      )
    )
  const saidWhenDies: {
    (failure: {
      readonly actor: Member
      readonly kind: FailedKind
      readonly write: (line: Activity) => Effect.Effect<FailedWrite>
    }): <A, E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
    <A, E, R>(
      self: Effect.Effect<A, E, R>,
      failure: {
        readonly actor: Member
        readonly kind: FailedKind
        readonly write: (line: Activity) => Effect.Effect<FailedWrite>
      }
    ): Effect.Effect<A, E, R>
  } = dual(
    2,
    <A, E, R>(
      self: Effect.Effect<A, E, R>,
      failure: {
        readonly actor: Member
        readonly kind: FailedKind
        readonly write: (line: Activity) => Effect.Effect<FailedWrite>
      }
    ): Effect.Effect<A, E, R> => Effect.onErrorIf(self, failedOnOurSide, () => sayFailed(failure))
  )

  // Which codes of this import the organization already has: the file's own, and any the person typed. Asked
  // with the keys, never by listing every item. `keys` are the keys asked, `found` the items as stored.
  const storedAmongFile: {
    (
      table: StagedTable,
      choices: ReadonlyArray<MappingChoice>,
      decisions: ReadonlyArray<RowDecision>
    ): (
      actor: Member
    ) => Effect.Effect<
      { readonly keys: ReadonlyArray<string>; readonly found: ReadonlyArray<StoredItem> },
      StorageUnavailable
    >
    (
      actor: Member,
      table: StagedTable,
      choices: ReadonlyArray<MappingChoice>,
      decisions: ReadonlyArray<RowDecision>
    ): Effect.Effect<
      { readonly keys: ReadonlyArray<string>; readonly found: ReadonlyArray<StoredItem> },
      StorageUnavailable
    >
  } = dual(
    4,
    Effect.fn("imports.storedAmongFile")(function* (
      actor: Member,
      table: StagedTable,
      choices: ReadonlyArray<MappingChoice>,
      decisions: ReadonlyArray<RowDecision>
    ): Effect.fn.Return<
      { readonly keys: ReadonlyArray<string>; readonly found: ReadonlyArray<StoredItem> },
      StorageUnavailable
    > {
      const blank = review({
        formatters: englishReviewFormatters,
        ...noHistory,
        table,
        choices,
        decisions: {},
        storedItems: [],
        itemsOf
      })
      const typed = A.filterMap(
        decisions,
        Filter.fromPredicateOption((decision) => R.get(decision.edits, "sku"))
      )
      const keys = A.dedupe(
        A.filter(
          [...A.map(blank.rows, (row) => skuKey({ sku: row.file.sku })), ...A.map(typed, (sku) => skuKey({ sku }))],
          Str.isNonEmpty
        )
      )
      const found = yield* imports.storedAmong(keys, actor.organizationId)
      return { keys, found }
    })
  )

  // The stored items the review compares the file's rows with.
  const storedFor: {
    (
      table: StagedTable,
      choices: ReadonlyArray<MappingChoice>,
      decisions: SavedDecisions
    ): (actor: Member) => Effect.Effect<ReadonlyArray<StoredItem>, StorageUnavailable>
    (
      actor: Member,
      table: StagedTable,
      choices: ReadonlyArray<MappingChoice>,
      decisions: SavedDecisions
    ): Effect.Effect<ReadonlyArray<StoredItem>, StorageUnavailable>
  } = dual(
    4,
    Effect.fn("imports.storedFor")(function* (
      actor: Member,
      table: StagedTable,
      choices: ReadonlyArray<MappingChoice>,
      decisions: SavedDecisions
    ): Effect.fn.Return<ReadonlyArray<StoredItem>, StorageUnavailable> {
      const { found } = yield* storedAmongFile(actor, table, choices, R.values(decisions))
      return found
    })
  )

  // The one place a review is worked out on the server, so the commit applies decisions exactly as the screen did.
  // The stored draft is normalised first: a lossless fix the person did not take is held back, whatever was saved.
  // `known` is the staged table when the caller already holds it (an upload that just finished), saving a read.
  // `created` is what earlier confirms of the import created, from the store its caller reads.
  const reviewOf: {
    (
      draft: Draft,
      table: StagedTable,
      created: ReadonlyArray<CreatedFrom>
    ): (actor: Member) => Effect.Effect<ServerReview, StorageUnavailable>
    (
      actor: Member,
      draft: Draft,
      table: StagedTable,
      created: ReadonlyArray<CreatedFrom>
    ): Effect.Effect<ServerReview, StorageUnavailable>
  } = dual(
    4,
    // Its span says the import, its rows by outcome and the cells the rules fixed. Never a row's value.
    Effect.fn("imports.reviewOf")(
      function* (
        actor: Member,
        draft: Draft,
        table: StagedTable,
        created: ReadonlyArray<CreatedFrom>
      ): Effect.fn.Return<ServerReview, StorageUnavailable> {
        const choices = yield* imports.choices(draft)
        const stored = yield* imports.decisions(draft.id, actor.organizationId)
        const compared = yield* storedFor(actor, table, choices, stored.decisions)
        const storedItems = A.map(compared, fieldsOf)
        const createdIds = A.map(created, rowId)
        // The rows behind them, as the view has always said them: one number per row, however many items it holds.
        const createdRows = A.dedupe(A.map(created, (item) => item.rowNumber))
        const decisions = carryDecisions({ table, choices, decisions: stored.decisions, mode: ruleFixes, itemsOf })
        // The stored suggestions: the review turns each into a proposal that waits, here exactly as on the screen.
        const suggestions = yield* suggestionStore.list(draft.id, actor.organizationId)
        return {
          table,
          suggestions,
          choices,
          storedItems,
          compared,
          createdRows,
          createdIds,
          decisions,
          // What is stored, before the rules' own fixes are held back: the rows that have a decision of their own.
          saved: stored.decisions,
          authors: stored.authors,
          current: review({
            formatters: englishReviewFormatters,
            table,
            choices,
            decisions,
            storedItems,
            createdIds,
            itemsOf,
            suggestions
          })
        }
      },
      <E, R>(effect: Effect.Effect<ServerReview, E, R>, _actor: Member, draft: Draft) =>
        effect.pipe(
          Span.before({ "import.id": draft.id }),
          Span.after((made) => ({
            ...rowCounts(made.current.counts),
            "import.review.fixed_cells": made.current.fixed.cells
          })),
          Span.outcome()
        )
    )
  )

  // The rows the import's confirms created an item from, as the import store keeps them.
  const createdInStore = Effect.fnUntraced(function* ({
    actor,
    draft
  }: {
    readonly actor: Member
    readonly draft: Draft
  }): Effect.fn.Return<ReadonlyArray<CreatedFrom>, StorageUnavailable> {
    const rows = yield* imports.createdRows(draft.id, actor.organizationId)
    return A.map(rows, createdFrom)
  })

  // What the model's rows say of the import, where they are the ones to show. The import store answers instead for an
  // import the model holds no confirm of, so its Take back button stays, and in two more cases. One is an import with
  // any take-back finished late, however many confirms and take-backs followed: such a take-back can keep an item
  // changed since that the model's walk had already removed, and only the store still names it. The other is a last
  // event that is a take-back whose walk the model has not recorded yet, though the take-back is done for the person
  // and its items kept are named at once. An import never confirmed asks the model nothing.
  const heldByModel = Effect.fn("imports.heldByModel")(function* ({
    actor,
    draft,
    history
  }: {
    readonly actor: Member
    readonly draft: Draft
    readonly history: ReadonlyArray<ImportEvent>
  }): Effect.fn.Return<O.Option<TakeBackPreviewRead>, StorageUnavailable> {
    const confirmed = A.some(history, ImportEvent.guards.Confirmed)
    const late = A.some(A.filter(history, ImportEvent.guards.TakenBack), ({ finishedLate }) => finishedLate)
    const read =
      confirmed && !late && O.isSome(previews)
        ? yield* previews.value.preview(draft.id, actor.organizationId)
        : O.none()
    const tookBack = O.exists(A.last(history), ImportEvent.guards.TakenBack)
    const behind = ({ confirms }: TakeBackPreviewRead): boolean => tookBack && A.isReadonlyArrayNonEmpty(confirms)
    return O.filter(read, P.not(behind))
  })

  // The rows whose items the import created and still has, and what the rules fixed in its last confirm, from the
  // model's rows. The rows are read from the items, not from the last confirm's outcomes, which say "already there" of
  // an item an earlier confirm created. None where `heldByModel` is none, and none until the model has written that very
  // confirm's items: what it holds before is an earlier confirm's.
  const writtenByModel = Effect.fn("imports.writtenByModel")(function* ({
    actor,
    draft,
    history,
    held
  }: {
    readonly actor: Member
    readonly draft: Draft
    readonly history: ReadonlyArray<ImportEvent>
    readonly held: O.Option<TakeBackPreviewRead>
  }): Effect.fn.Return<O.Option<WrittenByModel>, StorageUnavailable> {
    const last = lastConfirm(history)
    if (O.isNone(held) || O.isNone(previews) || O.isNone(results) || O.isNone(last)) return O.none()
    const asked = { importId: draft.id, organizationId: actor.organizationId }
    const fixed = yield* results.value.fixed(Struct.assign(asked, { confirm: last.value }))
    if (O.isNone(fixed)) return O.none()
    const rows = yield* previews.value.created(asked)
    return O.some({ created: A.map(rows, createdFrom), fixed: fixed.value })
  })

  const reviewView = Effect.fn("imports.reviewView")(function* ({
    actor,
    draft,
    requested
  }: {
    readonly actor: Member
    readonly draft: Draft
    readonly requested: ReadonlyArray<RowId>
  }): Effect.fn.Return<ImportView, StorageUnavailable> {
    const table = yield* imports.table(draft, actor.organizationId)
    const history = yield* imports.history(draft.id, actor.organizationId)
    const held = yield* heldByModel({ actor, draft, history })
    const written = yield* writtenByModel({ actor, draft, history, held })
    const created = yield* O.match(written, {
      onNone: () => createdInStore({ actor, draft }),
      onSome: (known) => Effect.succeed(known.created)
    })
    const { storedItems, decisions, current, choices, createdRows, createdIds, suggestions } = yield* reviewOf(
      actor,
      draft,
      table,
      created
    )
    const confirmed = !DraftStatus.is.Open(draft.status)
    const outcomes = confirmed ? yield* imports.outcomes(draft.id, actor.organizationId) : []
    const takeBack = yield* O.match(held, {
      onNone: () => imports.takeBackState(draft.id, actor.organizationId),
      onSome: (known) => Effect.succeed(TakeBackPreviewRead.toState(known))
    })
    // What matches took back is named only while the import is open: once confirmed there is nothing left to decide.
    const takenBack = confirmed ? [] : draft.takenBack
    const storedFixed = O.match(written, {
      onNone: () => imports.fixed(draft.id, actor.organizationId),
      onSome: ({ fixed }) => Effect.succeed(fixed)
    })
    const fixed = confirmed ? yield* storedFixed : { rows: 0, cells: 0 }
    // What a press names when the server can read the model's picture of the import.
    const press = O.isSome(commands)
      ? yield* commands.value.press({ importId: draft.id, actor })
      : O.none<PressPicture>()
    const ids = HashSet.fromIterable(requested)
    return ImportView.make({
      rowDetails: A.isReadonlyArrayEmpty(requested)
        ? []
        : A.filterMap(current.rows, ({ id, reasons, proposals }) =>
            HashSet.has(ids, id) ? Result.succeed({ id, reasons, proposals }) : Result.failVoid
          ),
      id: draft.id,
      fileName: draft.fileName,
      status: draft.status,
      startedBy: draft.actorName,
      createdAt: draft.createdAt,
      rowCount: draft.rowCount,
      storedItems,
      mapping: current.mapping,
      choices,
      unusedColumns: current.unusedColumns,
      createdRows,
      createdIds,
      decisions,
      suggestions,
      change: draft.change,
      revision: draft.revision,
      progress: {
        needsAtStart: draft.needsAtStart,
        needs: current.counts.needs,
        decision: current.counts.decision,
        cannot: current.counts.cannot,
        ready: current.counts.ready,
        fixedRows: current.fixed.rows,
        fixedCells: current.fixed.cells,
        rows: current.counts.rows
      },
      // A confirm stamps who and when in one statement: there is a result once the stamp is stored.
      result: O.map(draft.confirmed, (stamp) => ({
        importedBy: stamp.by,
        importedAt: stamp.at,
        created: A.countBy(outcomes, RowOutcome.guards.Created),
        updated: A.countBy(outcomes, RowOutcome.guards.Updated),
        already: A.countBy(outcomes, RowOutcome.guards.Already),
        notImported: A.countBy(outcomes, RowOutcome.guards.NotImported),
        takenBack: A.countBy(outcomes, RowOutcome.guards.TakenBack),
        fixed,
        rows: outcomes
      })),
      history,
      takeBack,
      takenBack,
      // Told by how the import was staged, never by `press`: that is read for an import the model has no record of too.
      legacyReview: !draft.modelStaged,
      press
    })
  })

  const viewOf: {
    (draft: Draft): (actor: Member) => Effect.Effect<ImportView, StorageUnavailable>
    (actor: Member, draft: Draft): Effect.Effect<ImportView, StorageUnavailable>
  } = dual(2, (actor: Member, draft: Draft) => reviewView({ actor, draft, requested: [] }))

  const find: {
    (id: string): (actor: Member) => Effect.Effect<Draft, ImportNotFound>
    (actor: Member, id: string): Effect.Effect<Draft, ImportNotFound>
  } = dual(
    2,
    Effect.fn("imports.find")(function* (
      actor: Member,
      id: string
    ): Effect.fn.Return<Draft, ImportNotFound | StorageUnavailable> {
      const draft = yield* imports.find(id, actor.organizationId)
      if (O.isNone(draft)) {
        return yield* ImportNotFound.make({
          detail: failure.MissingImport.make({}),
          organizationId: actor.organizationId
        })
      }
      return draft.value
    })
  )

  // A take-back cut off between the catalog's model and D1 leaves the model holding the import taken back, its walk
  // recorded, while D1 still holds its confirms in force and the import imported. The person confirmed this write when
  // they pressed Take back, so a read of the import, and a reopen before it acts, finish D1's take-back with the write a
  // second press runs: one atomic batch that marks only the confirms still unmarked, so of two reads at once the second
  // writes nothing and says nothing. Nothing new is sent to the model. It is said as a take-back finished late, in
  // Activity and on the Result step. The model's state names no presser, so the take-back's `takenBackBy` and its
  // Activity line name the member whose read or reopen finished it. Without a model, or where D1 holds nothing in
  // force, the model is not asked and nothing is written; a model that cannot be read, or a write that fails, is logged,
  // and the import is answered as it stands, to be finished on a later read. A press whose own request failed is
  // finished by that request, once it has left `takingBack` (`takenBackAfterFailure`).
  // decision: 2026-12-10-a-cut-off-take-back-is-finished-and-said
  // A completed walk can be visible before the request that started it gets to D1. Keep each
  // request separately, even retries of the same press, until it returns or is interrupted.
  const takingBack = yield* Ref.make<
    ReadonlyArray<{ readonly id: ImportId; readonly organizationId: Member["organizationId"] }>
  >([])

  // After recovery D1 keeps items edited since the import. The model's walk may already have removed them.
  const warnIfRecoveryKeptItems = Effect.fn("imports.warnIfRecoveryKeptItems")(function* (input: {
    readonly id: ImportId
    readonly organizationId: Member["organizationId"]
  }): Effect.fn.Return<void, StorageUnavailable> {
    const after = yield* imports.takeBackState(input.id, input.organizationId)
    if (A.isReadonlyArrayNonEmpty(after.kept)) {
      yield* Effect.logWarning(
        "A take-back finished late kept items changed after the import; the catalog's model may hold no row for them"
      ).pipe(Effect.annotateLogs({ "import.id": input.id, "import.take_back.kept": after.keptCount }))
    }
  })

  // A read or a reopen goes on where the model's take-back cannot be read, which is in the log: it finishes nothing.
  const unreadHoldsNone = (held: Effect.Effect<TakeBackHeld, StorageUnavailable>): Effect.Effect<TakeBackHeld> =>
    held.pipe(Effect.orElseSucceed(() => TakeBackHeld.Enum.NotHeld))

  const finishedIfCutOff: {
    (draft: Draft): (actor: Member) => Effect.Effect<Draft, ImportNotFound | StorageUnavailable>
    (actor: Member, draft: Draft): Effect.Effect<Draft, ImportNotFound | StorageUnavailable>
  } = dual(
    2,
    Effect.fn("imports.finishCutOffTakeBack")(function* (
      actor: Member,
      draft: Draft
    ): Effect.fn.Return<Draft, ImportNotFound | StorageUnavailable> {
      if (O.isNone(commands) || !DraftStatus.is.Imported(draft.status)) return draft
      const standing = yield* imports.takeBackState(draft.id, actor.organizationId)
      if (A.isReadonlyArrayEmpty(standing.confirms)) return draft
      const held = yield* commands.value.heldTakenBack({ importId: draft.id }).pipe(unreadHoldsNone)
      if (!TakeBackHeld.is.Walked(held)) return draft
      const pending = yield* Ref.get(takingBack)
      if (A.some(pending, (request) => request.id === draft.id && request.organizationId === actor.organizationId)) {
        return yield* find(actor, draft.id)
      }
      const takeBack = yield* random.uuidV4()
      const audit = yield* auditLine(actor, "FinishedACutOffTakeBack")
      const wrote = yield* imports
        .takeBack(
          TakeBackWrite.make({
            draft: draft.id,
            fileName: draft.fileName,
            takeBack,
            confirms: standing.confirms,
            audit,
            // The model kept its own line for the take-back it recorded, which Activity does not show: this one is
            // written with the batch, as a take-back finished late.
            line: LineKept.Enum.WithTheWrite,
            finishedLate: true
          })
        )
        .pipe(
          Effect.map((done) => !TookBack.guards.NothingInForce(done)),
          Effect.catch(() =>
            Effect.as(
              Effect.logWarning(
                "A take-back cut off between the catalog's model and D1 could not be finished: the import is answered as it stands"
              ).pipe(Effect.annotateLogs("import.id", draft.id)),
              false
            )
          )
        )
      if (wrote) {
        yield* warnIfRecoveryKeptItems({ id: draft.id, organizationId: actor.organizationId })
      }
      return yield* find(actor, draft.id)
    })
  )

  // Whether the confirm the model took is in today's tables now, by this write or by one that came first. A write that
  // fails or dies is logged and left: the import still opens, and the next read, or the schedule, tries again. Only what
  // kind of thing stopped it is said: a defect can quote what is stored.
  const finishedNow = (held: Extract<ConfirmHeld, { readonly kind: "CutOff" }>): Effect.Effect<boolean> => {
    const leftForNext = (errorType: string): Effect.Effect<boolean> =>
      Effect.logWarning("A cut-off confirm could not be written: the import is answered as still being written").pipe(
        Effect.annotateLogs({
          "import.id": held.cutOff.importId,
          "domain.correlation_id": held.cutOff.confirm,
          "error.type": errorType
        }),
        Effect.as(false)
      )
    return finishCutOffConfirm(held).pipe(
      Effect.provideService(ImportStore, imports),
      Effect.provideService(SuggestionStore, suggestionStore),
      Effect.provideService(SecureRandom.SecureRandom, random),
      Effect.catchTag("StorageUnavailable", () => leftForNext("StorageUnavailable")),
      Effect.catchDefect(() => leftForNext("Defect"))
    )
  }

  // A confirm is taken by the model first and written in today's tables by the request that pressed it. A request that
  // ends in between (a reload, a closed tab) leaves the model writing the items while the draft here stays open. The
  // person confirmed this write when they pressed Import, so a read of the import, and a reopen or a removal before it
  // acts, writes it from the plan the model took. While the model is still at it, the draft is answered as imported and
  // with no result, which the page says as being written, and it is never shown to be reviewed again. Where a press
  // waits and the model cannot be read, nobody knows which of the two it is: the request fails, to be tried again, and
  // the draft is not answered as open. A reopened draft still carries the stamp of the confirm before, which is not
  // this one's.
  const heldOf = ({
    actor,
    draft
  }: {
    readonly actor: Member
    readonly draft: Draft
  }): Effect.Effect<ConfirmHeld, StorageUnavailable> =>
    O.isNone(commands) || !DraftStatus.is.Open(draft.status)
      ? Effect.succeed(ConfirmHeld.cases.NotHeld.make({}))
      : commands.value.heldConfirm({ importId: draft.id, organizationId: actor.organizationId })
  const finishedAs = Effect.fn("imports.finishCutOffConfirm")(function* ({
    actor,
    draft,
    held
  }: {
    readonly actor: Member
    readonly draft: Draft
    readonly held: ConfirmHeld
  }): Effect.fn.Return<Draft, ImportNotFound | StorageUnavailable> {
    if (ConfirmHeld.guards.NotHeld(held)) return draft
    if (ConfirmHeld.guards.CutOff(held) && (yield* finishedNow(held))) return yield* find(actor, draft.id)
    return Struct.assign(draft, { status: DraftStatus.Enum.Imported, confirmed: O.none() })
  })
  const confirmFinished: {
    (draft: Draft): (actor: Member) => Effect.Effect<Draft, ImportNotFound | StorageUnavailable>
    (actor: Member, draft: Draft): Effect.Effect<Draft, ImportNotFound | StorageUnavailable>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      actor: Member,
      draft: Draft
    ): Effect.fn.Return<Draft, ImportNotFound | StorageUnavailable> {
      const held = yield* heldOf({ actor, draft })
      return yield* finishedAs({ actor, draft, held })
    })
  )

  // Whether `confirmFinished` only said the import imported, the model still writing the confirm: nothing of it is in
  // today's tables, so nothing may act on it yet.
  const onlySaidImported = ({ found, finished }: { readonly found: Draft; readonly finished: Draft }): boolean =>
    finished.revision === found.revision && finished.status !== found.status

  // One confirm: the import as stored, reviewed, planned and written while its draft is still at the revision that review
  // read (the store checks it in the confirm's own batch, and a draft moved on is the person's to look at:
  // `DraftMoved`). Whether the screen the person pressed on had read the import's last change is the catalog's model's
  // to judge, from the press (`beforeWrite`). A stored item can still be edited after the model took the press: the item
  // keeps that edit and its row is left out and says so, as when a cut-off confirm is finished, and the store checks it
  // once more in the batch. Answers the draft the confirm closed.
  // decision: 2026-11-30-keep-the-edit-when-an-item-changed-after-confirm
  const confirmChecked = Effect.fn("imports.confirmChecked")(
    function* ({
      actor,
      id,
      payload,
      stamp,
      tried,
      beforeWrite
    }: {
      readonly actor: Member
      readonly id: ImportId
      readonly stamp: CatalogStamp
      readonly payload: ConfirmRequest
      readonly tried: Ref.Ref<ReadonlyArray<ConfirmId>>
      /**
       * Sent once every check of today's write has passed, right before it: the confirm's command to the model. It is
       * given what a refusal says when a stored item the review compares with changed since the screen's
       * (`itemsChanged`) and the stored items this review would replace (`reviewed`), and answers where the confirm's
       * Activity line is kept (by the model where it took the press, else with the write) and the stored items the write
       * replaces: those the press was staged with, or `reviewed` where nothing is staged.
       */
      readonly beforeWrite: (input: {
        readonly itemsChanged: ReturnType<typeof itemsChangedFailure>
        readonly reviewed: ReadonlyArray<ConfirmReplacement>
      }) => Effect.Effect<ConfirmTaken, ConfirmSendRefused>
    }): Effect.fn.Return<Draft, ConfirmSendRefused> {
      const draft = yield* find(actor, id)
      yield* Span.note({ "import.revision": draft.revision })
      if (!DraftStatus.is.Open(draft.status)) return yield* closed(draft)
      const table = yield* imports.table(draft, actor.organizationId)
      const created = yield* createdInStore({ actor, draft })
      const { current, authors, storedItems, compared } = yield* reviewOf(actor, draft, table, created)
      yield* Span.note(rowCounts(current.counts))
      const plan = confirmPlan({ draft: draft.id, review: current, authors })
      // The confirm's id is the press's own, so a press sent again finds it stored; the ids of each item it creates are
      // made here, so the store only writes.
      const confirmId = payload.commandId
      const itemIds = yield* Effect.forEach(
        A.filter(plannedItems(plan), PlannedRow.guards.Ready),
        () => Effect.map(random.uuidV4(), (id) => ItemId.make(id)),
        { concurrency: 1 }
      )
      const audit = yield* auditLine(actor, "ImportedItems")
      const read = HashMap.fromIterable(A.map(compared, (item) => [skuKey(item), item] as const))
      const reviewed = A.filterMap(
        A.filter(plan.rows, PlannedRow.guards.Update),
        Filter.fromPredicateOption((row) =>
          read.pipe(
            HashMap.get(skuKey(row.item)),
            O.map((item) => ConfirmReplacement.make({ row: skipKeyOf(row), itemId: item.id, revision: item.revision }))
          )
        )
      )
      // Recorded in the catalog's model first, once every check of today's write has passed: refused there, nothing is
      // written here.
      const taken = yield* beforeWrite({
        itemsChanged: itemsChangedFailure({ rows: current.rows, storedItems }),
        reviewed
      })
      // Kept before it is sent: from here on the model may hold this press, so a refusal by today's tables is asked about.
      yield* Ref.update(tried, A.append(confirmId))
      const written = comparedNow({
        importId: draft.id,
        organizationId: actor.organizationId,
        plan,
        // As the press was staged with them. One sent again after an edit read that edit in the review above, and would
        // take it for what the person saw.
        replacements: taken.replacements
      }).pipe(
        Effect.provideService(ImportStore, imports),
        Effect.provideService(SuggestionStore, suggestionStore),
        Effect.flatMap((now) =>
          imports
            .commit(
              ConfirmWrite.make({
                draft: draft.id,
                fileName: draft.fileName,
                confirm: confirmId,
                stamp: O.some(stamp),
                plan: now.plan,
                itemIds,
                audit,
                expected: draft.revision,
                read: now.read,
                line: taken.line,
                finishedLate: O.none()
              })
            )
            .pipe(Effect.map((done) => ({ done, plan: now.plan })))
        )
      )
      // Overtaken between the comparison and the write, nothing was written: compared again, and written then.
      const { done, plan: writtenPlan } = yield* Effect.repeat(written, {
        while: (attempt) => Confirmed.guards.ItemsChanged(attempt.done),
        times: draftTries - 1
      })
      return yield* Confirmed.match(done, {
        // Counted once the store has written, from the plan it wrote: a press that wrote nothing counts nothing.
        Confirmed: () => Effect.as(countRows({ counts: current.counts, plan: writtenPlan }), draft),
        Closed: () => Effect.fail(closed(draft)),
        Moved: (now) => Effect.fail(moved({ change: draft.change, revision: now.revision })),
        // Overtaken on every try: a press the model holds is finished for the person from there (`commit`).
        ItemsChanged: () => Effect.fail(keptChanging())
      })
    },
    (effect, { id }) => effect.pipe(Span.before({ "import.id": id }), Span.outcome())
  )

  const gone = () =>
    UploadNotFound.make({
      detail: failure.MissingUpload.make({})
    })

  // The caller's own unfinished upload, or the error that says it is gone.
  const findUpload: {
    (id: string): (actor: Member) => Effect.Effect<Upload, UploadNotFound>
    (actor: Member, id: string): Effect.Effect<Upload, UploadNotFound>
  } = dual(
    2,
    Effect.fn("imports.findUpload")(function* (
      actor: Member,
      id: string
    ): Effect.fn.Return<Upload, UploadNotFound | StorageUnavailable> {
      const upload = yield* imports.findUpload(id, actor)
      if (O.isNone(upload)) return yield* gone()
      return upload.value
    })
  )

  const closed = (draft: Draft) =>
    AlreadyImported.make({ detail: failure.AlreadyImported.make({ fileName: draft.fileName }) })

  const moved = (place: ImportPlace.Encoded) =>
    DraftMoved.make({
      detail: failure.MovedConfirm.make({}),
      change: place.change,
      revision: place.revision
    })

  // Where an import is once the model refused a press as behind it (`ReviewMovedOn`): the change the model names. It is
  // never one the press had already named, whatever the stored rows have caught up with, so the screen waits for a
  // newer picture than the one it was refused on.
  const placeMovedOn = (input: {
    readonly draft: Draft
    readonly seen: number
    readonly last: number
  }): ImportPlace.Encoded => ({
    change: Math.max(input.last, input.draft.change, input.seen + 1),
    revision: input.draft.revision
  })

  // The model has no record of the import, so nobody can judge the press: the confirm is refused before anything is
  // written. An import staged before the model says what its page says, to load the file again. One staged with the
  // model is answered this way only to somebody the model no longer counts as a member, for whom it is not there.
  const unrecorded = Effect.fnUntraced(function* ({
    actor,
    draft,
    commandId
  }: {
    readonly actor: Member
    readonly draft: Draft
    readonly commandId: ConfirmId
  }): Effect.fn.Return<never, DraftMoved | ImportNotFound> {
    yield* Effect.logWarning("The catalog's model has no record of the import, so its confirm was refused").pipe(
      Effect.annotateLogs({ "import.id": draft.id, "domain.correlation_id": commandId })
    )
    return yield* draft.modelStaged
      ? ImportNotFound.make({ detail: failure.MissingImport.make({}), organizationId: actor.organizationId })
      : DraftMoved.make({
          detail: failure.StartedBeforeUpdate.make({ fileName: draft.fileName }),
          change: draft.change,
          revision: draft.revision
        })
  })

  // The words say that the import kept changing, never who changed it: the same person's other tab moves the import as
  // anyone else does, so the words are true of both.
  const keptChanging = () => DraftBusy.make({ detail: failure.BusyDraft.make({}) })

  // Confirm and Reopen both wait for the draft rows and for items an earlier import is still writing.
  const pendingWrites = {
    ConfirmStillSaving: (): Effect.Effect<never, DraftBusy> => Effect.fail(keptChanging()),
    // An item this confirm would create or replace is still being written by an earlier import: said as a reopen
    // pressed then is, and the person presses again once it is written.
    // decision: 2026-12-15-a-confirm-waits-for-the-items-still-being-written
    // decision: 2026-12-26-a-confirm-waits-for-new-items-still-being-written-too
    ItemsStillBeingWritten: (): Effect.Effect<never, DraftBusy> =>
      Effect.fail(DraftBusy.make({ detail: failure.Retry.make({}) }))
  }

  const kept = (draft: Draft) =>
    ImportKept.make({
      detail: DraftStatus.is.Open(draft.status)
        ? failure.KeptOpen.make({ fileName: draft.fileName })
        : failure.KeptConfirmed.make({ fileName: draft.fileName })
    })

  const beginUpload = Effect.fn("imports.beginUpload")(function* ({
    payload
  }: {
    readonly payload: UploadStart
  }): Effect.fn.Return<
    Result.Result<{ readonly id: ImportId }, FileProblem>,
    Forbidden | StorageUnavailable,
    CurrentActor
  > {
    const actor = yield* requireRole("editor")
    const { key, head, rowCount, chunkCount } = payload
    // A problem with the file is the answer, as data (200): the screen says what is wrong and what to do.
    const problem = stagingProblem({ fileName: head.fileName, rowCount, columnCount: head.columns.length })
    if (O.isSome(problem)) return Result.fail(problem.value)
    // Pieces that cannot carry the rows never reach here: `UploadStart` refuses that start when it is decoded.
    if (O.isNone(uploads)) {
      const begun = yield* imports.beginUpload(StagedHead.make(head), actor, key, { rowCount, chunkCount })
      return Result.map(begun, (id) => ({ id }))
    }
    // The fact first, the row after. A begin sent again with its key names the upload its row already has, so the
    // model answers it as the first time; a new one takes a fresh id, which the row is then stored under.
    const started = yield* imports.startedUpload({ key, actor })
    const id = yield* O.match(started, {
      onNone: () => Effect.map(random.uuidV4(), (made) => ImportId.make(made)),
      onSome: Effect.succeed
    })
    yield* uploads.value.begun({ uploadId: id, key, rows: rowCount, pieces: chunkCount, actor })
    const begun = yield* imports.beginUpload(StagedHead.make(head), actor, key, { rowCount, chunkCount, id })
    return Result.map(begun, (stored) => ({ id: stored }))
  })

  const putChunk = Effect.fn("imports.putChunk")(function* ({
    params,
    payload
  }: {
    readonly params: { readonly id: ImportId }
    readonly payload: UploadChunk
  }): Effect.fn.Return<
    Result.Result<{ readonly seq: number; readonly rows: number }, FileProblem>,
    Forbidden | UploadNotFound | StorageUnavailable,
    CurrentActor
  > {
    const actor = yield* requireRole("editor")
    const upload = yield* findUpload(actor, params.id)
    if (payload.seq >= upload.chunkCount) {
      return Result.fail(fileProblem.Incomplete({ fileName: upload.fileName, how: "Unsent" }))
    }
    const stored = yield* imports.putChunk(upload, actor, payload.seq, payload.rows)
    return Result.map(stored, () => ({ seq: payload.seq, rows: payload.rows.length }))
  })

  /**
   * Stages a checked upload's table, through the hosted staging operation when there is one, and answers the draft it
   * made.
   */
  const stageTable = Effect.fnUntraced(function* (staging: {
    readonly upload: Upload
    readonly table: StagedTable
    readonly actor: Member
  }): Effect.fn.Return<Result.Result<ImportView, FileProblem>, Forbidden | UploadNotFound | StorageUnavailable> {
    const { upload, table, actor } = staging
    if (O.isSome(stageUpload)) {
      yield* stageUpload.value.stage({ upload, table, actor })
    } else {
      // The standalone endpoint tests also exercise today's import store twin without a model host.
      yield* imports.finishUpload(upload, actor, needsAtStart({ table, itemsOf }))
    }
    const draft = yield* imports.find(upload.id, actor.organizationId)
    if (O.isNone(draft)) return yield* gone()
    return yield* Effect.map(viewOf(actor, draft.value), Result.succeed)
  })

  const finishUpload = Effect.fn("imports.finishUpload")(function* ({
    params
  }: {
    readonly params: { readonly id: ImportId }
  }): Effect.fn.Return<
    Result.Result<ImportView, FileProblem>,
    Forbidden | UploadNotFound | StorageUnavailable,
    CurrentActor
  > {
    const actor = yield* requireRole("editor")
    // Finished already (a retry whose first answer was lost): the import has the upload's id.
    const finished = yield* imports.find(params.id, actor.organizationId)
    if (O.isSome(finished)) return yield* Effect.map(viewOf(actor, finished.value), Result.succeed)
    const pending = yield* imports.findUpload(params.id, actor)
    if (O.isNone(pending)) {
      const draft = yield* imports.find(params.id, actor.organizationId)
      if (O.isSome(draft)) return yield* Effect.map(viewOf(actor, draft.value), Result.succeed)
      return yield* gone()
    }
    const upload = pending.value
    const head = yield* StagedHeadJson.decodeEffect(upload.headJson).pipe(
      ownValue("Imports.putChunk: the upload's staged head did not decode")
    )
    const chunks = yield* imports.uploadChunks(upload, actor)
    const rows = A.flatMap(chunks, (chunk) => chunk.rows)
    const problem = O.orElse(
      chunkProblem({
        fileName: upload.fileName,
        rowCount: upload.rowCount,
        chunkCount: upload.chunkCount,
        chunks
      }),
      () => stagingProblem({ fileName: head.fileName, rowCount: rows.length, columnCount: head.columns.length })
    )
    if (O.isSome(problem)) {
      // A concurrent finish can move the chunks between our two reads.
      const draft = yield* imports.find(upload.id, actor.organizationId)
      if (O.isSome(draft)) return yield* Effect.map(viewOf(actor, draft.value), Result.succeed)
      return Result.fail(problem.value)
    }
    // The head was decoded with its bounds, and the rows past theirs were refused above in words, so the table is built
    // with its checks on.
    return yield* stageTable({ upload, table: StagedTable.make(Struct.assign(head, { rows })), actor })
  })

  const discardUpload = Effect.fn("imports.discardUpload")(function* ({
    params
  }: {
    readonly params: { readonly id: ImportId }
  }): Effect.fn.Return<UploadDiscard, Forbidden | StorageUnavailable, CurrentActor> {
    const actor = yield* requireRole("editor")
    // The fact first, the two deletes after.
    if (O.isSome(uploads)) yield* uploads.value.discarded({ uploadId: params.id, actor })
    const deleted = yield* imports.discardUpload(params.id, actor)
    return uploadDiscard(deleted)
  })

  type GetImport = {
    readonly params: { readonly id: ImportId }
    readonly query: { readonly row: ReadonlyArray<RowId> }
  }

  const readView = Effect.fn("imports.get")(function* ({
    params
  }: GetImport): Effect.fn.Return<ImportView, ImportNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* CurrentActor
    // A confirm or a take-back cut off between the model and D1 is finished first, so the Result step reads it finished.
    // One the model is still writing is answered as imported, never as open for review again.
    const finished = Effect.fnUntraced(function* (
      stored: Draft
    ): Effect.fn.Return<Draft, ImportNotFound | StorageUnavailable> {
      const written = yield* confirmFinished(actor, stored)
      return yield* finishedIfCutOff(actor, written)
    })
    const found = yield* find(actor, params.id)
    const draft = yield* finished(found)
    const view = yield* viewOf(actor, draft)
    // The draft, its choices and its decisions are separate reads: a decision, a match or a reopen can land between
    // them. Read once more then, so the view does not mix the import before it with the import after it.
    const after = yield* find(actor, draft.id)
    if (ImportPlace.same(after, draft)) return view
    const again = yield* finished(after)
    return yield* viewOf(actor, again)
  })

  const readSparseView = Effect.fn("imports.get")(function* ({
    params,
    query
  }: GetImport): Effect.fn.Return<ImportView, DraftBusy | ImportNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* CurrentActor
    // A take-back cut off between the model and D1 is finished first, once, before the reads below.
    const found = yield* find(actor, params.id)
    yield* finishedIfCutOff(actor, found)
    // Choices and decisions are separate reads. Only return the details if the draft stayed at this place.
    const attempt = Effect.fnUntraced(function* (): Effect.fn.Return<
      ImportView,
      DraftContention | ImportNotFound | StorageUnavailable
    > {
      const stored = yield* find(actor, params.id)
      const draft = yield* confirmFinished(actor, stored)
      const view = yield* reviewView({ actor, draft, requested: query.row })
      const after = yield* find(actor, draft.id)
      if (!ImportPlace.same(after, draft)) return yield* DraftContention.make({})
      return view
    })
    return yield* attempt().pipe(
      Effect.retry(contentionRetry),
      Effect.catchTag("DraftContention", () => Effect.fail(keptChanging()))
    )
  })

  function get(
    input: GetImport & { readonly query: { readonly row: readonly [] } }
  ): Effect.Effect<ImportView, ImportNotFound | StorageUnavailable, CurrentActor>
  function get(
    input: GetImport
  ): Effect.Effect<ImportView, DraftBusy | ImportNotFound | StorageUnavailable, CurrentActor>
  function get(
    input: GetImport
  ): Effect.Effect<ImportView, DraftBusy | ImportNotFound | StorageUnavailable, CurrentActor> {
    return A.isReadonlyArrayEmpty(input.query.row) ? readView(input) : readSparseView(input)
  }

  const table = Effect.fn("imports.table")(function* ({
    params
  }: {
    readonly params: { readonly id: ImportId }
  }): Effect.fn.Return<StagedTable, ImportNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* CurrentActor
    const draft = yield* find(actor, params.id)
    return yield* imports.table(draft, actor.organizationId)
  })

  const recordCsv = Effect.fn("imports.recordCsv")(function* (input: {
    readonly actor: Member
    readonly press: string
    readonly fact: DownloadFact
  }): Effect.fn.Return<boolean, StorageUnavailable, ReaderLocale> {
    const { actor, press, fact } = input
    const reader = yield* ReaderLocale
    const audit = Activity.make({
      id: ActivityId.make(press),
      organizationId: actor.organizationId,
      actorId: actor.id,
      actorName: actor.name,
      ...sayActivity(wordsFor(reader.formatters))(fact),
      agent: O.none(),
      createdAt: yield* DateTime.now
    })
    return yield* imports.recordDownload({ audit, fact })
  })

  // Every row of the import's result, as the Result step lists them. While the confirm's items are still being written
  // there is no whole list, so the download is refused and never made from part of one. An import the model holds no
  // confirm of is read as the screen reads it, from today's tables, which one batch writes whole. So is one whose
  // confirm in force is not the confirm the model holds: the model is behind it, or was never given it, and the rows it
  // holds are an earlier confirm's.
  const outcomesToDownload = Effect.fn("imports.outcomesToDownload")(function* (input: {
    readonly actor: Member
    readonly draft: Draft
  }): Effect.fn.Return<ReadonlyArray<RowOutcome>, DraftBusy | StorageUnavailable> {
    const { organizationId } = input.actor
    const todays = imports.outcomes(input.draft.id, organizationId)
    if (O.isNone(results)) return yield* todays
    const latest = yield* results.value.latest({ importId: input.draft.id, organizationId })
    const history = yield* imports.history(input.draft.id, organizationId)
    const isInForce = (held: { readonly confirm: string }) => O.contains(lastConfirm(history), held.confirm)
    const { fileName } = input.draft
    const stillWriting = DraftBusy.make({ detail: failure.StillWritingDownload.make({ fileName }) })
    return yield* StoredResult.match(latest, {
      NotConfirmed: () => todays,
      Writing: (held) => (isInForce(held) ? Effect.fail(stillWriting) : todays),
      Written: (held) => (isInForce(held) ? Effect.succeed(held.outcomes) : todays)
    })
  })

  const download = Effect.fn("imports.download")(function* ({
    params,
    payload
  }: {
    readonly params: { readonly id: ImportId }
    readonly payload: DownloadRequest
  }): Effect.fn.Return<
    string,
    ImportNotFound | DraftMoved | DraftBusy | StorageUnavailable,
    CurrentActor | ReaderLocale
  > {
    yield* Span.note({ "import.id": params.id, "import.revision": payload.revision })
    const changed = ({ change, revision }: Draft) =>
      DraftMoved.make({ detail: failure.MovedDownload.make({}), change, revision })
    const actor = yield* CurrentActor
    const draft = yield* find(actor, params.id)
    if (!ImportPlace.same(draft, payload) || DraftStatus.is.Open(draft.status)) return yield* changed(draft)
    const reader = yield* ReaderLocale
    const words = wordsFor(reader.formatters)
    const outcomes = yield* outcomesToDownload({ actor, draft })
    const rows = A.map(A.filter(outcomes, RowOutcome.guards.NotImported), (row) => ({
      rowNumber: row.rowNumber,
      label: O.map(row.part, String),
      reason: sayOutcomeReason(words)(row.reason)
    }))
    const csv = notImportedCsv({ table: yield* imports.table(draft, actor.organizationId), rows, words })
    const digest = yield* Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(csv)))
    const hex = yield* S.encodeEffect(S.Uint8ArrayFromHex)(new Uint8Array(digest)).pipe(
      ownValue("Imports.download: the CSV hash could not be encoded as hex")
    )
    const fact = ActivityFact.cases.Downloaded.make(
      Struct.assign(stampFor(reader.reader.tag), {
        importId: draft.id,
        change: O.some(draft.change),
        revision: O.some(draft.revision),
        fileName: draft.fileName,
        rows: rows.length,
        csvHash: SourceHash.make(hex)
      })
    )
    if (yield* recordCsv({ actor, press: payload.commandId, fact })) return csv
    const now = yield* find(actor, params.id)
    return yield* changed(now)
  }, Span.outcome())

  const recordReviewDownload = Effect.fn("imports.recordReviewDownload")(function* ({
    params,
    payload
  }: {
    readonly params: { readonly id: ImportId }
    readonly payload: ReviewDownloadRequest
  }): Effect.fn.Return<void, ImportNotFound | DraftMoved | StorageUnavailable, CurrentActor | ReaderLocale> {
    yield* Span.note({ "import.id": params.id, "import.revision": payload.revision })
    const changed = ({ change, revision }: Draft) =>
      DraftMoved.make({ detail: failure.MovedReviewDownload.make({}), change, revision })
    const actor = yield* CurrentActor
    const draft = yield* find(actor, params.id)
    if (!ImportPlace.same(draft, payload) || !DraftStatus.is.Open(draft.status)) return yield* changed(draft)
    const fact = ActivityFact.cases.ReviewDownload.make({
      importId: draft.id,
      change: O.some(draft.change),
      revision: O.some(draft.revision),
      fileName: draft.fileName,
      locale: payload.locale,
      catalogHash: payload.catalogHash,
      rows: payload.rows,
      csvHash: payload.csvHash
    })
    if (yield* recordCsv({ actor, press: payload.commandId, fact })) return
    const now = yield* find(actor, params.id)
    return yield* changed(now)
  }, Span.outcome())

  // Whether the model holds a confirm of a draft in the list. Where that cannot be read, the draft is listed as it is
  // stored, so one import never hides the others: opening it asks again, and fails there while nobody can tell.
  const heldInList = (input: { readonly actor: Member; readonly draft: Draft }): Effect.Effect<ConfirmHeld> =>
    heldOf(input).pipe(
      Effect.catchTag("StorageUnavailable", () =>
        Effect.logWarning(
          "Whether an open import's confirm stands could not be read: it is listed as it is stored"
        ).pipe(Effect.annotateLogs("import.id", input.draft.id), Effect.as(ConfirmHeld.cases.NotHeld.make({})))
      )
    )

  // Any member may read the list. Each view runs the full review of its file, which is why only the newest
  // `openImportsShown` are sent and the rest are counted.
  const open = Effect.fn("imports.open")(function* (): Effect.fn.Return<OpenImports, StorageUnavailable, CurrentActor> {
    const actor = yield* CurrentActor
    const { drafts, total } = yield* imports.listOpen(
      ImportListQuery.make({
        organizationId: actor.organizationId,
        limit: openImportsShown
      })
    )
    // One whose confirm the model took is not the person's to review again, so it is finished, or left out until it is.
    // decision: 2026-12-25-a-press-the-app-accepted-is-finished-for-the-person
    const asTheyStand = yield* Effect.forEach(
      drafts,
      (draft) =>
        heldInList({ actor, draft }).pipe(
          Effect.flatMap((held) => finishedAs({ actor, draft, held })),
          Effect.asSome,
          Effect.catchTag("ImportNotFound", () => Effect.succeedNone)
        ),
      { concurrency: 1 }
    )
    const toReview = A.filter(A.getSomes(asTheyStand), (draft) => DraftStatus.is.Open(draft.status))
    const views = yield* Effect.forEach(toReview, (draft) => viewOf(actor, draft), { concurrency: 1 })
    return OpenImports.make({ views, older: Math.max(0, total - drafts.length) })
  })

  const confirmed = Effect.fn("imports.confirmed")(function* (): Effect.fn.Return<
    ReadonlyArray<PastImport>,
    StorageUnavailable,
    CurrentActor
  > {
    const actor = yield* CurrentActor
    const list = yield* imports.listPast(
      PastImportListQuery.make({ organizationId: actor.organizationId, limit: O.none() })
    )
    return list.imports
  })

  // The model's `NotPermitted`: the role check passed here, and the model read the person's role since it changed.
  const notPermitted = (actor: Member) =>
    Forbidden.make({
      detail: AccessReason.cases.NeedsEditor.make({ organization: actor.organizationName }),
      required: "editor"
    })

  // A confirm sent again after its answer was lost: its import is closed, and the confirm it names is stored.
  const confirmedBy: {
    (commandId: ConfirmId): (actor: Member, draft: Draft) => Effect.Effect<boolean, StorageUnavailable>
    (actor: Member, draft: Draft, commandId: ConfirmId): Effect.Effect<boolean, StorageUnavailable>
  } = dual(
    3,
    Effect.fnUntraced(function* (
      actor: Member,
      draft: Draft,
      commandId: ConfirmId
    ): Effect.fn.Return<boolean, StorageUnavailable> {
      if (DraftStatus.is.Open(draft.status)) return false
      const history = yield* imports.history(draft.id, actor.organizationId)
      return A.some(history, (event) => ImportEvent.guards.Confirmed(event) && event.batchId === commandId)
    })
  )

  // The import as a press the model took leaves it, asked after the press's own request failed: closed by that press
  // where only the answer was lost, else finished now from the plan the model took, or answered as being written. Another
  // reader may finish it between the two reads, which leaves nothing to finish here, so one still open is read once more.
  // None where the model holds no confirm of it: nothing of the press was written. Where that cannot be told, the request
  // fails as a read that did not go through, and never says that nothing was saved.
  const standingAfterFailure = Effect.fnUntraced(
    function* ({
      actor,
      id,
      commandId
    }: {
      readonly actor: Member
      readonly id: ImportId
      readonly commandId: ConfirmId
    }): Effect.fn.Return<O.Option<Draft>, ImportNotFound | StorageUnavailable> {
      const found = yield* find(actor, id)
      if (yield* confirmedBy(actor, found, commandId)) return O.some(found)
      // Closed by another press.
      if (!DraftStatus.is.Open(found.status)) return O.none()
      const finished = yield* confirmFinished(actor, found)
      if (!DraftStatus.is.Open(finished.status)) return O.some(finished)
      const again = yield* find(actor, id)
      const ours = yield* confirmedBy(actor, again, commandId)
      return ours ? O.some(again) : O.none()
    },
    Effect.catchDefect(() =>
      Effect.logWarning("Whether a failed confirm was taken by the catalog's model could not be read").pipe(
        Effect.andThen(Effect.fail(StorageUnavailable.make({ during: "Read" })))
      )
    )
  )

  // What a press that failed on our side answers. The person decided when they pressed, so a press the model took is
  // finished for them (`standing`) and answered as the import it made, with no failure line. None where the model took
  // none: only there is the failure the person's to read, and its line, "nothing was written", true.
  // decision: 2026-12-25-a-press-the-app-accepted-is-finished-for-the-person
  const finishedForThem = Effect.fnUntraced(function* ({
    actor,
    id,
    commandId,
    kind,
    cause,
    standing,
    write
  }: {
    readonly actor: Member
    readonly id: ImportId
    readonly commandId: string
    readonly kind: FailedKind
    readonly cause: Cause.Cause<unknown>
    readonly standing: Effect.Effect<O.Option<Draft>, ImportNotFound | StorageUnavailable>
    readonly write: (line: Activity) => Effect.Effect<FailedWrite>
  }): Effect.fn.Return<O.Option<ImportView>, ImportNotFound | StorageUnavailable> {
    const finished = yield* standing
    if (O.isNone(finished)) {
      yield* sayFailed({ actor, kind, write })
      return O.none()
    }
    yield* Effect.logWarning("A press that was taken failed in its own request: it is finished for the person").pipe(
      Effect.annotateLogs({
        "import.id": id,
        "domain.correlation_id": commandId,
        "app.step": `imports.${kind}`,
        "error.type": cause.pipe(Cause.findErrorOption, O.match({ onNone: () => "Defect", onSome: Span.errorType }))
      })
    )
    const view = yield* viewOf(actor, finished.value)
    return O.some(view)
  })

  const commit = Effect.fn("imports.commit")(function* ({
    params,
    payload
  }: {
    readonly params: { readonly id: ImportId }
    readonly payload: ConfirmRequest
  }): Effect.fn.Return<
    ImportView,
    AlreadyImported | DraftBusy | DraftMoved | Forbidden | ImportNotFound | StorageUnavailable,
    CurrentActor | ReaderLocale
  > {
    const actor = yield* requireRole("editor")
    const stamp = stampFor((yield* ReaderLocale).reader.tag)
    const tried = yield* Ref.make<ReadonlyArray<ConfirmId>>([])
    // The line carries the press's id as its own, so a later press can know this one failed and nothing of it was
    // written. It names the press also where this request never came to write it: another reader may have finished it.
    const failedConfirm = (line: Activity): Effect.Effect<FailedWrite> =>
      Effect.succeed(
        FailedWrite.cases.Confirm.make({
          draft: params.id,
          confirms: [payload.commandId],
          line: Activity.make(Struct.assign(line, { id: ActivityId.make(payload.commandId) }))
        })
      )
    const press = { importId: params.id, actor, commandId: payload.commandId, seen: payload.seen, shown: payload.shown }
    if (O.isNone(commands)) {
      return yield* confirmChecked({
        actor,
        id: params.id,
        payload,
        stamp,
        tried,
        // No model: the confirm's line is written with it, as before.
        beforeWrite: ({ reviewed }) =>
          Effect.succeed(ConfirmTaken.make({ line: LineKept.Enum.WithTheWrite, replacements: reviewed }))
      }).pipe(
        Effect.flatMap((draft) => find(actor, draft.id)),
        Effect.flatMap((after) => viewOf(actor, after)),
        saidWhenDies({ actor, kind: "Confirm", write: failedConfirm })
      )
    }
    const model = commands.value
    return yield* Effect.gen(function* () {
      const sent = (draft: Draft) => (input: { readonly itemsChanged: ReturnType<typeof itemsChangedFailure> }) =>
        model.confirm(press).pipe(
          // The model answers where the confirm's line is kept (its `ImportBatches` keeps it where it recorded this
          // press, and today's write then puts none in the trail), so the confirm is said once. A refusal of the
          // confirm by the catalog's model, in today's words: a screen behind the import's last change, or shown
          // something else than the confirm would now do, reads the import again (`DraftMoved`); rows not caught up in
          // time are said as a busy import. Nothing was written. Every refusal is named, so a new one is a type error
          // here.
          Effect.catchTags({
            ImportNotFound: () => unrecorded({ actor, draft, commandId: payload.commandId }),
            NotPermitted: () => Effect.fail(notPermitted(actor)),
            // Another press's confirm stands in the model, and its write is not known to have failed (two tabs pressed
            // at once): this press is answered as already imported, and D1 writes only the press the model took. A
            // standing confirm of this press's own, or one whose write failed, is not refused
            // (`ImportCommands.confirm`).
            NotOpen: () => Effect.fail(closed(draft)),
            ...pendingWrites,
            StillBeingTakenBack: () => Effect.fail(DraftBusy.make({ detail: failure.Retry.make({}) })),
            ConfirmPlanExpired: () => Effect.fail(moved(draft)),
            // The screen had read the import's last change (`ReviewMovedOn` otherwise), so what changed is a stored
            // item it compares with: the refusal names what the server knows of it.
            NotWhatWasShown: () =>
              input.itemsChanged.pipe(
                O.match({
                  onNone: () => moved(draft),
                  onSome: (detail) => DraftMoved.make({ detail, change: draft.change, revision: draft.revision })
                }),
                Effect.fail
              ),
            PlanBehind: ({ last }) =>
              Effect.fail(moved({ change: Math.max(last, draft.change), revision: draft.revision })),
            ReviewMovedOn: ({ last }) => Effect.fail(moved(placeMovedOn({ draft, seen: payload.seen, last })))
          })
        )
      const before = yield* find(actor, params.id)
      // Sent again after a lost answer: answered as the first time, from the first receipt, and nothing written twice.
      if (yield* confirmedBy(actor, before, payload.commandId)) {
        yield* model
          .confirm(press)
          .pipe(Effect.ignore({ log: "Debug", message: "A resent confirm's answer from the model was not needed" }))
        return yield* viewOf(actor, before)
      }
      const draft = yield* confirmChecked({
        actor,
        id: params.id,
        payload,
        stamp,
        tried,
        beforeWrite: sent(before)
      }).pipe(
        // A read of the import, or the schedule, may write this very press first. The import is then confirmed by it,
        // which is what was asked.
        Effect.catchTag(
          "AlreadyImported",
          Effect.fnUntraced(function* (
            refused: AlreadyImported
          ): Effect.fn.Return<Draft, AlreadyImported | ImportNotFound | StorageUnavailable> {
            const standing = yield* find(actor, before.id)
            const ours = yield* confirmedBy(actor, standing, payload.commandId)
            return ours ? standing : yield* refused
          })
        )
      )
      const after = yield* find(actor, draft.id)
      return yield* viewOf(actor, after)
    }).pipe(
      // A refusal is the person's to read. Everything else is asked about first: a failure on our side, whose answer may
      // be all that was lost, and today's tables refusing the write of a press the model had taken (`tried` holds it),
      // the draft or a stored item having moved between the two.
      Effect.catchCause((cause) =>
        tried.pipe(
          Ref.get,
          Effect.flatMap((sentAlready) =>
            failedOnOurSide(cause) || (A.isReadonlyArrayNonEmpty(sentAlready) && refusedByTheStore(cause))
              ? finishedForThem({
                  actor,
                  id: params.id,
                  commandId: payload.commandId,
                  kind: "Confirm",
                  cause,
                  standing: standingAfterFailure({ actor, id: params.id, commandId: payload.commandId }),
                  write: failedConfirm
                }).pipe(Effect.flatMap(O.match({ onNone: () => Effect.failCause(cause), onSome: Effect.succeed })))
              : Effect.failCause(cause)
          )
        )
      )
    )
  })

  // A take-back's items gone from D1, the seed's copies of them leave the model too, so the Items page shows what is
  // stored. Only an import the model has no record of has such copies.
  // decision: 2026-12-15-a-take-back-removes-the-seeded-items-too
  const seedsRemoved = Effect.fnUntraced(function* ({
    actor,
    write,
    unrecorded
  }: TakeBackTried): Effect.fn.Return<void> {
    if (unrecorded && O.isSome(commands)) {
      yield* commands.value.takeBackSeeded({
        importId: write.draft,
        organizationId: actor.organizationId,
        takeBack: write.takeBack
      })
    }
  })

  // A press of Take back sent to the model, and once more when the first send failed on our side. Its answer may be all
  // that was lost, and the model answers a press it accepted with the first receipt when the same input is sent again
  // under the same id, however far behind its views are. A press that never arrived is taken now. Either way nothing is
  // taken back twice.
  const takeBackSent = ({
    model,
    press
  }: {
    readonly model: ImportCommandsShape
    readonly press: Parameters<ImportCommandsShape["takeBack"]>[0]
  }): ReturnType<ImportCommandsShape["takeBack"]> =>
    model
      .takeBack(press)
      .pipe(
        Effect.catchCauseIf(failedOnOurSide, () =>
          Effect.logWarning("The catalog's model did not answer a take-back: it is sent again under the same id").pipe(
            Effect.annotateLogs({ "import.id": press.importId, "domain.correlation_id": press.commandId }),
            Effect.andThen(model.takeBack(press))
          )
        )
      )

  // D1's write of a take-back, then the seed's copies of what it removed. It acts only on the confirms still in force.
  const takeBackWritten = Effect.fnUntraced(function* (
    attempt: TakeBackTried
  ): Effect.fn.Return<void, StorageUnavailable> {
    yield* imports.takeBack(attempt.write)
    yield* seedsRemoved(attempt)
  })

  // The import as the model's view of it leaves a press that was not written: finished late where the view holds a
  // take-back walked. Another reader may finish it while the model is asked, so the import is read once more. None
  // where the model took nothing: it has no record of the import, or it holds no take-back and the press was never sent
  // or was answered. A press sent whose answers were `lost` fails as a read there, since the view may be behind what
  // the model took. So does one the model still walks, or that could not be written.
  const heldAfterFailure = Effect.fnUntraced(function* ({
    actor,
    draft,
    lost
  }: {
    readonly actor: Member
    readonly draft: Draft
    readonly lost: boolean
  }): Effect.fn.Return<O.Option<Draft>, ImportNotFound | StorageUnavailable> {
    const held = O.isNone(commands)
      ? TakeBackHeld.Enum.NoRecord
      : yield* commands.value.heldTakenBack({ importId: draft.id })
    const after = TakeBackHeld.is.Walked(held) ? yield* finishedIfCutOff(actor, draft) : yield* find(actor, draft.id)
    if (DraftStatus.is.TakenBack(after.status)) return O.some(after)
    if (TakeBackHeld.is.NoRecord(held) || (TakeBackHeld.is.NotHeld(held) && !lost)) return O.none()
    return yield* StorageUnavailable.make({ during: "Read" })
  })

  // The import as a take-back that failed in its own request leaves it. `sent` says the press went to the model, and
  // `tried` is the write the request came to. With none of the confirms it names left in force, that write landed and
  // only its answer was lost, whatever another tab confirmed since: D1 is not written again, and what follows the write
  // is done. One the model recorded that did not land is written once more as it was, under the same press, so Activity
  // says it once and as any take-back. Else the model is asked. None where nothing of the press was taken. Where that
  // cannot be told, or the write fails again, the request fails as a read that did not go through, and never says that
  // nothing was changed: a later read of the import finishes a take-back the model took, and one it did not take leaves
  // the import as it stood, to be pressed again.
  // decision: 2026-12-10-a-cut-off-take-back-is-finished-and-said
  const takenBackAfterFailure = Effect.fnUntraced(
    function* ({
      actor,
      id,
      sent,
      tried
    }: {
      readonly actor: Member
      readonly id: ImportId
      readonly sent: boolean
      readonly tried: O.Option<Omit<TakeBackTried, "actor">>
    }): Effect.fn.Return<O.Option<Draft>, ImportNotFound | StorageUnavailable> {
      const standing = yield* imports.takeBackState(id, actor.organizationId)
      if (O.isSome(tried)) {
        const attempt = { actor, ...tried.value }
        const landed = A.isReadonlyArrayEmpty(A.intersection(standing.confirms, attempt.write.confirms))
        if (landed || LineKept.is.ByTheModel(attempt.write.line)) {
          yield* landed ? seedsRemoved(attempt) : takeBackWritten(attempt)
          const written = yield* find(actor, id)
          return O.some(written)
        }
      }
      const draft = yield* find(actor, id)
      return yield* heldAfterFailure({ actor, draft, lost: sent && O.isNone(tried) })
    },
    (standing, { id }) =>
      standing.pipe(
        Effect.catchCauseIf(failedOnOurSide, () =>
          Effect.logWarning(
            "A take-back that failed in its own request is not known to be finished: no failure line is written"
          ).pipe(
            Effect.annotateLogs("import.id", id),
            Effect.andThen(Effect.fail(StorageUnavailable.make({ during: "Read" })))
          )
        )
      )
  )

  // Takes back everything the import has in force. Where the server runs the catalog's model, the take-back is
  // recorded there first, with how many of the created and of the replaced items someone changed since, as D1 counts
  // them; refused there, nothing is written. A second press (the model answers `NotImported`) writes nothing; either
  // way the answer is the import as it now is, counted from what is stored.
  const takeBack = Effect.fn("imports.takeBack")(function* ({
    params,
    payload
  }: {
    readonly params: { readonly id: ImportId }
    readonly payload: TakeBackRequest
  }): Effect.fn.Return<
    ImportView,
    DraftBusy | DraftMoved | Forbidden | ImportNotFound | StorageUnavailable,
    CurrentActor
  > {
    const actor = yield* requireRole("editor")
    // The press's own id: a take-back that dies leaves its line only while no confirm is marked with it.
    const takeBack = payload.commandId
    const request = { id: params.id, organizationId: actor.organizationId }
    // D1's write once the request comes to it, which a failure then finishes from.
    const tried = yield* Ref.make(O.none<Omit<TakeBackTried, "actor">>())
    // Whether the press went to the model: before that, nothing of it can have been taken.
    const sent = yield* Ref.make(false)
    const failedTakeBack = (line: Activity): Effect.Effect<FailedWrite> =>
      Effect.succeed(FailedWrite.cases.TakeBack.make({ draft: params.id, takeBack, line }))
    const write = Effect.gen(function* () {
      const found = yield* find(actor, params.id)
      // A confirm cut off between the model and D1 is finished first, and one still being written is waited for: until
      // then D1 holds nothing of it, and a take-back would act on an earlier confirm or on none.
      const draft = yield* confirmFinished(actor, found)
      if (onlySaidImported({ found, finished: draft })) {
        return yield* DraftBusy.make({ detail: failure.StillWriting.make({ fileName: draft.fileName }) })
      }
      // Everything in force, as D1 holds it: a take-back is of every confirm still standing.
      const standing = yield* imports.takeBackState(draft.id, actor.organizationId)
      // Nothing stands to take back (a second press): nothing is written, and the import is answered as it is.
      if (A.isReadonlyArrayEmpty(standing.confirms)) return yield* viewOf(actor, draft)
      // Where the take-back's Activity line is kept: with D1's write wherever the model did not record the take-back,
      // and with the model for a recorded press. `unrecorded` is true where the
      // model has no record of the import (staged before it): its items in the model are the seed's copies.
      const { line, unrecorded }: { readonly line: LineKept; readonly unrecorded: boolean } = O.isNone(commands)
        ? { line: LineKept.Enum.WithTheWrite, unrecorded: false }
        : yield* Effect.flatMap(imports.takeBackCounts(draft.id, actor.organizationId), (counts) =>
            // BRIDGE (host-18): the model counts only the decisions it recorded, and today's screen saves its
            // decisions past it, so it can hold less in force than D1 does. Where it says nothing stands, or fewer
            // items than D1 keeps, while D1 has confirms in force, D1's take-back is written as today, with its line,
            // and the difference is logged.
            Ref.set(sent, true).pipe(
              Effect.andThen(
                takeBackSent({
                  model: commands.value,
                  press: { importId: draft.id, commandId: payload.commandId, seen: payload.seen, counts }
                })
              ),
              Effect.as({ line: takeBackLineKept, unrecorded: false }),
              Effect.catchTags({
                // Logged with both counts where it was sent; D1's take-back goes ahead.
                NotImported: () => Effect.succeed({ line: LineKept.Enum.WithTheWrite, unrecorded: false }),
                MoreKeptThanInForce: () => Effect.succeed({ line: LineKept.Enum.WithTheWrite, unrecorded: false }),
                // An import the model has no record of is taken back as before, and logged.
                ImportNotFound: () =>
                  writtenAsBefore({
                    warning: Effect.logWarning(
                      "The catalog's model has no record of the import, so its take-back is written as before"
                    ),
                    importId: draft.id,
                    commandId: payload.commandId
                  }).pipe(Effect.map((kept) => ({ line: kept, unrecorded: true }))),
                // A refusal in words the Result step shows. Nothing was written.
                NotPermitted: () => Effect.fail(notPermitted(actor)),
                ItemsStillBeingWritten: () =>
                  Effect.fail(
                    DraftBusy.make({
                      detail: failure.StillWriting.make({ fileName: draft.fileName })
                    })
                  ),
                ReviewMovedOn: ({ last }) => {
                  const { change, revision } = placeMovedOn({ draft, seen: payload.seen, last })
                  const detail = failure.MovedTakeBack.make({ fileName: draft.fileName })
                  return Effect.fail(DraftMoved.make({ detail, change, revision }))
                }
              })
            )
          )
      const audit = yield* auditLine(actor, "TookBackAnImport")
      const attempt = {
        write: TakeBackWrite.make({
          draft: draft.id,
          fileName: draft.fileName,
          takeBack,
          confirms: standing.confirms,
          audit,
          line
        }),
        unrecorded
      }
      yield* Ref.set(tried, O.some(attempt))
      yield* takeBackWritten({ actor, ...attempt })
      const after = yield* find(actor, draft.id)
      return yield* viewOf(actor, after)
    })
    const pressed = Effect.acquireUseRelease(
      Ref.update(takingBack, A.append(request)),
      () => write,
      () =>
        Ref.update(
          takingBack,
          A.filter((pending) => pending !== request)
        )
    )
    if (O.isNone(commands)) {
      return yield* pressed.pipe(saidWhenDies({ actor, kind: "TakeBack", write: failedTakeBack }))
    }
    // Asked once the request has left `takingBack`, so its own press no longer holds back finishing it.
    return yield* pressed.pipe(
      Effect.catchCauseIf(failedOnOurSide, (cause) =>
        Effect.all({ tried: Ref.get(tried), sent: Ref.get(sent) }, { concurrency: 1 }).pipe(
          Effect.flatMap((came) =>
            finishedForThem({
              actor,
              id: params.id,
              commandId: takeBack,
              kind: "TakeBack",
              cause,
              standing: takenBackAfterFailure({ actor, id: params.id, ...came }),
              write: failedTakeBack
            })
          ),
          Effect.flatMap(O.match({ onNone: () => Effect.failCause(cause), onSome: Effect.succeed }))
        )
      )
    )
  })
  // A reopen while the model's view still walks a take-back's items and D1 holds the confirms in force: the take-back
  // is not finished, so the reopen is refused in the words a reopen during a take-back gets. The model checks its own
  // walk, but its view can lag it: there the read would not finish the take-back, and the model would take the reopen.
  // decision: 2026-12-10-a-cut-off-take-back-is-finished-and-said
  const refusedWhileWalked: {
    (draft: Draft): (actor: Member) => Effect.Effect<void, DraftBusy | ImportNotFound | StorageUnavailable>
    (actor: Member, draft: Draft): Effect.Effect<void, DraftBusy | ImportNotFound | StorageUnavailable>
  } = dual(
    2,
    Effect.fn("imports.refusedWhileWalked")(function* (
      actor: Member,
      draft: Draft
    ): Effect.fn.Return<void, DraftBusy | ImportNotFound | StorageUnavailable> {
      if (O.isNone(commands) || !DraftStatus.is.Imported(draft.status)) return
      const standing = yield* imports.takeBackState(draft.id, actor.organizationId)
      if (A.isReadonlyArrayEmpty(standing.confirms)) return
      const held = yield* commands.value.heldTakenBack({ importId: draft.id }).pipe(unreadHoldsNone)
      if (TakeBackHeld.is.Walking(held)) return yield* DraftBusy.make({ detail: failure.StillTakingBack.make({}) })
    })
  )
  // The draft with a cut-off confirm finished; refused while the model still writes it, when only its status is said.
  const confirmSettled: {
    (draft: Draft): (actor: Member) => Effect.Effect<Draft, DraftBusy | ImportNotFound | StorageUnavailable>
    (actor: Member, draft: Draft): Effect.Effect<Draft, DraftBusy | ImportNotFound | StorageUnavailable>
  } = dual(
    2,
    Effect.fnUntraced(function* (
      actor: Member,
      draft: Draft
    ): Effect.fn.Return<Draft, DraftBusy | ImportNotFound | StorageUnavailable> {
      const written = yield* confirmFinished(actor, draft)
      return onlySaidImported({ found: draft, finished: written }) ? yield* pendingWrites.ConfirmStillSaving() : written
    })
  )
  const reopen = Effect.fn("imports.reopen")(function* ({
    params
  }: {
    readonly params: { readonly id: ImportId }
  }): Effect.fn.Return<ImportView, DraftBusy | Forbidden | ImportNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* requireRole("editor")
    const found = yield* find(actor, params.id)
    // Never acts on an import whose confirm or take-back was cut off between the model and D1: it is finished first,
    // and the reopen goes on from the import as it then stands in both. A confirm still being written is waited for.
    const written = yield* confirmSettled(actor, found)
    const draft = yield* finishedIfCutOff(actor, written)
    yield* refusedWhileWalked(actor, draft)
    if (!DraftStatus.is.Open(draft.status)) {
      if (O.isSome(commands)) {
        // DraftRows opens the draft with its Activity line. A successful command needs no second write.
        const commandId = yield* random.uuidV4()
        yield* commands.value.reopen({ importId: draft.id, commandId }).pipe(
          Effect.catchTags({
            ...pendingWrites,
            // The words name what is still running and the one thing to do.
            StillBeingTakenBack: () => Effect.fail(DraftBusy.make({ detail: failure.StillTakingBack.make({}) })),
            // Finish an old reopen cut off after its line but before the draft opened, without a second line.
            NotClosed: () => imports.reopen(draft, actor, { audit: false }),
            NotPermitted: () => Effect.fail(notPermitted(actor)),
            // An import the model has no record of is reopened as before, with its audit line, and logged.
            ImportNotFound: () =>
              Effect.logWarning(
                "The catalog's model has no record of the import, so its reopen is written as before"
              ).pipe(
                Effect.annotateLogs({ "import.id": draft.id, "domain.correlation_id": commandId }),
                Effect.andThen(imports.reopen(draft, actor, { audit: true }))
              ),
            // The model's view of the import is a change behind its own: a take-back it has just recorded. Nothing was
            // written, and a moment later the read finishes that take-back first.
            ReviewMovedOn: () => Effect.fail(DraftBusy.make({ detail: failure.Retry.make({}) }))
          })
        )
      } else {
        yield* imports.reopen(draft, actor, { audit: true })
      }
    }
    const after = yield* find(actor, draft.id)
    // The command can be recorded while its projection is still behind. A later confirm closes the draft at a
    // different revision, so it must not be mistaken for the closed row this request started with.
    if (O.isSome(commands) && after.revision === draft.revision && !DraftStatus.is.Open(after.status)) {
      return yield* pendingWrites.ConfirmStillSaving()
    }
    return yield* viewOf(actor, after)
  })
  const remove = Effect.fn("imports.remove")(function* ({
    params,
    payload
  }: {
    readonly params: { readonly id: ImportId }
    readonly payload: RemoveRequest
  }): Effect.fn.Return<void, DraftMoved | Forbidden | ImportKept | ImportNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* requireRole("editor")
    const found = yield* find(actor, params.id)
    // An import whose confirm the model took has items, or is having them written, and stays.
    const draft = yield* confirmFinished(actor, found)
    if (!DraftStatus.is.Open(draft.status)) return yield* kept(draft)
    if (O.isSome(commands)) {
      // Asked of D1 first: a confirm still standing, or an item it created still stored, keeps the import.
      const standing = yield* imports.takeBackState(draft.id, actor.organizationId)
      const created = yield* imports.createdRows(draft.id, actor.organizationId)
      if (A.isReadonlyArrayNonEmpty(standing.confirms) || A.isReadonlyArrayNonEmpty(created)) return yield* kept(draft)
      // BRIDGE (host-18): where the model still holds items in force, or holds the import closed, while D1 holds
      // neither (a take-back D1 wrote past it), today's removal is written and the difference is logged.
      const recorded = yield* commands.value
        .remove({ importId: draft.id, commandId: payload.commandId, seen: payload.seen })
        .pipe(
          Effect.as(true),
          Effect.catchTags({
            NotPermitted: () => Effect.fail(notPermitted(actor)),
            // An import the model has no record of is removed as before, and logged.
            ImportNotFound: () =>
              Effect.as(
                Effect.logWarning(
                  "The catalog's model has no record of the import, so its removal is written as before"
                ).pipe(Effect.annotateLogs({ "import.id": draft.id, "domain.correlation_id": payload.commandId })),
                false
              ),
            StillBeingTakenBack: () => Effect.fail(ImportKept.make({ detail: failure.KeptDuringTakeBack.make({}) })),
            // Logged with both where it was sent; D1's removal goes ahead.
            NotOpen: () => Effect.succeed(false),
            HasItemsInForce: () => Effect.succeed(false),
            ReviewMovedOn: ({ last }) => {
              const { change, revision } = placeMovedOn({ draft, seen: payload.seen, last })
              const detail = failure.MovedRemove.make({ fileName: draft.fileName })
              return Effect.fail(DraftMoved.make({ detail, change, revision }))
            }
          })
        )
      // `DraftRows` removes the draft's rows (every table today's batch deletes from, and the facts besides) and writes
      // the audit line. Today's batch is not run after it: it would find nothing once `DraftRows` caught up, and
      // before that it would delete the draft under the projection, which then cannot find whose import it was.
      if (recorded) return
    }
    // An open import that still has items (reopened, or taken back with one kept) is refused by the batch,
    // as is one a confirm closed after the read above.
    if (yield* imports.remove(draft, actor)) return
    // Nothing was removed. Either another request removed it first (a double click), which answers as a second
    // remove does, or it has created items and stays.
    yield* find(actor, draft.id)
    return yield* kept(draft)
  })
  return {
    beginUpload,
    putChunk,
    finishUpload,
    discardUpload,
    download,
    recordReviewDownload,
    get,
    table,
    open,
    confirmed,
    commit,
    takeBack,
    reopen,
    remove
  }
})
