/**
 * The import and item endpoints. The one thing a reader must not break: the browser never sends a row to write.
 * `commit` reads the staged file back from storage and runs the same pure `review` the screen ran, so a row the screen
 * refused cannot be written by a crafted request.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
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
import * as SecureRandom from "effect/crypto/SecureRandom"

import { SourceHash } from "@beep/locale/Entry"
import { ReaderLocale } from "@beep/locale/ReaderLocale"
import { wordsFor } from "@beep/locale/Words"
import type { SpanAttributes } from "@beep/observability/Keys"
import * as Meter from "@beep/observability/Meter"
import * as Span from "@beep/observability/Span"

import { ConfirmRequest, SaveRequest, rowId } from "@inventory/catalog-contract/Import/Decision.payload"
import {
  ImportView,
  OpenImports,
  PastImports,
  SuggestOutcome,
  openImportsShown,
  pastImportsShown
} from "@inventory/catalog-contract/Import/Import.read"
import {
  AcceptsTakenBack,
  AlreadyImported,
  ColumnNotFound,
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
import type { ChangeRecord } from "@inventory/catalog-contract/Import/values/ChangeRecord.value"
import type { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"
import type { DecidedSince } from "@inventory/catalog-contract/Import/values/DecidedSince.value"
import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { MatchTakeBack } from "@inventory/catalog-contract/Import/values/MatchTakeBack.value"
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
import { Field, fieldLabels } from "@inventory/catalog-contract/values/Field.value"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import type { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { AccessReason, Forbidden } from "@inventory/kernel/AccessError"
import { Activity, activityActionWord } from "@inventory/kernel/Activity"
import type { DownloadFact } from "@inventory/kernel/ActivityCatalog"
import { ActivityFact, sayActivity } from "@inventory/kernel/ActivityCatalog"
import { CurrentActor, requireRole } from "@inventory/kernel/Actor"
import { ActivityId, TraceId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { Answerer } from "../Answer/Answerer.port.ts"
import { ModelAllowance } from "../Answer/ModelAllowance.port.ts"
import { confirmPlan, plannedItems } from "../Confirm/Confirm.rules.ts"
import { itemsChangedFailure } from "../Confirm/ConfirmChanged.rules.ts"
import { ItemsOfRow } from "../Review/ItemsOfRow.reference.ts"
import { notImportedCsv } from "../Review/NotImported.rules.ts"
import type { Review } from "../Review/Review.rules.ts"
import { carryDecisions, needsAtStart, noHistory, review, ruleFixes } from "../Review/Review.rules.ts"
import { stagingProblem } from "../Staging/Staging.rules.ts"
import { chunkProblem } from "../Staging/Upload.rules.ts"
import { SuggestionStore } from "../Suggestion/SuggestionStore.port.ts"
import { suggest as suggestFor } from "../Suggestion/Suggestions.handler.ts"
import { $I } from "../internal/identity.ts"
import { ownValue } from "../internal/ownValue.ts"
import { PlannedRow } from "../values/PlannedRow.value.ts"
import { importRows } from "./Import.metrics.ts"
import { ImportCommands } from "./ImportCommands.port.ts"
import { ComparedAt, ImportStore, draftTries } from "./ImportStore.port.ts"
import type { CompareAtMatch, ComparisonQuestion, HeldTries } from "./Rematch.rules.ts"
import { Compared } from "./Rematch.rules.ts"
import {
  comparisonQuestions,
  comparisonsChanged,
  heldToTries,
  sameColumn,
  sameDecision,
  withoutStaleDecisions
} from "./Rematch.rules.ts"
import { StageUpload } from "./StageUpload.port.ts"
import type { Over } from "./Waited.rules.ts"
import { decidedSince, overOfSave } from "./Waited.rules.ts"
import { ChoicesSaved } from "./values/ChoicesSaved.value.ts"
import { ConfirmWrite } from "./values/ConfirmWrite.value.ts"
import { Confirmed } from "./values/Confirmed.value.ts"
import { Decided } from "./values/Decided.value.ts"
import { Draft } from "./values/Draft.value.ts"
import { DraftStatus } from "./values/DraftStatus.value.ts"
import type { FailedKind } from "./values/FailedKind.value.ts"
import { failedAction } from "./values/FailedKind.value.ts"
import { FailedWrite } from "./values/FailedWrite.value.ts"
import { ImportListQuery } from "./values/ImportListQuery.value.ts"
import { ItemsAsRead, noItemsRead } from "./values/ItemsAsRead.value.ts"
import { outcomeWord } from "./values/OutcomeWord.value.ts"
import { PastImportListQuery } from "./values/PastImportListQuery.value.ts"
import { StoredDecisions, noStoredDecisions } from "./values/StoredDecisions.value.ts"
import { TakeBackWrite } from "./values/TakeBackWrite.value.ts"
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

// What kept changing, once the import changed under the request once more, or items it would change did.
const draftOvertook = Overtaken.$match({
  Nothing: () => Overtaken.Draft(),
  Draft: () => Overtaken.Draft(),
  Items: () => Overtaken.Both(),
  Both: () => Overtaken.Both()
})
const itemsOvertook = Overtaken.$match({
  Nothing: () => Overtaken.Items(),
  Draft: () => Overtaken.Both(),
  Items: () => Overtaken.Items(),
  Both: () => Overtaken.Both()
})

const failure = ReviewFailure.cases

/**
 * A request's `madeOn` for the rows it sets and the rows that waited (`over`, a cleared one included), and only those: a
 * key that names neither says nothing about any decision, so it is not read (not judged, not counted against the draft's
 * revision). Worked out once per request.
 */
