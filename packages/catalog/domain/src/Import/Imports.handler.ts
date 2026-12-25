/**
 * The import and item endpoints. The one thing a reader must not break: the browser never sends a row to write.
 * `commit` reads the staged file back from storage and runs the same pure `review` the screen ran, so a row the screen
 * refused cannot be written by a crafted request.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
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
  AcceptsTakenBack,
  AlreadyImported,
  DecisionsInConfirm,
  DraftBusy,
  DraftMoved,
  ImportKept,
  ImportNotFound,
  RevisionAhead,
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
import type { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"
import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { ReviewOutcome } from "@inventory/catalog-contract/Import/values/ReviewOutcome.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowOutcome, sayOutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import type { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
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
import { ActivityId, TraceId } from "@inventory/kernel/Ids"
import { ownValue } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { confirmPlan, plannedItems } from "../Confirm/Confirm.rules.ts"
import { itemsChangedFailure } from "../Confirm/ConfirmChanged.rules.ts"
import { finishCutOffConfirm } from "../Confirm/CutOffConfirms.handler.ts"
import { ConfirmHeld } from "../Confirm/values/ConfirmHeld.value.ts"
import { ItemsOfRow } from "../Review/ItemsOfRow.reference.ts"
import { notImportedCsv } from "../Review/NotImported.rules.ts"
import type { Review } from "../Review/Review.rules.ts"
import { carryDecisions, needsAtStart, noHistory, review, ruleFixes } from "../Review/Review.rules.ts"
import { stagingProblem } from "../Staging/Staging.rules.ts"
import { chunkProblem } from "../Staging/Upload.rules.ts"
import { SuggestionStore } from "../Suggestion/SuggestionStore.port.ts"
import { UploadCommands } from "../Upload/UploadCommands.port.ts"
import { $I } from "../internal/identity.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import { importRows } from "./Import.metrics.ts"
import { ImportCommands } from "./ImportCommands.port.ts"
import { ImportStore, draftTries } from "./ImportStore.port.ts"
import type { ComparisonQuestion, HeldTries } from "./Rematch.rules.ts"
import { Compared } from "./Rematch.rules.ts"
import {
  comparisonQuestions,
  comparisonsChanged,
  heldToTries,
  sameDecision,
  withoutStaleDecisions
} from "./Rematch.rules.ts"
import { StageUpload } from "./StageUpload.port.ts"
import { ConfirmWrite } from "./values/ConfirmWrite.value.ts"
import { Confirmed } from "./values/Confirmed.value.ts"
import { Draft } from "./values/Draft.value.ts"
import { DraftStatus } from "./values/DraftStatus.value.ts"
import type { FailedKind } from "./values/FailedKind.value.ts"
import { failedAction } from "./values/FailedKind.value.ts"
import { FailedWrite } from "./values/FailedWrite.value.ts"
import { ImportListQuery } from "./values/ImportListQuery.value.ts"
import { ItemsAsRead, noItemsRead } from "./values/ItemsAsRead.value.ts"
import { LineKept, takeBackLineKept } from "./values/LineKept.value.ts"
import { outcomeWord } from "./values/OutcomeWord.value.ts"
import { PastImportListQuery } from "./values/PastImportListQuery.value.ts"
import { StoredDecisions } from "./values/StoredDecisions.value.ts"
import { TakeBackHeld } from "./values/TakeBackHeld.value.ts"
import { TakeBackWrite } from "./values/TakeBackWrite.value.ts"
import { TookBack } from "./values/TookBack.value.ts"
import type { Upload } from "./values/Upload.value.ts"

/** How a confirm's send to the catalog's model is refused, in today's words: before anything is written. */
type ConfirmSendRefused = AlreadyImported | DraftBusy | DraftMoved | Forbidden | ImportNotFound | StorageUnavailable

/**
 * What kept changing under a request that gave up busy: its import (a save or a match landed between its read and
 * its write), what its judgement read beside the import (stored items, created rows, suggestions), or both. The words
 * it is refused with say which, so the person knows whether to look at the import or at the items.
 */
type Overtaken = Data.TaggedEnum<{
  readonly Nothing: {}
  readonly Draft: {}
  readonly Items: {}
  readonly Both: {}
}>
const Overtaken = Data.taggedEnum<Overtaken>()

const failure = ReviewFailure.cases

/**
 * A request's `madeOn` for the rows it sets, and only those: a key that names none says nothing about any decision, so
 * it is not read (not judged, not counted against the draft's revision). Worked out once per request.
 */
const madeOnRead = (request: {
  readonly madeOn: R.ReadonlyRecord<string, number>
  readonly set: SavedDecisions
}): R.ReadonlyRecord<string, number> => R.intersection(request.madeOn, request.set, (revision) => revision)

/** What a match asks the file's review: the columns as matched, their moves, and the rows to compare. */
type Asked = {
  readonly choices: ReadonlyArray<MappingChoice>
  readonly moves: ReadonlyArray<ColumnMove>
  readonly questions: ReadonlyArray<ComparisonQuestion>
}