const madeOnRead = (request: {
  readonly madeOn: Readonly<Record<string, number>>
  readonly set: SavedDecisions
  readonly over: Over
}): Readonly<Record<string, number>> =>
  R.filter(request.madeOn, (_revision, rowId) => R.has(request.set, rowId) || R.has(request.over, rowId))

/**
 * The rows of a save that waited over a decision, with what is stored and what the matches took back, which they are
 * judged by. A confirm names none.
 */
type Waited = {
  readonly over: Over
  readonly clear: ReadonlyArray<string>
  readonly stored: StoredDecisions
  readonly takenBack: ReadonlyArray<MatchTakeBack>
}

/** What a match asks the file's review: the columns as matched, their moves, and the rows to compare. */
type Asked = {
  readonly choices: ReadonlyArray<MappingChoice>
  readonly moves: ReadonlyArray<ColumnMove>
  readonly questions: ReadonlyArray<ComparisonQuestion>
}

/** What a save or a confirm is judged on: the revision each row was decided at, and the decisions it sets. */
type JudgedRequest = { readonly madeOn: Readonly<Record<string, number>>; readonly set: SavedDecisions }

/** A request's decisions as judged: what may be applied, what was taken back, what waited, and what was read. */
type Judged = {
  readonly applied: SavedDecisions
  readonly notApplied: ReadonlyArray<StaleAccept>
  readonly decidedSince: ReadonlyArray<DecidedSince>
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
  readonly authors: Readonly<Record<string, string>>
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
  ...R.fromEntries(
    A.map(
      ReviewOutcome.literals,
      (outcome) => [`import.rows.${outcomeWord(outcome)}`, rowsWith(counts)(outcome)] as const
    )
  )
})

/** A confirmed review's rows on the metric, one count for each of the five outcome words. */
const countRows = (counts: Review["counts"]): Effect.Effect<void> =>
  Effect.forEach(
    ReviewOutcome.literals,
    (outcome) => Meter.put(importRows, { "import.row.outcome": outcomeWord(outcome) }, rowsWith(counts)(outcome)),
    { discard: true, concurrency: 1 }
  )

/** What a save sends: the rows it decides and clears, the revision each was made on, and the rows that waited. */
type SaveAsked = Pick<SaveRequest, "madeOn" | "set" | "clear"> & { readonly over: Over }

/** How many tries a save has left, what overtook the earlier ones, and what they answered. */
class DraftContention extends S.TaggedError<DraftContention, { readonly brand: unique symbol }>(
  $I.id("DraftContention")
)(
  "DraftContention",
  {},
  { description: "How many tries a save has left, what overtook the earlier ones, and what they answered." }
) {}

const contentionRetry = {
  schedule: Schedule.recurs(draftTries - 1),
  while: S.is(DraftContention)
}

// The reference of a failure on our side: the request's trace id, read from the span this runs in (Effect makes one
// for every request, exported or not). None where there is no span, or its id is not a trace id: none is made up.
const currentReference: Effect.Effect<O.Option<TraceId>> = Effect.currentParentSpan.pipe(
  Effect.map((span) => S.decodeOption(TraceId)(span.traceId)),
  Effect.orElseSucceed(O.none)
)

/** What a save answers: the revision it left, whether it changed anything, and the rows it did not apply. */
type Saved = {
  readonly revision: number
  readonly changed: boolean
  readonly notApplied: ReadonlyArray<StaleAccept>
  readonly decidedSince: ReadonlyArray<DecidedSince>
}

/** A request that names no row as waiting: a confirm. */
const noneWaited: Waited = { over: {}, clear: [], stored: noStoredDecisions, takenBack: [] }