/** What a confirm is judged on: the revision each row was decided at, and the decisions it sets. */
type JudgedRequest = { readonly madeOn: R.ReadonlyRecord<string, number>; readonly set: SavedDecisions }

/** A request's decisions as judged: what may be applied, what was taken back, and what was read. */
type Judged = {
  readonly applied: SavedDecisions
  readonly notApplied: ReadonlyArray<StaleAccept>
  readonly read: ItemsAsRead
  readonly held: O.Option<HeldTries>
}

/** An import's review as the server works it out, with what it was worked out from. */
type ServerReview = {
  readonly table: StagedTable
  readonly suggestions: ReadonlyArray<Suggestion>
  readonly choices: ReadonlyArray<MappingChoice>
  readonly storedItems: ReadonlyArray<ItemFields>
  readonly createdRows: ReadonlyArray<number>
  readonly createdIds: ReadonlyArray<RowId>
  readonly decisions: SavedDecisions
  readonly saved: SavedDecisions
  readonly authors: R.ReadonlyRecord<string, string>
  readonly current: Review
}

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

/** A confirmed review's rows on the metric, one count for each of the five outcome words. */
const countRows = (counts: Review["counts"]): Effect.Effect<void> =>
  Effect.forEach(
    ReviewOutcome.literals,
    (outcome) => Meter.put(importRows, { "import.row.outcome": outcomeWord(outcome) }, rowsWith(counts)(outcome)),
    { discard: true, concurrency: 1 }
  )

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

/** How many tries a request has left, what overtook the earlier ones, and what they answered. */
class DraftContention extends S.TaggedError<DraftContention, { readonly brand: unique symbol }>(
  $I.id("DraftContention")
)(
  "DraftContention",
  {},
  { description: "How many tries a request has left, what overtook the earlier ones, and what they answered." }
) {
  static readonly is = S.is(this)
}

const contentionRetry = {
  schedule: Schedule.recurs(draftTries - 1),
  while: DraftContention.is
}

// The reference of a failure on our side: the request's trace id, read from the span this runs in (Effect makes one
// for every request, exported or not). None where there is no span, or its id is not a trace id: none is made up.
const currentReference: Effect.Effect<O.Option<TraceId>> = Effect.currentParentSpan.pipe(
  Effect.map((span) => TraceId.decodeOption(span.traceId)),
  Effect.orElseSucceed(O.none)
)

/**
 * The latest revision a request names, of a row's `madeOn` and `also` (a confirm's `revision`): none may be ahead of
 * the draft's.
 */
const latestNamed: {
  (also: number): (madeOn: R.ReadonlyRecord<string, number>) => number
  (madeOn: R.ReadonlyRecord<string, number>, also: number): number
} = dual(2, (madeOn: R.ReadonlyRecord<string, number>, also: number): number =>
  R.reduce(madeOn, also, (latest, revision) => Math.max(latest, revision))
)

/**
 * A draft's stored decisions with one person's unsaved ones laid over them, as the confirm will store them: a row
 * they set is theirs unless it says what is stored already, and a row they cleared has no decision.
 */