/** Revision 0: the import as it was staged, before anybody acted on it. */
const stagedRevision = 0

/**
 * The latest revision a request names, of a row's `madeOn` and `also` (a confirm's `revision`, or `stagedRevision`
 * for a save, which names no revision of its own): none may be ahead of the draft's.
 */
const latestNamed: {
  (also: number): (madeOn: Readonly<Record<string, number>>) => number
  (madeOn: Readonly<Record<string, number>>, also: number): number
} = dual(2, (madeOn: Readonly<Record<string, number>>, also: number): number =>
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
      decisions: R.filter({ ...stored.decisions, ...unsaved.delta.set }, cleared),
      authors: R.filter({ ...stored.authors, ...R.map(changed, () => unsaved.author) }, cleared),
      deciders: R.filter({ ...stored.deciders, ...R.map(changed, () => unsaved.authorId) }, cleared),
      savedAt: R.filter(stored.savedAt, cleared),
      lastSavedBy: R.filter({ ...stored.lastSavedBy, ...R.map(unsaved.delta.set, () => unsaved.authorId) }, cleared),
      lastSavedOn: R.filter(stored.lastSavedOn, cleared),
      saves: stored.saves
    })
  }
)

/**
 * What each endpoint of the imports group does: staging, reading and confirming an import. The ports are resolved once,
 * when the group is built; an endpoint then needs only the actor.
 *
 * @category programs
 */
export const importsEndpoints = Effect.gen(function* () {
  const imports = yield* ImportStore
  const suggestionStore = yield* SuggestionStore
  // What asking for suggestions needs beyond the stores: resolved once, here, like the stores.
  const asking = yield* Effect.context<SuggestionStore | Answerer | ModelAllowance | SecureRandom.SecureRandom>().pipe(
    Effect.map(Context.pick(SuggestionStore, Answerer, ModelAllowance, SecureRandom.SecureRandom))
  )
  const random = yield* SecureRandom.SecureRandom
  // How a row becomes items: the screen's own `itemsOfRow`, so both review the same items.
  const itemsOf = yield* ItemsOfRow
  const stageUpload = yield* Effect.serviceOption(StageUpload)
  // Confirm, Take back, Remove and the reopen record their command in the catalog's model where the server runs one;
  // without one they write only what they write today.
  const commands = yield* Effect.serviceOption(ImportCommands)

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
    Cause.hasDies(cause) || O.exists(Cause.findErrorOption(cause), S.is(StorageUnavailable))
  /** Writes a failed write's audit line on its own; a line that cannot be written is logged at Warn and let go. */
  const sayFailed = (failure: {
    readonly actor: Member
    readonly kind: FailedKind
    readonly write: (line: Activity) => Effect.Effect<FailedWrite>
  }): Effect.Effect<void> =>
    Effect.flatMap(currentReference, (reference) =>
      auditLine(failure.actor, failedAction[failure.kind]).pipe(
        Effect.map((line) => Activity.make({ ...line, reference })),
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
      const typed = A.map(asked.questions, (question) => question.then)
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

  // The same, as a match asks it.
  const compareFor: {
    (draft: Draft, table: StagedTable): (actor: Member) => CompareAtMatch
    (actor: Member, draft: Draft, table: StagedTable): CompareAtMatch
  } = dual(
    3,
    (actor: Member, draft: Draft, table: StagedTable): CompareAtMatch =>
      (asked) =>
        compared(actor, draft, asked, table)
  )

  // The file's head as staged: its columns, with no row read.
  const headOf = Draft.stagedHead

  // A match's question to the review, held across the store's tries of the one match: an answer a later try gives only
  // because an item, a created row or a suggestion changed in between never adds a take-back (`answeredAcrossTries`).
  // Held while the tries are asked with the same columns, whatever revision each was asked at: a save on another row in
  // between keeps the earlier answers, and another person's match in between starts them afresh (`heldToTries`), so a
  // take-back a column causes is never held down; a row decided again in between is asked afresh. `head` is the file's,
  // which never changes.
  const heldAcrossTries: {
    (compare: CompareAtMatch): (head: StagedHead) => Effect.Effect<CompareAtMatch>
    (head: StagedHead, compare: CompareAtMatch): Effect.Effect<CompareAtMatch>
  } = dual(
    2,
    Effect.fnUntraced(function* (head: StagedHead, compare: CompareAtMatch): Effect.fn.Return<CompareAtMatch> {
      const earlier = yield* Ref.make<O.Option<HeldTries>>(O.none())
      const held: CompareAtMatch = Effect.fnUntraced(function* (asked): Effect.fn.Return<Compared, StorageUnavailable> {
        const answer = yield* compare(asked)
        const kept = heldToTries({
          earlier: yield* Ref.get(earlier),
          head,
          choices: asked.choices,
          moves: asked.moves,
          questions: asked.questions,
          changed: answer.changed
        })
        yield* Ref.set(earlier, O.some(kept.held))
        return Compared.make({ changed: kept.changed, read: answer.read })
      })
      return held
    })
  )

  // Decisions as they may be applied, judged against every column matched again since each row's revision; what was
  // taken back; the rows that waited and were decided otherwise since (`waited`, compared with the decisions stored);
  // and what the judgement read (`read`), which the save's and the confirm's write check are still so. The file's review
  // is read only when a Replace or a Keep-stored of the request's own rows rests on another column than the SKU's that
  // was matched again since; otherwise nothing was read. A row that waited is judged from what the matches recorded
  // they took back (`waited.takenBack`), never by the review, so a save costs the same however many decisions it names. `earlier` is what the earlier tries of the
  // same request answered: an answer is held to them while the columns they were asked with are the same, so an item
  // stocked or edited in between never adds a take-back, and a column matched in between starts them afresh
  // (`heldToTries`); `held` is what the next try is held to.
  const judged: {
    (
      draft: Draft,
      request: JudgedRequest,
      earlier: O.Option<HeldTries>,
      waited: Waited
    ): (actor: Member) => Effect.Effect<Judged, StorageUnavailable>
    (
      actor: Member,
      draft: Draft,
      request: JudgedRequest,
      earlier: O.Option<HeldTries>,
      waited: Waited
    ): Effect.Effect<Judged, StorageUnavailable>
  } = dual(
    5,
    Effect.fn("imports.judged")(function* (
      actor: Member,
      draft: Draft,
      request: JudgedRequest,
      earlier: O.Option<HeldTries>,
      waited: Waited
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
      const cleared = HashSet.fromIterable(waited.clear)
      const since = decidedSince({
        choices,
        moves,
        madeOn,
        over: waited.over,
        stored: waited.stored.decisions,
        savedAt: waited.stored.savedAt,
        deciders: waited.stored.deciders,
        lastSavedBy: waited.stored.lastSavedBy,
        lastSavedOn: waited.stored.lastSavedOn,
        sender: actor.id,
        takenBack: waited.takenBack,
        takenBackFrom: draft.takenBackFrom,
        left: (row) => (HashSet.has(cleared, row) ? O.none() : R.get(applied, row))
      })
      return { applied, notApplied, decidedSince: since, read: answer.read, held: tries.held }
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

  // A save judged against the draft's column choices and what its judgement read, and written only while both are
  // still so (the store checks them in the save's own write). A match, or a change to an item, created row or
  // suggestion the judgement read, in between makes the store refuse it: the import is read again and the save judged
  // against what it has now (held to what the earlier tries answered while the columns are the same; after a match,
  // afresh). A row that waited (`over`) is written only while what is stored of it is one of the decisions it names; the
  // rest are answered with what is stored (`decidedSince`), and the other rows are saved. What is stored is read after
  // the draft, and the save is written, and those rows named, only while the draft is still at the revision read: a
  // save, a match or a confirm in between makes it be compared again. A save with no such row has none of that. Each is
  // a person's press, so a few tries settle it; a save overtaken on every one of `draftTries` is answered as busy, in
  // words that say what kept changing, with nothing written. `latest` is the latest revision the request names.
  const saveChecked = Effect.fn("imports.saveChecked")(function* ({
    actor,
    id,
    payload,
    latest
  }: {
    readonly actor: Member
    readonly id: ImportId
    readonly payload: SaveAsked
    readonly latest: number
  }): Effect.fn.Return<Saved, AlreadyImported | ImportNotFound | RevisionAhead | DraftBusy | StorageUnavailable> {
    let overtaken: Overtaken = Overtaken.Nothing()
    let earlier: O.Option<HeldTries> = O.none()
    const attempt = Effect.gen(function* (): Effect.fn.Return<
      Saved,
      AlreadyImported | ImportNotFound | RevisionAhead | DraftContention | StorageUnavailable
    > {
      const draft = yield* find(actor, id)
      if (latest > draft.revision) return yield* ahead(draft)
      const waiting = !R.isEmptyRecord(payload.over)
      // With who decided each row, who last saved it and the revisions: a row that waited is judged by whose it is.
      const stored: StoredDecisions = waiting
        ? yield* imports.decisions(draft.id, actor.organizationId)
        : noStoredDecisions
      // What the matches recorded they took back, as stored with the draft read: the rows that waited are judged by it.
      const takenBack = waiting ? draft.takenBack : []
      // A decision made before a column it rests on was matched again is not applied; the rest of the row's decision is.
      const { applied, notApplied, decidedSince, read, held } = yield* judged(actor, draft, payload, earlier, {
        over: payload.over,
        clear: payload.clear,
        stored,
        takenBack
      })
      // A row decided otherwise since is not written at all: nothing of it was taken back by this save either.
      const notWritten = HashSet.fromIterable(A.map(decidedSince, (row) => row.rowId))
      const done = yield* imports.decide(
        draft,
        actor,
        DecisionDelta.make({
          set: R.filter(applied, (_decision, row) => !HashSet.has(notWritten, row)),
          clear: A.filter(payload.clear, (row) => !HashSet.has(notWritten, row))
        }),
        read,
        waiting ? O.some(ComparedAt.make({ revision: draft.revision, saves: stored.saves })) : O.none()
      )
      const contended = (overtook: (was: Overtaken) => Overtaken) => {
        earlier = held
        overtaken = overtook(overtaken)
        return Effect.fail(DraftContention.make({}))
      }
      return yield* Decided.match(done, {
        Saved: (saved) =>
          Effect.succeed({
            revision: saved.revision,
            changed: saved.changed,
            notApplied: A.filter(notApplied, (taken) => !HashSet.has(notWritten, taken.rowId)),
            decidedSince
          }),
        Closed: () => Effect.fail(closed(draft)),
        Rematched: () => contended(draftOvertook),
        Moved: () => contended(draftOvertook),
        ItemsChanged: () => contended(itemsOvertook)
      })
    })
    return yield* attempt.pipe(
      Effect.retry(contentionRetry),
      Effect.catchTag("DraftContention", () => Effect.fail(busy(overtaken)))
    )
  })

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
     * given what a refusal says when a stored item the review compares with changed since the screen's (`itemsChanged`).
     */
    readonly beforeWrite: (
      itemsChanged: ReturnType<typeof itemsChangedFailure>
    ) => Effect.Effect<void, ConfirmSendRefused>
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
        const madeOn = madeOnRead({ ...payload, over: {} })
        if (latestNamed(madeOn, payload.revision) > draft.revision) return yield* ahead(draft)
        // Somebody has changed the draft since the picture this confirm was made on: nothing is written, and the
        // person is shown the newer picture before they confirm. The store checks the same again inside its write.
        if (draft.revision !== payload.revision) return yield* moved(draft.revision)
        // A decision among the ones it carries, made before a column it rests on was matched again (an accept, an undone
        // fix, a Replace or Keep-stored, a keep-one-of-two), is about what the row no longer reads: confirming would
        // write another thing than the screen shows. Nothing is written.
        const {
          notApplied: stale,
          read,
          held
        } = yield* judged(actor, draft, { madeOn, set: payload.set }, earlier, noneWaited)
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
        yield* beforeWrite(itemsChangedFailure({ rows: current.rows, storedItems }))
        // Kept before it is sent: a write that dies leaves its line only while no confirm this request sent is stored.
        yield* Ref.update(tried, A.append(confirmId))
        const done = yield* imports.commit(
          ConfirmWrite.make({
            draft: draft.id,
            fileName: draft.fileName,
            confirm: confirmId,
            stamp,
            plan,
            itemIds,
            audit,
            expected: payload.revision,
            unsaved,
            read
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

  const openDraftTable = Effect.fn("imports.openDraftTable")(function* (
    id: ImportId
  ): Effect.fn.Return<
    { readonly actor: Member; readonly draft: Draft; readonly table: StagedTable },
    AlreadyImported | Forbidden | ImportNotFound | StorageUnavailable,
    CurrentActor
  > {
    const actor = yield* requireRole("editor")
    const draft = yield* find(actor, id)
    if (!DraftStatus.is.Open(draft.status)) return yield* closed(draft)
    const table = yield* imports.table(draft, actor.organizationId)
    return { actor, draft, table }
  })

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
    const begun = yield* imports.beginUpload(StagedHead.make(head), actor, key, { rowCount, chunkCount })
    return Result.map(begun, (id) => ({ id }))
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
    const head = yield* S.decodeEffect(StagedHeadJson)(upload.headJson).pipe(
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
    const table = StagedTable.make({ ...head, rows })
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

  const discardUpload = Effect.fn("imports.discardUpload")(function* ({
    params
  }: {
    readonly params: { readonly id: ImportId }
  }): Effect.fn.Return<UploadDiscard, Forbidden | StorageUnavailable, CurrentActor> {
    const actor = yield* requireRole("editor")
    const deleted = yield* imports.discardUpload(params.id, actor)
    return uploadDiscard(deleted)
  })

  const match = Effect.fn("imports.match")(function* ({
    params,
    payload
  }: {
    readonly params: { readonly id: ImportId }
    readonly payload: { readonly field: Field; readonly column: O.Option<number> }
  }): Effect.fn.Return<
    ImportView,
    AlreadyImported | ColumnNotFound | DraftBusy | Forbidden | ImportNotFound | StorageUnavailable,
    CurrentActor
  > {
    const { actor, draft, table } = yield* openDraftTable(params.id)
    const asked = payload.column
    const column = O.flatMap(asked, (index) => A.findFirst(table.columns, (candidate) => candidate.index === index))
    if (O.isSome(payload.column) && O.isNone(column)) {
      return yield* ColumnNotFound.make({ detail: failure.MissingColumn.make({ fileName: draft.fileName }) })
    }
    const before = yield* imports.choices(draft)
    // The same match again (a second press, a retry) is the same match: nothing is taken back, dropped or
    // written to the audit trail a second time.
    if (A.some(before, (choice) => choice.field === payload.field && sameColumn(choice.column, asked))) {
      return yield* viewOf(actor, draft)
    }
    // One write: the choice, stamped with the revision that write moves the draft to when the field reads another
    // column by it (a decision made on an earlier one was made before the match), and a move for every field that
    // reads another column (a pick of the column the field already reads moves nothing and takes nothing back); every
    // stored decision that rests on a column the match moved taken out (the review is asked which Replaces it changed), and
    // kept with the draft by field and kind for every screen to name; and the audit line, with what it took back
    // counted. Nothing can fall between them. The answer is the view, which names what this match took back.
    const label = fieldLabels[payload.field]
    const compare = yield* heldAcrossTries(StagedHead.make(table), compareFor(actor, draft, table))
    const saved = yield* imports.matchColumn(
      draft,
      actor,
      { field: payload.field, column: asked },
      O.match(column, {
        onNone: () => `${label}: no column, in ${draft.fileName}`,
        onSome: (found) => `${label} reads column ${found.letter} "${found.label}" in ${draft.fileName}`
      }),
      compare
    )
    if (ChoicesSaved.is.Closed(saved)) return yield* closed(draft)
    // The store does not say whether the import or what its review read kept changing: the words name both.
    if (ChoicesSaved.is.Busy(saved)) return yield* busy(Overtaken.Both())
    const after = yield* find(actor, draft.id)
    return yield* viewOf(actor, after)
  })

  type GetImport = {
    readonly params: { readonly id: ImportId }
    readonly query: { readonly row: ReadonlyArray<RowId> }
  }

  const readView = Effect.fn("imports.get")(function* ({
    params
  }: GetImport): Effect.fn.Return<ImportView, ImportNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* CurrentActor
    const draft = yield* find(actor, params.id)
    return yield* viewOf(actor, draft)
  })

  const readSparseView = Effect.fn("imports.get")(function* ({
    params,
    query
  }: GetImport): Effect.fn.Return<ImportView, DraftBusy | ImportNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* CurrentActor
    // Choices and decisions are separate reads. Only return the details if the draft stayed at this revision.
    const attempt = Effect.fnUntraced(function* (): Effect.fn.Return<
      ImportView,
      DraftContention | ImportNotFound | StorageUnavailable
    > {
      const draft = yield* find(actor, params.id)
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
    const fact = ActivityFact.cases.Downloaded.make({
      ...stampFor(reader.reader.tag),
      importId: draft.id,
      revision: draft.revision,
      fileName: draft.fileName,
      rows: rows.length,
      csvHash: SourceHash.make(hex)
    })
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

  const past = Effect.fn("imports.past")(function* (): Effect.fn.Return<PastImports, StorageUnavailable, CurrentActor> {
    const actor = yield* CurrentActor
    const { imports: listed, total } = yield* imports.listPast(
      PastImportListQuery.make({
        organizationId: actor.organizationId,
        limit: O.some(pastImportsShown)
      })
    )
    return PastImports.make({ imports: listed, older: Math.max(0, total - listed.length) })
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

  const changes = Effect.fn("imports.changes")(function* (): Effect.fn.Return<
    ReadonlyArray<ChangeRecord>,
    StorageUnavailable,
    CurrentActor
  > {
    const actor = yield* CurrentActor
    return yield* imports.changes(actor.organizationId)
  })

  // Asks for suggestions where the rules have none. It stores proposals only: no decision and no item changes,
  // and the review the person sees next shows each one waiting on its row.
  const suggest = Effect.fn("imports.suggest")(function* ({
    params
  }: {
    readonly params: { readonly id: ImportId }
  }): Effect.fn.Return<
    SuggestOutcome,
    AlreadyImported | Forbidden | ImportNotFound | StorageUnavailable,
    CurrentActor
  > {
    const { actor, draft, table } = yield* openDraftTable(params.id)
    const { current, suggestions } = yield* reviewOf(actor, draft, table, O.none())
    const done = yield* suggestFor({
      importId: draft.id,
      fileName: draft.fileName,
      source: { table, review: current, suggestions }
    }).pipe(Effect.provideContext(asking))
    // Recorded in the catalog's model where the server runs one, once the suggestions and their line are stored, under
    // the line's id; without a model, or with nothing proposed, the request writes only what it writes today.
    if (O.isSome(commands) && O.isSome(done.audited)) {
      yield* commands.value.recordSuggestion({ importId: draft.id, commandId: done.audited.value })
    }
    const saved = yield* suggestionStore.list(draft.id, actor.organizationId)
    const byId = R.fromEntries(A.map(saved, (suggestion) => [suggestion.id, suggestion]))
    return SuggestOutcome.make({
      made: A.filterMap(
        done.made,
        Filter.fromPredicateOption((suggestion) => R.get(byId, suggestion.id))
      ),
      suggestions: saved,
      answeredBy: done.answeredBy,
      lines: done.lines
    })
  })
  const decide = Effect.fn("imports.decide")(function* ({
    params,
    payload
  }: {
    readonly params: { readonly id: ImportId }
    readonly payload: SaveRequest
  }): Effect.fn.Return<
    Saved,
    AlreadyImported | DraftBusy | Forbidden | ImportNotFound | RevisionAhead | StorageUnavailable,
    CurrentActor
  > {
    const actor = yield* requireRole("editor")
    const { set, clear } = payload
    const over = overOfSave(payload)
    const madeOn = madeOnRead({ madeOn: payload.madeOn, set, over })
    return yield* saveChecked({
      actor,
      id: params.id,
      payload: { madeOn, over, set, clear },
      latest: latestNamed(madeOn, stagedRevision)
    })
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
    | DraftBusy
    | DraftMoved
    | Forbidden
    | ImportNotFound
    | RevisionAhead
    | StorageUnavailable,
    CurrentActor | ReaderLocale
  > {
    const actor = yield* requireRole("editor")
    const stamp = stampFor((yield* ReaderLocale).reader.tag)
    const tried = yield* Ref.make<ReadonlyArray<ConfirmId>>([])
    // The line carries the press's id as its own, so a later press can know this one failed and nothing of it was
    // written.
    const failedConfirm = (line: Activity): Effect.Effect<FailedWrite> =>
      Effect.map(Ref.get(tried), (confirms) =>
        FailedWrite.cases.Confirm.make({
          draft: params.id,
          confirms,
          line: Activity.make({ ...line, id: ActivityId.make(payload.commandId) })
        })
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
          beforeWrite: () => Effect.void
        })
        const after = yield* find(actor, draft.id)
        return yield* viewOf(actor, after)
      }
      const model = commands.value
      const sent = (draft: Draft) => (itemsChanged: ReturnType<typeof itemsChangedFailure>) =>
        model.confirm(press).pipe(
          // A refusal of the confirm by the catalog's model, in today's words: a screen behind the import's last
          // change, or shown something else than the confirm would now do, reads the import again (`DraftMoved`); rows
          // not caught up in time are said as a busy import. Nothing was written. Every refusal is named, so a new one
          // is a type error here.
          Effect.catchTags({
            ImportNotFound: () =>
              Effect.logWarning(
                "The catalog's model has no record of the import, so its confirm is written as before"
              ).pipe(Effect.annotateLogs({ "import.id": draft.id, "domain.correlation_id": payload.commandId })),
            NotPermitted: () => Effect.fail(notPermitted(actor)),
            // Another press's confirm stands in the model, and its write is not known to have failed (two tabs pressed
            // at once): this press is answered as already imported, and D1 writes only the press the model took. A
            // standing confirm of this press's own, or one whose write failed, is not refused
            // (`ImportCommands.confirm`).
            NotOpen: () => Effect.fail(closed(draft)),
            ConfirmStillSaving: () => Effect.fail(busy(Overtaken.Draft())),
            StillBeingTakenBack: () => Effect.fail(DraftBusy.make({ detail: failure.Retry.make({}) })),
            ConfirmPlanExpired: () => Effect.fail(moved(draft.revision)),
            // The import is at the revision the screen showed (checked before this is sent), so what changed is a
            // stored item it compares with: the refusal names what the server knows of it.
            NotWhatWasShown: () =>
              Effect.fail(
                O.match(itemsChanged, {
                  onNone: () => moved(draft.revision),
                  onSome: (detail) => DraftMoved.make({ detail, revision: draft.revision })
                })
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
          Effect.flatMap(Ref.get(tried), (confirms) =>
            A.isReadonlyArrayNonEmpty(confirms) && (S.is(DraftMoved)(refused) || S.is(DraftBusy)(refused))
              ? sayFailed({ actor, kind: "Confirm", write: failedConfirm })
              : Effect.void
          )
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
    return yield* Effect.gen(function* () {
      const draft = yield* find(actor, params.id)
      // Everything in force, as D1 holds it: a take-back is of every confirm still standing.
      const standing = yield* imports.takeBackState(draft.id, actor.organizationId)
      // Nothing stands to take back (a second press): nothing is written, and the import is answered as it is.
      if (A.isReadonlyArrayEmpty(standing.confirms)) return yield* viewOf(actor, draft)
      if (O.isSome(commands)) {
        const counts = yield* imports.takeBackCounts(draft.id, actor.organizationId)
        // BRIDGE (host-18): the model counts only the decisions it recorded, and today's screen saves its decisions
        // past it, so it can hold less in force than D1 does. Where it says nothing stands, or fewer items than D1
        // keeps, while D1 has confirms in force, D1's take-back is written as today, and the difference is logged.
        yield* commands.value
          .takeBack({ importId: draft.id, commandId: payload.commandId, seen: payload.seen, counts })
          .pipe(
            Effect.catchTags({
              // Logged with both counts where it was sent; D1's take-back goes ahead.
              NotImported: () => Effect.void,
              MoreKeptThanInForce: () => Effect.void,
              // An import the model has no record of is taken back as before, and logged.
              ImportNotFound: () =>
                Effect.logWarning(
                  "The catalog's model has no record of the import, so its take-back is written as before"
                ).pipe(Effect.annotateLogs({ "import.id": draft.id, "domain.correlation_id": payload.commandId })),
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
      }
      const audit = yield* auditLine(actor, "TookBackAnImport")
      yield* imports.takeBack(
        TakeBackWrite.make({ draft: draft.id, fileName: draft.fileName, takeBack, confirms: standing.confirms, audit })
      )
      const after = yield* find(actor, draft.id)
      return yield* viewOf(actor, after)
    }).pipe(
      saidWhenDies({
        actor,
        kind: "TakeBack",
        write: (line) => Effect.succeed(FailedWrite.cases.TakeBack.make({ draft: params.id, takeBack, line }))
      })
    )
  })
  const reopen = Effect.fn("imports.reopen")(function* ({
    params
  }: {
    readonly params: { readonly id: ImportId }
  }): Effect.fn.Return<ImportView, DraftBusy | Forbidden | ImportNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* requireRole("editor")
    const draft = yield* find(actor, params.id)
    if (!DraftStatus.is.Open(draft.status)) {
      if (O.isSome(commands)) {
        // Recorded in the catalog's model first, whose rows write the audit line; an import it holds open already is
        // reopened here as well, with no second line.
        const commandId = yield* random.uuidV4()
        const recorded = yield* commands.value.reopen({ importId: draft.id, commandId }).pipe(
          Effect.as(true),
          Effect.catchTags({
            ItemsStillBeingWritten: () => Effect.fail(DraftBusy.make({ detail: failure.Retry.make({}) })),
            // The words name what is still running and the one thing to do.
            StillBeingTakenBack: () => Effect.fail(DraftBusy.make({ detail: failure.StillTakingBack.make({}) })),
            NotClosed: () => Effect.succeed(true),
            NotPermitted: () => Effect.fail(notPermitted(actor)),
            // An import the model has no record of is reopened as before, with its audit line, and logged.
            ImportNotFound: () =>
              Effect.as(
                Effect.logWarning(
                  "The catalog's model has no record of the import, so its reopen is written as before"
                ).pipe(Effect.annotateLogs({ "import.id": draft.id, "domain.correlation_id": commandId })),
                false
              ),
            ReviewMovedOn: () =>
              Effect.die(Invariant.make({ message: "The import moved on while it was being reopened" }))
          })
        )
        yield* imports.reopen(draft, actor, { audit: !recorded })
      } else {
        yield* imports.reopen(draft, actor, { audit: true })
      }
    }
    const after = yield* find(actor, draft.id)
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
    const draft = yield* find(actor, params.id)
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
    match,
    get,
    table,
    open,
    past,
    confirmed,
    changes,
    suggest,
    decide,
    commit,
    takeBack,
    reopen,
    remove
  }
})