const withUnsaved: {
  (unsaved: {
    readonly delta: DecisionDelta
    readonly author: string
    readonly authorId: string
  }): (stored: StoredDecisions) => StoredDecisions
  (
    stored: StoredDecisions,
    unsaved: { readonly delta: DecisionDelta; readonly author: string; readonly authorId: string }
  ): StoredDecisions
} = dual(
  2,
  (
    stored: StoredDecisions,
    unsaved: { readonly delta: DecisionDelta; readonly author: string; readonly authorId: string }
  ): StoredDecisions => {
    const changed = R.filter(
      unsaved.delta.set,
      (decision, id) => !O.exists(R.get(stored.decisions, id), (old) => sameDecision(old, decision))
    )
    // Handed to `R.filter` by name, so its values keep the order a record's predicate takes: the value, then its key.
    const cleared: {
      (id: string): (_: unknown) => boolean
      (_: unknown, id: string): boolean
    } = dual(2, (_: unknown, id: string): boolean => !A.contains(unsaved.delta.clear, id))
    return StoredDecisions.make({
      decisions: R.filter(
        R.union(stored.decisions, unsaved.delta.set, (_, next) => next),
        cleared
      ),
      authors: R.filter(
        R.union(
          stored.authors,
          R.map(changed, () => unsaved.author),
          (_, next) => next
        ),
        cleared
      ),
      deciders: R.filter(
        R.union(
          stored.deciders,
          R.map(changed, () => unsaved.authorId),
          (_, next) => next
        ),
        cleared
      ),
      savedAt: R.filter(stored.savedAt, cleared),
      lastSavedBy: R.filter(
        R.union(
          stored.lastSavedBy,
          R.map(unsaved.delta.set, () => unsaved.authorId),
          (_, next) => next
        ),
        cleared
      ),
      lastSavedOn: R.filter(stored.lastSavedOn, cleared),
      saves: stored.saves
    })
  }
)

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

  // A confirm or take-back that fails on our side leaves its audit line ("ImportFailed"), so the
  // person and their colleagues see in Activity that it was tried and that nothing changed. A defect does, and so does
  // the records not being reached (`StorageUnavailable`), which was a defect until it was typed: the other typed
  // failures are refusals the person reads (not allowed, the import gone or no longer open, busy, a row the review
  // refused, a draft moved on) and leave nothing, as before, and an interrupt is not a failure. The line is
  // written after the failed write and on its own, so the write's rollback cannot take it along, and the store writes
  // it only while nothing the attempt sent is stored. The failure goes on to the person and to the log as it was:
  // the line never replaces it, and a line that cannot be written is logged at Warn and let go.
  const failedOnOurSide = <E>(cause: Cause.Cause<E>): boolean =>
    Cause.hasDies(cause) || cause.pipe(Cause.findErrorOption, O.exists(StorageUnavailable.is))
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
    ): (actor: Member) => Effect.Effect<ReadonlyArray<ItemFields>, StorageUnavailable>
    (
      actor: Member,
      table: StagedTable,
      choices: ReadonlyArray<MappingChoice>,
      decisions: SavedDecisions
    ): Effect.Effect<ReadonlyArray<ItemFields>, StorageUnavailable>
  } = dual(
    4,
    Effect.fn("imports.storedFor")(function* (
      actor: Member,
      table: StagedTable,
      choices: ReadonlyArray<MappingChoice>,
      decisions: SavedDecisions
    ): Effect.fn.Return<ReadonlyArray<ItemFields>, StorageUnavailable> {
      const { found } = yield* storedAmongFile(actor, table, choices, R.values(decisions))
      return A.map(found, fieldsOf)
    })
  )

  // The file's review, asked whether re-matches changed how rows compare with their stored items: each side as the
  // screen would draw it, with the import's stored items, suggestions and created rows; and all three as it read them,
  // which the write checks are still so. `asked.questions` has a row at most once: a match asks of the stored decisions,
  // a save and a confirm of their own rows (never of what a row that waited names: that is judged from what the matches
  // recorded). `known` saves a read of the staged table when the caller holds it.
  const compared: {
    (draft: Draft, asked: Asked, table: StagedTable): (actor: Member) => Effect.Effect<Compared, StorageUnavailable>
    (actor: Member, draft: Draft, asked: Asked, table: StagedTable): Effect.Effect<Compared, StorageUnavailable>
  } = dual(
    4,
    Effect.fn("imports.compare")(function* (
      actor: Member,
      draft: Draft,
      asked: Asked,
      table: StagedTable
    ): Effect.fn.Return<Compared, StorageUnavailable> {
      const typed = A.map(asked.questions, (question) => question.asMade)
      const { keys, found } = yield* storedAmongFile(actor, table, asked.choices, typed)
      const created = yield* imports.createdRows(draft.id, actor.organizationId)
      const suggestions = yield* suggestionStore.list(draft.id, actor.organizationId)
      const changed = comparisonsChanged({
        table,
        choices: asked.choices,
        moves: asked.moves,
        storedItems: A.map(found, fieldsOf),
        createdIds: A.map(created, (row) => rowId({ rowNumber: row.rowNumber, part: O.some(row.part) })),
        suggestions,
        itemsOf,
        questions: asked.questions
      })
      const read = ItemsAsRead.cases.Performed.make({
        keys,
        items: A.map(found, (item) => ({ id: item.id, revision: item.revision })),
        created: A.map(created, (row) => ({ rowNumber: row.rowNumber, part: row.part })),
        suggestions: A.map(suggestions, (suggestion) => suggestion.id)
      })
      return Compared.make({ changed, read })
    })
  )

  // The file's head as staged: its columns, with no row read.
  const headOf = Draft.stagedHead

  // Decisions as they may be applied, judged against every column matched again since each row's revision; what was
  // taken back; and what the judgement read (`read`), which the confirm's write checks is still so. The file's review is
  // read only when a Replace or a Keep-stored of the request's own rows rests on another column than the SKU's that was
  // matched again since; otherwise nothing was read. `earlier` is what the earlier tries of the same request answered: an answer is held to them while the columns they were asked with are the same, so an item
  // stocked or edited in between never adds a take-back, and a column matched in between starts them afresh
  // (`heldToTries`); `held` is what the next try is held to.
  const judged: {
    (
      draft: Draft,
      request: JudgedRequest,
      earlier: O.Option<HeldTries>
    ): (actor: Member) => Effect.Effect<Judged, StorageUnavailable>
    (
      actor: Member,
      draft: Draft,
      request: JudgedRequest,
      earlier: O.Option<HeldTries>
    ): Effect.Effect<Judged, StorageUnavailable>
  } = dual(
    4,
    Effect.fn("imports.judged")(function* (
      actor: Member,
      draft: Draft,
      request: JudgedRequest,
      earlier: O.Option<HeldTries>
    ): Effect.fn.Return<Judged, StorageUnavailable> {
      const choices = yield* imports.choices(draft)
      const moves = draft.moves
      const { madeOn, set } = request
      const questions = comparisonQuestions({ choices, moves, madeOn, set })
      const answer = A.isReadonlyArrayNonEmpty(questions)
        ? yield* Effect.flatMap(imports.table(draft, actor.organizationId), (table) =>
            compared(actor, draft, { choices, moves, questions }, table)
          )
        : { changed: [], read: noItemsRead }
      const own = answer.changed
      const tried = A.isReadonlyArrayNonEmpty(questions)
        ? yield* Effect.map(headOf(draft), (head) =>
            O.some(heldToTries({ earlier, head, choices, moves, questions, changed: own }))
          )
        : O.none()
      const tries = O.match(tried, {
        onNone: () => ({ changed: own, held: earlier }),
        onSome: (made) => ({ changed: made.changed, held: O.some(made.held) })
      })
      const { applied, notApplied } = withoutStaleDecisions({ choices, moves, madeOn, set, changed: tries.changed })
      return { applied, notApplied, read: answer.read, held: tries.held }
    })
  )

  // The one place a review is worked out on the server, so the commit applies decisions exactly as the screen did.
  // The stored draft is normalised first: a lossless fix the person did not take is held back, whatever was saved.
  // `known` is the staged table when the caller already holds it (an upload that just finished), saving a read.
  // `unsaved` is the confirming person's own decisions not saved yet: the review is worked out with them laid over
  // what is stored, under their name, as the confirm will store them.
  const reviewOf: {
    (
      draft: Draft,
      table: StagedTable,
      unsaved: O.Option<DecisionDelta>
    ): (actor: Member) => Effect.Effect<ServerReview, StorageUnavailable>
    (
      actor: Member,
      draft: Draft,
      table: StagedTable,
      unsaved: O.Option<DecisionDelta>
    ): Effect.Effect<ServerReview, StorageUnavailable>
  } = dual(
    4,
    // Its span says the import, its rows by outcome and the cells the rules fixed. Never a row's value.
    Effect.fn("imports.reviewOf")(
      function* (
        actor: Member,
        draft: Draft,
        table: StagedTable,
        unsaved: O.Option<DecisionDelta>
      ): Effect.fn.Return<ServerReview, StorageUnavailable> {
        const choices = yield* imports.choices(draft)
        const held = yield* imports.decisions(draft.id, actor.organizationId)
        const stored = O.match(unsaved, {
          onNone: () => held,
          onSome: (delta) => withUnsaved(held, { delta, author: actor.name, authorId: actor.id })
        })
        const storedItems = yield* storedFor(actor, table, choices, stored.decisions)
        const created = yield* imports.createdRows(draft.id, actor.organizationId)
        const createdIds = A.map(created, (row) => rowId({ rowNumber: row.rowNumber, part: O.some(row.part) }))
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
    const { storedItems, decisions, current, choices, createdRows, createdIds, suggestions } = yield* reviewOf(
      actor,
      draft,
      table,
      O.none()
    )
    const confirmed = !DraftStatus.is.Open(draft.status)
    const outcomes = confirmed ? yield* imports.outcomes(draft.id, actor.organizationId) : []
    const history = yield* imports.history(draft.id, actor.organizationId)
    const takeBack = yield* imports.takeBackState(draft.id, actor.organizationId)
    // What matches took back is named only while the import is open: once confirmed there is nothing left to decide.
    const takenBack = confirmed ? [] : draft.takenBack
    const fixed = confirmed ? yield* imports.fixed(draft.id, actor.organizationId) : { rows: 0, cells: 0 }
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
      legacyReview: !draft.modelStaged && O.isNone(press),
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
  // force, the model is not asked and nothing is written; a write that fails is logged, and the import is answered as
  // it stands, to be finished on a later read.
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
      const held = yield* commands.value.heldTakenBack({ importId: draft.id })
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
  // fails is logged and left: the next read, or the schedule, tries again.
  const finishedNow = (held: Extract<ConfirmHeld, { readonly kind: "CutOff" }>): Effect.Effect<boolean> =>
    finishCutOffConfirm(held).pipe(
      Effect.provideService(ImportStore, imports),
      Effect.provideService(SuggestionStore, suggestionStore),
      Effect.provideService(SecureRandom.SecureRandom, random),
      Effect.catchTag("StorageUnavailable", () =>
        Effect.logWarning("A cut-off confirm could not be written: the import is answered as still being written").pipe(
          Effect.annotateLogs({ "import.id": held.cutOff.importId, "domain.correlation_id": held.cutOff.confirm }),
          Effect.as(false)
        )
      )
    )

  // A confirm is taken by the model first and written in today's tables by the request that pressed it. A request that
  // ends in between (a reload, a closed tab) leaves the model writing the items while the draft here stays open. The
  // person confirmed this write when they pressed Import, so a read of the import, and a reopen or a removal before it
  // acts, writes it from the plan the model took. While the model is still at it, the draft is answered as imported and
  // with no result, which the page says as being written, and it is never shown to be reviewed again. A reopened draft
  // still carries the stamp of the confirm before, which is not this one's.
  const confirmFinished: {
    (draft: Draft): (actor: Member) => Effect.Effect<Draft, ImportNotFound | StorageUnavailable>
    (actor: Member, draft: Draft): Effect.Effect<Draft, ImportNotFound | StorageUnavailable>
  } = dual(
    2,
    Effect.fn("imports.finishCutOffConfirm")(function* (
      actor: Member,
      draft: Draft
    ): Effect.fn.Return<Draft, ImportNotFound | StorageUnavailable> {
      if (O.isNone(commands) || !DraftStatus.is.Open(draft.status)) return draft
      const held = yield* commands.value.heldConfirm({ importId: draft.id, organizationId: actor.organizationId })
      if (ConfirmHeld.guards.NotHeld(held)) return draft
      if (ConfirmHeld.guards.CutOff(held) && (yield* finishedNow(held))) return yield* find(actor, draft.id)
      return Struct.assign(draft, { status: DraftStatus.Enum.Imported, confirmed: O.none() })
    })
  )

  // Whether `confirmFinished` only said the import imported, the model still writing the confirm: nothing of it is in
  // today's tables, so nothing may act on it yet.
  const onlySaidImported = ({ found, finished }: { readonly found: Draft; readonly finished: Draft }): boolean =>
    finished.revision === found.revision && finished.status !== found.status

  // A confirm judged against the draft at the revision it names and what its judgement read, and written only while
  // both are still so (the store checks them in the confirm's own batch). A draft moved on is the person's to look at
  // (`DraftMoved`); a stored item, created row or suggestion changed under the judgement is not on their screen's
  // draft, so the confirm is judged again against them as they are, held to what the earlier tries answered (a take-back
  // comes only from a column matched again after the decision, never from an item stocked or edited in between), at
  // most `draftTries` times (then busy, in words that say the items kept changing; nothing written). `earlier` is
  // what the earlier tries answered. Answers the draft the confirm closed.
  const confirmChecked = Effect.fnUntraced(function* ({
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
     * given what a refusal says when a stored item the review compares with changed since the screen's (`itemsChanged`),
     * and answers where the confirm's Activity line is kept: by the model where it took the press, else with the write.
     */
    readonly beforeWrite: (
      itemsChanged: ReturnType<typeof itemsChangedFailure>
    ) => Effect.Effect<LineKept, ConfirmSendRefused>
  }): Effect.fn.Return<
    Draft,
    | AlreadyImported
    | ImportNotFound
    | RevisionAhead
    | DraftMoved
    | AcceptsTakenBack
    | DraftBusy
    | Forbidden
    | StorageUnavailable
  > {
    let earlier: O.Option<HeldTries> = O.none()
    const attempt = Effect.fn("imports.confirmChecked")(
      function* (
        _triesLeft: number
      ): Effect.fn.Return<
        Draft,
        | AlreadyImported
        | ImportNotFound
        | RevisionAhead
        | DraftMoved
        | AcceptsTakenBack
        | DraftContention
        | DraftBusy
        | Forbidden
        | StorageUnavailable
      > {
        const draft = yield* find(actor, id)
        if (!DraftStatus.is.Open(draft.status)) return yield* closed(draft)
        // A revision the draft has not reached is not taken on the client's word.
        const madeOn = madeOnRead(payload)
        if (latestNamed(madeOn, payload.revision) > draft.revision) return yield* ahead(draft)
        // Somebody has changed the draft since the picture this confirm was made on: nothing is written, and the
        // person is shown the newer picture before they confirm. The store checks the same again inside its write.
        if (draft.revision !== payload.revision) return yield* moved(draft.revision)
        // A decision among the ones it carries, made before a column it rests on was matched again (an accept, an undone
        // fix, a Replace or Keep-stored, a keep-one-of-two), is about what the row no longer reads: confirming would
        // write another thing than the screen shows. Nothing is written.
        const { notApplied: stale, read, held } = yield* judged(actor, draft, { madeOn, set: payload.set }, earlier)
        if (A.isReadonlyArrayNonEmpty(stale)) {
          return yield* AcceptsTakenBack.make({ accepts: stale })
        }
        // Decisions made a moment before the confirm, not saved yet, are the person's own: the review counts them, and
        // the store saves them in the confirm's own write.
        const unsaved: DecisionDelta = DecisionDelta.make({ set: payload.set, clear: payload.clear })
        const table = yield* imports.table(draft, actor.organizationId)
        const { current, authors, storedItems } = yield* reviewOf(actor, draft, table, O.some(unsaved))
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
        // Recorded in the catalog's model first, once every check of today's write has passed: refused there, nothing
        // is written here. Sent again on a later try, it is answered with the first receipt.
        const line = yield* beforeWrite(itemsChangedFailure({ rows: current.rows, storedItems }))
        // Kept before it is sent: a write that dies leaves its line only while no confirm this request sent is stored.
        yield* Ref.update(tried, A.append(confirmId))
        const done = yield* imports.commit(
          ConfirmWrite.make({
            draft: draft.id,
            fileName: draft.fileName,
            confirm: confirmId,
            stamp: O.some(stamp),
            plan,
            itemIds,
            audit,
            expected: payload.revision,
            unsaved,
            read,
            line,
            finishedLate: O.none()
          })
        )
        return yield* Confirmed.match(done, {
          // Counted once the store has written, by the five words: a retry that wrote nothing counts nothing.
          Confirmed: () => Effect.as(countRows(current.counts), draft),
          Closed: () => Effect.fail(closed(draft)),
          Moved: (now) => Effect.fail(moved(now.revision)),
          // Only what the judgement read beside the import changed: the draft is still the one the screen showed.
          ItemsChanged: () => {
            earlier = held
            return Effect.fail(DraftContention.make({}))
          }
        })
      },
      (effect, triesLeft) =>
        effect.pipe(
          Span.before({ "import.id": id, "import.revision": payload.revision, "app.retry.left": triesLeft }),
          Span.outcome()
        )
    )
    return yield* Ref.get(tried).pipe(
      Effect.flatMap((ids) => attempt(draftTries - ids.length)),
      Effect.retry(contentionRetry),
      Effect.catchTag("DraftContention", () => Effect.fail(busy(Overtaken.Items())))
    )
  })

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

  const moved = (revision: number) =>
    DraftMoved.make({
      detail: failure.MovedConfirm.make({}),
      revision
    })

  // The words say what kept changing: the import, items it would change (and what else beside the import its
  // judgement read), or both, which is all a match that gave up busy can say. Never who: the same person's other tab
  // moves the import as anyone else does, so the words are true of both.
  const importKeptChanging = failure.BusyDraft.make({})
  const busy = (overtaken: Overtaken) =>
    DraftBusy.make({
      detail: Overtaken.$match(overtaken, {
        Both: () => failure.BusyBoth.make({}),
        Items: () => failure.BusyItems.make({}),
        Draft: () => importKeptChanging,
        Nothing: () => importKeptChanging
      })
    })

  // Confirm and Reopen both wait for the draft rows and for items an earlier import is still writing.
  const pendingWrites = {
    ConfirmStillSaving: (): Effect.Effect<never, DraftBusy> => Effect.fail(busy(Overtaken.Draft())),
    // An item this confirm would replace is still being written by an earlier import: said as a reopen pressed
    // then is, and the person presses again once it is written.
    // decision: 2026-12-15-a-confirm-waits-for-the-items-still-being-written
    ItemsStillBeingWritten: (): Effect.Effect<never, DraftBusy> =>
      Effect.fail(DraftBusy.make({ detail: failure.Retry.make({}) }))
  }

  const ahead = (draft: Draft) =>
    RevisionAhead.make({
      detail: failure.Ahead.make({}),
      revision: draft.revision
    })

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
    const found = yield* find(actor, params.id)
    // A confirm or a take-back cut off between the model and D1 is finished first, so the Result step reads it finished.
    const written = yield* confirmFinished(actor, found)
    const draft = yield* finishedIfCutOff(actor, written)
    const view = yield* viewOf(actor, draft)
    if (O.isNone(commands) || DraftStatus.is.Open(draft.status)) return view
    // A reopen can commit between the closed draft and the press read at the end of the view.
    const after = yield* find(actor, draft.id)
    return after.revision === draft.revision ? view : yield* viewOf(actor, after)
  })

  const readSparseView = Effect.fn("imports.get")(function* ({
    params,
    query
  }: GetImport): Effect.fn.Return<ImportView, DraftBusy | ImportNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* CurrentActor
    // A take-back cut off between the model and D1 is finished first, once, before the reads below.
    const found = yield* find(actor, params.id)
    yield* finishedIfCutOff(actor, found)
    // Choices and decisions are separate reads. Only return the details if the draft stayed at this revision.
    const attempt = Effect.fnUntraced(function* (): Effect.fn.Return<
      ImportView,
      DraftContention | ImportNotFound | StorageUnavailable
    > {
      const stored = yield* find(actor, params.id)
      const draft = yield* confirmFinished(actor, stored)
      const view = yield* reviewView({ actor, draft, requested: query.row })
      const after = yield* find(actor, draft.id)
      if (after.revision !== draft.revision) return yield* DraftContention.make({})
      return view
    })
    return yield* attempt().pipe(
      Effect.retry(contentionRetry),
      Effect.catchTag("DraftContention", () => Effect.fail(busy(Overtaken.Draft())))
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

  const download = Effect.fn("imports.download")(function* ({
    params,
    payload
  }: {
    readonly params: { readonly id: ImportId }
    readonly payload: DownloadRequest
  }): Effect.fn.Return<string, ImportNotFound | DraftMoved | StorageUnavailable, CurrentActor | ReaderLocale> {
    yield* Span.note({ "import.id": params.id, "import.revision": payload.revision })
    const changed = (revision: number) => DraftMoved.make({ detail: failure.MovedDownload.make({}), revision })
    const actor = yield* CurrentActor
    const draft = yield* find(actor, params.id)
    if (draft.revision !== payload.revision || DraftStatus.is.Open(draft.status)) return yield* changed(draft.revision)
    const reader = yield* ReaderLocale
    const words = wordsFor(reader.formatters)
    const outcomes = yield* imports.outcomes(draft.id, actor.organizationId)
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
        revision: draft.revision,
        fileName: draft.fileName,
        rows: rows.length,
        csvHash: SourceHash.make(hex)
      })
    )
    if (yield* recordCsv({ actor, press: payload.commandId, fact })) return csv
    return yield* changed((yield* find(actor, params.id)).revision)
  }, Span.outcome())

  const recordReviewDownload = Effect.fn("imports.recordReviewDownload")(function* ({
    params,
    payload
  }: {
    readonly params: { readonly id: ImportId }
    readonly payload: ReviewDownloadRequest
  }): Effect.fn.Return<void, ImportNotFound | DraftMoved | StorageUnavailable, CurrentActor | ReaderLocale> {
    yield* Span.note({ "import.id": params.id, "import.revision": payload.revision })
    const changed = (revision: number) => DraftMoved.make({ detail: failure.MovedReviewDownload.make({}), revision })
    const actor = yield* CurrentActor
    const draft = yield* find(actor, params.id)
    if (draft.revision !== payload.revision || !DraftStatus.is.Open(draft.status)) return yield* changed(draft.revision)
    const fact = ActivityFact.cases.ReviewDownload.make({
      importId: draft.id,
      revision: draft.revision,
      fileName: draft.fileName,
      locale: payload.locale,
      catalogHash: payload.catalogHash,
      rows: payload.rows,
      csvHash: payload.csvHash
    })
    if (yield* recordCsv({ actor, press: payload.commandId, fact })) return
    return yield* changed((yield* find(actor, params.id)).revision)
  }, Span.outcome())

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
    const views = yield* Effect.forEach(drafts, (draft) => viewOf(actor, draft), { concurrency: 1 })
    return OpenImports.make({ views, older: Math.max(0, total - views.length) })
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

  const commit = Effect.fn("imports.commit")(function* ({
    params,
    payload
  }: {
    readonly params: { readonly id: ImportId }
    readonly payload: ConfirmRequest
  }): Effect.fn.Return<
    ImportView,
    | AcceptsTakenBack
    | AlreadyImported
    | DecisionsInConfirm
    | DraftBusy
    | DraftMoved
    | Forbidden
    | ImportNotFound
    | RevisionAhead
    | StorageUnavailable,
    CurrentActor | ReaderLocale
  > {
    const actor = yield* requireRole("editor")
    // A confirm carries no decisions of its own: each is saved first, so the catalog's model plans the confirm from the
    // same decisions D1 writes. One that carries some is refused before anything is sent or written.
    // decision: 2026-12-15-a-confirm-carrying-choices-is-refused
    if (!R.isEmptyReadonlyRecord(payload.set) || A.isReadonlyArrayNonEmpty(payload.clear)) {
      return yield* DecisionsInConfirm.make({ detail: failure.DecisionsInConfirm.make({}) })
    }
    const stamp = stampFor((yield* ReaderLocale).reader.tag)
    const tried = yield* Ref.make<ReadonlyArray<ConfirmId>>([])
    // The line carries the press's id as its own, so a later press can know this one failed and nothing of it was
    // written.
    const failedConfirm = (line: Activity): Effect.Effect<FailedWrite> =>
      tried.pipe(
        Ref.get,
        Effect.map((confirms) =>
          FailedWrite.cases.Confirm.make({
            draft: params.id,
            confirms,
            line: Activity.make(Struct.assign(line, { id: ActivityId.make(payload.commandId) }))
          })
        )
      )
    const press = { importId: params.id, actor, commandId: payload.commandId, seen: payload.seen, shown: payload.shown }
    return yield* Effect.gen(function* () {
      if (O.isNone(commands)) {
        const draft = yield* confirmChecked({
          actor,
          id: params.id,
          payload,
          stamp,
          tried,
          // No model: the confirm's line is written with it, as before.
          beforeWrite: () => Effect.succeed(LineKept.Enum.WithTheWrite)
        })
        const after = yield* find(actor, draft.id)
        return yield* viewOf(actor, after)
      }
      const model = commands.value
      const sent = (draft: Draft) => (itemsChanged: ReturnType<typeof itemsChangedFailure>) =>
        model.confirm(press).pipe(
          // The model answers where the confirm's line is kept (its `ImportBatches` keeps it where it recorded this
          // press, and today's write then puts none in the trail), so the confirm is said once. A refusal of the
          // confirm by the catalog's model, in today's words: a screen behind the import's last change, or shown
          // something else than the confirm would now do, reads the import again (`DraftMoved`); rows not caught up in
          // time are said as a busy import. Nothing was written. Every refusal is named, so a new one is a type error
          // here.
          Effect.catchTags({
            // As before, with its line: the model keeps none for an import it has no record of.
            ImportNotFound: () =>
              writtenAsBefore({
                warning: Effect.logWarning(
                  "The catalog's model has no record of the import, so its confirm is written as before"
                ),
                importId: draft.id,
                commandId: payload.commandId
              }),
            NotPermitted: () => Effect.fail(notPermitted(actor)),
            // Another press's confirm stands in the model, and its write is not known to have failed (two tabs pressed
            // at once): this press is answered as already imported, and D1 writes only the press the model took. A
            // standing confirm of this press's own, or one whose write failed, is not refused
            // (`ImportCommands.confirm`).
            NotOpen: () => Effect.fail(closed(draft)),
            ...pendingWrites,
            StillBeingTakenBack: () => Effect.fail(DraftBusy.make({ detail: failure.Retry.make({}) })),
            ConfirmPlanExpired: () => Effect.fail(moved(draft.revision)),
            // The import is at the revision the screen showed (checked before this is sent), so what changed is a
            // stored item it compares with: the refusal names what the server knows of it.
            NotWhatWasShown: () =>
              itemsChanged.pipe(
                O.match({
                  onNone: () => moved(draft.revision),
                  onSome: (detail) => DraftMoved.make({ detail, revision: draft.revision })
                }),
                Effect.fail
              ),
            PlanBehind: () => Effect.fail(moved(draft.revision)),
            ReviewMovedOn: () => Effect.fail(moved(draft.revision))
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
        // The model took this press, then D1 refused its write: the draft moved between the two (another person's
        // save), or the items under the judgement kept changing. Nothing was written, and the model still holds the
        // press as made, so the next press would be answered "already imported" for an import that holds nothing. Its
        // failure line is written as for a write that died: the model then lets the next press through, and Activity
        // says this one was tried and nothing changed. Refused before the model took it, nothing was sent (`tried` is
        // empty) and nothing is said.
        Effect.tapError((refused) =>
          tried.pipe(
            Ref.get,
            Effect.flatMap((confirms) =>
              A.isReadonlyArrayNonEmpty(confirms) && (DraftMoved.is(refused) || DraftBusy.is(refused))
                ? sayFailed({ actor, kind: "Confirm", write: failedConfirm })
                : Effect.void
            )
          )
        ),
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
    }).pipe(saidWhenDies({ actor, kind: "Confirm", write: failedConfirm }))
  })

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
            commands.value
              .takeBack({ importId: draft.id, commandId: payload.commandId, seen: payload.seen, counts })
              .pipe(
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
                  ReviewMovedOn: () =>
                    Effect.fail(
                      DraftMoved.make({
                        detail: failure.MovedTakeBack.make({ fileName: draft.fileName }),
                        revision: draft.revision
                      })
                    )
                })
              )
          )
      const audit = yield* auditLine(actor, "TookBackAnImport")
      yield* imports.takeBack(
        TakeBackWrite.make({
          draft: draft.id,
          fileName: draft.fileName,
          takeBack,
          confirms: standing.confirms,
          audit,
          line
        })
      )
      // Its items gone from D1, the seed's copies of them leave the model too, so the Items page shows what is stored.
      // decision: 2026-12-15-a-take-back-removes-the-seeded-items-too
      if (unrecorded && O.isSome(commands)) {
        yield* commands.value.takeBackSeeded({ importId: draft.id, organizationId: actor.organizationId, takeBack })
      }
      const after = yield* find(actor, draft.id)
      return yield* viewOf(actor, after)
    }).pipe(
      saidWhenDies({
        actor,
        kind: "TakeBack",
        write: (line) => Effect.succeed(FailedWrite.cases.TakeBack.make({ draft: params.id, takeBack, line }))
      })
    )
    return yield* Effect.acquireUseRelease(
      Ref.update(takingBack, A.append(request)),
      () => write,
      () =>
        Ref.update(
          takingBack,
          A.filter((pending) => pending !== request)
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
      const held = yield* commands.value.heldTakenBack({ importId: draft.id })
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
            ReviewMovedOn: () =>
              Effect.fail(
                DraftMoved.make({
                  detail: failure.MovedRemove.make({ fileName: draft.fileName }),
                  revision: draft.revision
                })
              )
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
