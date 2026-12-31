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
import * as Digest from "effect/crypto/Digest"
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
  RemoveRequest,
  ReviewDownloadRequest,
  TakeBackRequest
} from "@inventory/catalog-contract/Import/Press.payload"
import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { stampFor } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ImportPlace } from "@inventory/catalog-contract/Import/values/ImportPlace.value"
import { ImportStatus } from "@inventory/catalog-contract/Import/values/ImportStatus.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { OpenImportLine } from "@inventory/catalog-contract/Import/values/OpenImportLine.value"
import type { PastImport } from "@inventory/catalog-contract/Import/values/PastImport.value"
import { PressStanding } from "@inventory/catalog-contract/Import/values/PressStanding.value"
import { ReviewFailure } from "@inventory/catalog-contract/Import/values/ReviewFailure.value"
import { ReviewOutcome } from "@inventory/catalog-contract/Import/values/ReviewOutcome.value"
import type { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowOutcome, sayOutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { UploadDiscard } from "@inventory/catalog-contract/Staging/Upload.payload"
import { UploadChunk, UploadStart, uploadDiscard } from "@inventory/catalog-contract/Staging/Upload.payload"
import { AttemptAnswer, UploadStanding } from "@inventory/catalog-contract/Staging/UploadAttempt.read"
import type { UploadKeyReused } from "@inventory/catalog-contract/Staging/UploadAttempt.rejection"
import { uploadStartDigest } from "@inventory/catalog-contract/Staging/UploadStartDigest.rules"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { StagedHeadJson } from "@inventory/catalog-contract/Staging/values/StagedHeadJson.value"
import type { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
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

import { itemsChangedFailure, storedSinceFailure } from "../Confirm/ConfirmChanged.rules.ts"
import { ConfirmHeld } from "../Confirm/values/ConfirmHeld.value.ts"
import { UploadAttempts } from "../Delivery/UploadAttempts.port.ts"
import { UploadAttempt } from "../Delivery/values/UploadAttempt.value.ts"
import { ImportResultStore } from "../Draft/ImportResultStore.port.ts"
import { takeBackUnderWay, toldHistoryOf } from "../Draft/StoredHistory.rules.ts"
import { StoredEvent } from "../Draft/values/StoredEvent.value.ts"
import type { WrittenResult } from "../Draft/values/StoredResult.value.ts"
import { FixedCounts, StoredResult } from "../Draft/values/StoredResult.value.ts"
import { ItemsOfRow } from "../Review/ItemsOfRow.reference.ts"
import { notImportedCsv } from "../Review/NotImported.rules.ts"
import type { Review } from "../Review/Review.rules.ts"
import { carryDecisions, noHistory, review, ruleFixes } from "../Review/Review.rules.ts"
import { stagingProblem } from "../Staging/Staging.rules.ts"
import { chunkProblem } from "../Staging/Upload.rules.ts"
import { SuggestionStore } from "../Suggestion/SuggestionStore.port.ts"
import { UploadCommands } from "../Upload/UploadCommands.port.ts"
import { $I } from "../internal/identity.ts"
import { splitPartOf } from "../values/SplitPart.value.ts"
import { importRows } from "./Import.metrics.ts"
import type { ImportCommandsShape } from "./ImportCommands.port.ts"
import { ImportCommands } from "./ImportCommands.port.ts"
import { ImportStore, draftTries } from "./ImportStore.port.ts"
import { StageUpload } from "./StageUpload.port.ts"
import { TakeBackPreviewStore } from "./TakeBackPreviewStore.port.ts"
import { Draft } from "./values/Draft.value.ts"
import { DraftStatus } from "./values/DraftStatus.value.ts"
import { FailedKind, failedAction } from "./values/FailedKind.value.ts"
import { FailedWrite } from "./values/FailedWrite.value.ts"
import { ImportListQuery } from "./values/ImportListQuery.value.ts"
import type { OpenDraft } from "./values/OpenDraft.value.ts"
import { outcomeWord } from "./values/OutcomeWord.value.ts"
import { PastImportListQuery } from "./values/PastImportListQuery.value.ts"
import { StoredTakeBackPreview } from "./values/StoredTakeBackPreview.value.ts"
import { TakeBackCounts } from "./values/TakeBackCounts.value.ts"
import { TakeBackPreviewRead } from "./values/TakeBackPreviewRead.value.ts"
import type { Upload } from "./values/Upload.value.ts"

/** How a confirm's send to the catalog's model is refused, in today's words: before anything is written. */
type ConfirmSendRefused = AlreadyImported | DraftBusy | DraftMoved | Forbidden | ImportNotFound | StorageUnavailable

/** One press of Confirm or Take back: who pressed it, on which import, and the id it is known by. */
type Press = {
  readonly actor: Member
  readonly id: ImportId
  readonly commandId: ConfirmId
  readonly kind: FailedKind
}

/** Sends a press's command, noting that it left, so a failure afterwards is known from one before. */
type Sending = <A, E>(send: Effect.Effect<A, E>) => Effect.Effect<A, E>

const failure = ReviewFailure.cases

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

/** What an import that is open again says its rules fixed: nothing is confirmed now. */
const noneFixed = FixedCounts.make({ rows: 0, cells: 0 })

/** A confirm's result as the Result step reads it: its rows, counted by what became of them. */
const resultOf = ({
  fixed,
  importedAt,
  importedBy,
  outcomes
}: Pick<WrittenResult, "fixed" | "importedAt" | "importedBy" | "outcomes">): O.Option.Value<ImportView["result"]> => ({
  importedBy,
  importedAt,
  created: A.countBy(outcomes, RowOutcome.guards.Created),
  updated: A.countBy(outcomes, RowOutcome.guards.Updated),
  already: A.countBy(outcomes, RowOutcome.guards.Already),
  notImported: A.countBy(outcomes, RowOutcome.guards.NotImported),
  takenBack: A.countBy(outcomes, RowOutcome.guards.TakenBack),
  fixed,
  rows: outcomes
})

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

/** A confirmed review's rows on the metric, by the five outcome words: they add up to the rows in the file. */
const countRows = (counts: Review["counts"]): Effect.Effect<void> => {
  const written = rowsWith(counts)
  return Effect.forEach(
    ReviewOutcome.literals,
    (outcome) => Meter.put(importRows, { "import.row.outcome": outcomeWord(outcome) }, written(outcome)),
    { discard: true, concurrency: 1 }
  )
}

/** What a take-back sends as kept where no confirm of the import is stored: the model says there is nothing to take. */
const nothingKept = TakeBackCounts.make({ kept: 0, keptReplaced: 0 })

/**
 * The import as a press the model took leaves it, where the stored rows have not come to that press yet: they are still
 * at the change the press had seen. Rows that moved past it are answered as they are, whatever happened since.
 */
const asPressed = ({
  draft,
  kind,
  seen
}: {
  readonly draft: Draft
  readonly kind: FailedKind
  readonly seen: number
}): Draft => {
  if (draft.change > seen) return draft
  return FailedKind.match(kind, {
    Confirm: () =>
      DraftStatus.is.Open(draft.status)
        ? Struct.assign(draft, { status: DraftStatus.Enum.Imported, confirmed: O.none() })
        : draft,
    // An import taken back while it is open again stays open.
    TakeBack: () =>
      DraftStatus.is.Imported(draft.status) ? Struct.assign(draft, { status: DraftStatus.Enum.TakenBack }) : draft
  })
}

/**
 * Whether an import on which a press of Take back did nothing had been taken back, and not only opened again: the model
 * answers both the same way. Rows that still read confirmed are behind the model.
 */
const takenBackBefore = (view: ImportView): boolean =>
  !ImportStatus.is.Open(view.status) || O.exists(A.last(view.history), ImportEvent.guards.TakenBack)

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
 * What each endpoint of the imports group does: staging, reading, suggesting for, confirming, taking back, reopening and
 * removing an import, and its downloads. The ports are resolved once, when the group is built; an endpoint then needs
 * only the actor, and the download and review-download endpoints also the reader's locale.
 *
 * @category programs
 */
export const importsEndpoints = Effect.gen(function* () {
  const imports = yield* ImportStore
  const suggestionStore = yield* SuggestionStore
  const random = yield* SecureRandom.SecureRandom
  // How a row becomes items: the screen's own `itemsOfRow`, so both review the same items.
  const itemsOf = yield* ItemsOfRow
  // An upload becomes an import through the catalog's model, whose projection writes the draft.
  const stageUpload = yield* StageUpload
  // Confirm, Take back, Remove and the reopen are commands of the catalog's model, whose projections write the rows.
  const commands = yield* ImportCommands
  // An upload's beginning and its cancelling are recorded in the catalog's model first.
  const uploads = yield* UploadCommands
  // Which upload a person's key belongs to, kept after the upload has ended.
  const attempts = yield* UploadAttempts
  const digests = yield* Digest.Digest
  // What a take-back would do now is read from the model's rows.
  const previews = yield* TakeBackPreviewStore
  // The rows the Result step lists: the download is made from the same ones.
  const results = yield* ImportResultStore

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
  // person and their colleagues see in Activity that it was tried and that nothing changed. Only a press the model is
  // known not to hold leaves it: one that failed before it was sent (`pressed`).
  // Failing on our side is a defect, or the records not being reached (`StorageUnavailable`), which was a defect until
  // it was typed: the other typed failures are refusals the person reads (not allowed, the import gone or no longer
  // open, busy, a row the review refused, a draft moved on) and leave nothing, and an interrupt is not a failure. The
  // line is written on its own, and the store writes it only while nothing the press sent is stored: a press can land
  // though its answer was lost. The failure goes on to the person and to the log as it
  // was: the line never replaces it, and a line that cannot be written is logged at Warn and let go. It carries the
  // press's id as its own, so a later press can know this one failed and nothing of it was written.
  const failedOnOurSide = <E>(cause: Cause.Cause<E>): boolean =>
    Cause.hasDies(cause) || cause.pipe(Cause.findErrorOption, O.exists(StorageUnavailable.is))
  /** Writes a failed press's audit line on its own; a line that cannot be written is logged at Warn and let go. */
  const sayFailed = Effect.fnUntraced(
    function* (failed: Press): Effect.fn.Return<void, StorageUnavailable> {
      const reference = yield* currentReference
      const audit = yield* auditLine(failed.actor, failedAction[failed.kind])
      const line = Activity.make(Struct.assign(audit, { id: ActivityId.make(failed.commandId), reference }))
      const written = yield* imports.failed(
        FailedKind.match(failed.kind, {
          Confirm: (): FailedWrite =>
            FailedWrite.cases.Confirm.make({ draft: failed.id, confirms: [failed.commandId], line }),
          TakeBack: () => FailedWrite.cases.TakeBack.make({ draft: failed.id, takeBack: failed.commandId, line })
        })
      )
      if (!written)
        return yield* Effect.logDebug("A write died after it was stored, or its import is gone: no failure line")
      const message: string = activityActionWord(failedAction[failed.kind])
      const said = Effect.logInfo(message)
      yield* O.match(reference, {
        onNone: () => said,
        onSome: (id) => said.pipe(Effect.annotateLogs("reference", id))
      })
    },
    Effect.ignoreCause({ log: "Warn", message: "The audit line of a failed write could not be written" })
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
            takenKeys: [],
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

  // The rows whose items the import created and still has. They are read from the items, not from the last confirm's
  // outcomes, which say "already there" of an item an earlier confirm created.
  const createdStill = Effect.fnUntraced(function* ({
    actor,
    draft
  }: {
    readonly actor: Member
    readonly draft: Draft
  }): Effect.fn.Return<ReadonlyArray<CreatedFrom>, StorageUnavailable> {
    const rows = yield* imports.createdRows(draft.id, actor.organizationId)
    return A.map(rows, createdFrom)
  })

  // The import's last confirm once it is written, where it is the one the person pressed: none while the stored rows
  // still hold an earlier one, or the last one with its items being written, which the page says as being written. The
  // confirm the model names as in force can be ahead of the rows. It names none once the import was taken back, and the
  // last confirm was then written whole.
  const writtenResult = Effect.fn("imports.writtenResult")(function* <E>({
    actor,
    draft,
    inForce
  }: {
    readonly actor: Member
    readonly draft: Draft
    readonly inForce: Effect.Effect<O.Option<string>, E>
  }): Effect.fn.Return<O.Option<WrittenResult>, E | StorageUnavailable> {
    if (O.isNone(draft.confirmed)) return O.none()
    const latest = yield* results.latest({ importId: draft.id, organizationId: actor.organizationId })
    if (!StoredResult.guards.Written(latest)) return O.none()
    if (DraftStatus.is.TakenBack(draft.status)) return O.some(latest)
    const named = yield* inForce
    return O.isNone(named) || named.value === latest.confirm ? O.some(latest) : O.none()
  })

  // The result a view shows. An import that is open again keeps who confirmed it and when, and says nothing of the rows:
  // none is confirmed now. A model that cannot be read leaves the stored rows to answer, so the import still opens.
  const resultShown = Effect.fnUntraced(function* ({
    actor,
    draft
  }: {
    readonly actor: Member
    readonly draft: Draft
  }): Effect.fn.Return<ImportView["result"], StorageUnavailable> {
    if (DraftStatus.is.Open(draft.status)) {
      return O.map(draft.confirmed, ({ at, by }) =>
        resultOf({ importedBy: by, importedAt: at, outcomes: [], fixed: noneFixed })
      )
    }
    const written = yield* writtenResult({
      actor,
      draft,
      inForce: commands.confirmInForce({ importId: draft.id }).pipe(Effect.orElseSucceed(() => O.none<string>()))
    })
    return O.map(written, resultOf)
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
    const events = yield* results.history({ importId: draft.id, organizationId: actor.organizationId })
    const result = yield* resultShown({ actor, draft })
    const created = yield* createdStill({ actor, draft })
    const { storedItems, decisions, current, choices, createdRows, createdIds, suggestions } = yield* reviewOf(
      actor,
      draft,
      table,
      created
    )
    const preview = yield* previews.preview(draft.id, actor.organizationId)
    // The press of a take-back leaves nothing in force to take back, though its items go one by one after it.
    const inForce = StoredTakeBackPreview.match(preview, {
      NotConfirmed: TakeBackPreviewRead.nothing,
      StillWriting: ({ preview: listed }) => TakeBackPreviewRead.make(listed),
      Counted: ({ preview: counted }) => TakeBackPreviewRead.make(counted)
    })
    const takeBack = TakeBackPreviewRead.toState(takeBackUnderWay(events) ? TakeBackPreviewRead.nothing() : inForce)
    // What matches took back is named only while the import is open: once confirmed there is nothing left to decide.
    const takenBack = DraftStatus.is.Open(draft.status) ? draft.takenBack : []
    // What a press names when the server can read the model's picture of the import.
    const press = yield* commands.press({ importId: draft.id, actor })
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
      result,
      history: toldHistoryOf(events),
      takeBack,
      takenBack,
      press
    })
  })

  const viewOf: {
    (draft: Draft): (actor: Member) => Effect.Effect<ImportView, StorageUnavailable>
    (actor: Member, draft: Draft): Effect.Effect<ImportView, StorageUnavailable>
  } = dual(2, (actor: Member, draft: Draft) => reviewView({ actor, draft, requested: [] }))

  // An import the app holds: a draft that was staged through the catalog's model and that the model still holds. One
  // the model has no record of, staged before it or before a restart of a server that keeps its models in memory, is
  // gone from the app, whatever is still stored of it.
  // decision: 2026-12-25-imports-the-model-has-no-record-of-are-retired
  const findHeld: {
    (id: string): (actor: Member) => Effect.Effect<O.Option<Draft>, StorageUnavailable>
    (actor: Member, id: string): Effect.Effect<O.Option<Draft>, StorageUnavailable>
  } = dual(
    2,
    Effect.fnUntraced(function* (actor: Member, id: string): Effect.fn.Return<O.Option<Draft>, StorageUnavailable> {
      const draft = yield* imports.find(id, actor.organizationId)
      if (O.isNone(draft)) return draft
      const known = draft.value.modelStaged && (yield* commands.known({ importId: draft.value.id }))
      return known ? draft : O.none()
    })
  )

  const missing = (actor: Member) =>
    ImportNotFound.make({ detail: failure.MissingImport.make({}), organizationId: actor.organizationId })

  const find: {
    (id: string): (actor: Member) => Effect.Effect<Draft, ImportNotFound | StorageUnavailable>
    (actor: Member, id: string): Effect.Effect<Draft, ImportNotFound | StorageUnavailable>
  } = dual(
    2,
    Effect.fn("imports.find")(function* (
      actor: Member,
      id: string
    ): Effect.fn.Return<Draft, ImportNotFound | StorageUnavailable> {
      const draft = yield* findHeld(actor, id)
      return O.isSome(draft) ? draft.value : yield* missing(actor)
    })
  )

  // The model takes a confirm in one step and its rows are written after. Until they are, the draft here can still read
  // open: it is answered as imported and with no result, which the page says as being written, and it is never shown to
  // be reviewed again. Where a press waits and the model cannot be read, nobody knows which of the two it is: the
  // request fails, to be tried again, and the draft is not answered as open. A reopened draft still carries the stamp of
  // the confirm before, which is not this one's.
  const heldOf = ({
    actor,
    draft
  }: {
    readonly actor: Member
    readonly draft: Draft
  }): Effect.Effect<ConfirmHeld, StorageUnavailable> =>
    DraftStatus.is.Open(draft.status)
      ? commands.heldConfirm({ change: draft.change, importId: draft.id, organizationId: actor.organizationId })
      : Effect.succeed(ConfirmHeld.cases.NotHeld.make({}))
  const heldAs = ({ draft, held }: { readonly draft: Draft; readonly held: ConfirmHeld }): Draft =>
    ConfirmHeld.guards.Writing(held)
      ? Struct.assign(draft, { status: DraftStatus.Enum.Imported, confirmed: O.none() })
      : draft
  const asItStands: {
    (draft: Draft): (actor: Member) => Effect.Effect<Draft, StorageUnavailable>
    (actor: Member, draft: Draft): Effect.Effect<Draft, StorageUnavailable>
  } = dual(2, (actor: Member, draft: Draft): Effect.Effect<Draft, StorageUnavailable> =>
    Effect.map(heldOf({ actor, draft }), (held) => heldAs({ draft, held }))
  )

  // The confirm's command, with each of its refusals in the person's words. Nothing is written where it is refused.
  // Every refusal is named, so a new one is a type error here.
  const confirmSent = ({
    actor,
    draft,
    itemsChanged,
    payload
  }: {
    readonly actor: Member
    readonly draft: Draft
    readonly itemsChanged: Effect.Effect<O.Option<DraftMoved["detail"]>>
    readonly payload: ConfirmRequest
  }): Effect.Effect<void, ConfirmSendRefused> =>
    commands
      .confirm({ importId: draft.id, actor, commandId: payload.commandId, seen: payload.seen, shown: payload.shown })
      .pipe(
        Effect.asVoid,
        Effect.catchTags({
          ImportNotFound: () => unrecorded({ actor, draft, commandId: payload.commandId }),
          NotPermitted: () => Effect.fail(notPermitted(actor)),
          // Another press's confirm stands in the model (two tabs pressed at once): this press is answered as already
          // imported. A standing confirm of this press's own is not refused (`ImportCommands.confirm`).
          NotOpen: () => Effect.fail(closed(draft)),
          ...pendingWrites,
          StillBeingTakenBack: () => Effect.fail(DraftBusy.make({ detail: failure.Retry.make({}) })),
          ConfirmPlanExpired: () => Effect.fail(moved(draft)),
          // The screen had read the import's last change (`ReviewMovedOn` otherwise). The refusal names the stored item
          // that changed where the server knows one, and otherwise says only that the review comes out differently.
          NotWhatWasShown: () =>
            itemsChanged.pipe(
              Effect.map(
                O.match({
                  onNone: () => DraftMoved.make({ detail: failure.ChangedStored.make({}), change: draft.change }),
                  onSome: (detail) => DraftMoved.make({ detail, change: draft.change })
                })
              ),
              Effect.flatMap(Effect.fail)
            ),
          PlanBehind: ({ last }) => Effect.fail(moved({ change: Math.max(last, draft.change) })),
          ReviewMovedOn: ({ last }) => Effect.fail(moved(placeMovedOn({ draft, seen: payload.seen, last })))
        })
      )

  // One confirm: the import as stored, reviewed here and then sent. Whether the screen the person pressed on had read the
  // import's last change, and showed what the confirm would now do, is the model's to judge from the press. A stored item
  // can still be edited after the model took the press: the item keeps that edit and its row is left out and says so.
  // decision: 2026-11-30-keep-the-edit-when-an-item-changed-after-confirm
  const confirmChecked = Effect.fn("imports.confirmChecked")(
    function* ({
      actor,
      id,
      payload,
      sent
    }: {
      readonly actor: Member
      readonly id: ImportId
      readonly payload: ConfirmRequest
      readonly sent: Sending
    }): Effect.fn.Return<void, ConfirmSendRefused> {
      const found = yield* find(actor, id)
      const draft = yield* asItStands(actor, found)
      yield* Span.note({ "import.change": draft.change })
      if (!DraftStatus.is.Open(draft.status)) return yield* closed(draft)
      const table = yield* imports.table(draft, actor.organizationId)
      const created = yield* createdStill({ actor, draft })
      const reviewed = yield* reviewOf(actor, draft, table, created)
      const { current, storedItems } = reviewed
      yield* Span.note(rowCounts(current.counts))
      // Worked out only for a refused press: an item another import stored since is named first, being proved.
      const itemsChanged = storedSinceFailure({
        compared: reviewed.compared,
        rows: current.rows,
        shown: payload.shown,
        stagedAt: draft.createdAt,
        rowsWith: (items) =>
          review({
            formatters: englishReviewFormatters,
            table,
            choices: reviewed.choices,
            decisions: reviewed.decisions,
            storedItems: A.map(items, fieldsOf),
            takenKeys: [],
            createdIds: reviewed.createdIds,
            itemsOf,
            suggestions: reviewed.suggestions
          }).rows
      }).pipe(Effect.map(O.orElse(() => itemsChangedFailure({ rows: current.rows, storedItems }))))
      yield* sent(confirmSent({ actor, draft, itemsChanged, payload }))
      // Counted once the model took the press: a refused one counts nothing.
      yield* countRows(current.counts)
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
      change: place.change
    })

  // Where an import is once the model refused a press as behind it (`ReviewMovedOn`): the change the model names. It is
  // never one the press had already named, whatever the stored rows have caught up with, so the screen waits for a
  // newer picture than the one it was refused on.
  const placeMovedOn = (input: {
    readonly draft: Draft
    readonly seen: number
    readonly last: number
  }): ImportPlace.Encoded => ({
    change: Math.max(input.last, input.draft.change, input.seen + 1)
  })

  // The model answers that it has no import of that id: it was removed since it was read, or the model no longer counts
  // the person as a member, for whom it is not there. Nobody can judge the press, so nothing is written.
  const unrecorded = Effect.fnUntraced(function* ({
    actor,
    draft,
    commandId
  }: {
    readonly actor: Member
    readonly draft: Draft
    readonly commandId: string
  }): Effect.fn.Return<never, ImportNotFound> {
    yield* Effect.logWarning(
      "The catalog's model has no record of the import, or it was removed, so its press was refused"
    ).pipe(Effect.annotateLogs({ "import.id": draft.id, "domain.correlation_id": commandId }))
    return yield* missing(actor)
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
  const keptUnfinished = (draft: Draft) =>
    ImportKept.make({ detail: failure.KeptUnfinished.make({ fileName: draft.fileName }) })
  const keptDuringTakeBack = ImportKept.make({ detail: failure.KeptDuringTakeBack.make({}) })

  /**
   * Deletes the row a begin stored after its upload had ended. A finished upload keeps a row that holds pieces: they
   * are the import's rows, until the draft's projection has moved them.
   */
  const dropLateRow = Effect.fnUntraced(function* (ended: {
    readonly id: ImportId
    readonly stands: UploadStanding
    readonly actor: Member
  }): Effect.fn.Return<void, StorageUnavailable> {
    const { id, stands, actor } = ended
    if (UploadStanding.is.Uploading(stands)) return
    const found = yield* imports.findUpload(id, actor)
    if (O.isNone(found)) return
    const pieces = yield* imports.uploadChunks(found.value, actor)
    if (UploadStanding.is.Finished(stands) && A.isReadonlyArrayNonEmpty(pieces)) return
    yield* imports.discardUpload(id, actor)
  })

  const beginUpload = Effect.fn("imports.beginUpload")(function* ({
    payload
  }: {
    readonly payload: UploadStart
  }): Effect.fn.Return<
    Result.Result<AttemptAnswer, FileProblem>,
    Forbidden | UploadKeyReused | StorageUnavailable,
    CurrentActor
  > {
    const actor = yield* requireRole("editor")
    const { key, head, rowCount, chunkCount } = payload
    // A problem with the file is the answer, as data (200): the screen says what is wrong and what to do.
    const problem = stagingProblem({ fileName: head.fileName, rowCount, columnCount: head.columns.length })
    if (O.isSome(problem)) return Result.fail(problem.value)
    // Pieces that cannot carry the rows never reach here: `UploadStart` refuses that start when it is decoded.
    // The key first: whichever begin came first gave it its upload, and every later one is answered for that upload.
    const digest = yield* uploadStartDigest(payload).pipe(
      Effect.provideService(Digest.Digest, digests),
      ownValue("Imports.beginUpload: the upload's start did not encode")
    )
    const made = yield* random.uuidV4()
    const { uploadId } = yield* attempts.bind(
      UploadAttempt.make({
        organizationId: actor.organizationId,
        memberId: actor.id,
        key,
        uploadId: ImportId.make(made),
        digest
      })
    )
    // Then the fact, and the row after it. A begin that arrives after its upload ended stores nothing.
    const beginning = { uploadId, rows: rowCount, pieces: chunkCount, actor }
    const before = yield* uploads.begun(beginning)
    if (!UploadStanding.is.Uploading(before)) {
      return Result.succeed(AttemptAnswer.make({ id: uploadId, stands: before }))
    }
    const stored = yield* imports.beginUpload(StagedHead.make(head), actor, key, { rowCount, chunkCount, id: uploadId })
    if (Result.isFailure(stored)) return Result.fail(stored.failure)
    // The upload may have ended between the fact and the row: asked again, so its row is not left behind.
    const stands = yield* uploads.begun(beginning)
    yield* dropLateRow({ id: uploadId, stands, actor })
    return Result.succeed(AttemptAnswer.make({ id: uploadId, stands }))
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
   * Stages a checked upload's table through the catalog's model, and answers the draft it made.
   */
  const stageTable = Effect.fnUntraced(function* (staging: {
    readonly upload: Upload
    readonly table: StagedTable
    readonly actor: Member
  }): Effect.fn.Return<Result.Result<ImportView, FileProblem>, Forbidden | UploadNotFound | StorageUnavailable> {
    const { upload, table, actor } = staging
    yield* stageUpload.stage({ upload, table, actor })
    const draft = yield* findHeld(actor, upload.id)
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
    const finished = yield* findHeld(actor, params.id)
    if (O.isSome(finished)) return yield* Effect.map(viewOf(actor, finished.value), Result.succeed)
    const pending = yield* imports.findUpload(params.id, actor)
    if (O.isNone(pending)) {
      const draft = yield* findHeld(actor, params.id)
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
      const draft = yield* findHeld(actor, upload.id)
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
    yield* uploads.discarded({ uploadId: params.id, actor })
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
    const draft = yield* asItStands(actor, found)
    const view = yield* viewOf(actor, draft)
    // The draft, its choices and its decisions are separate reads: a decision, a match or a reopen can land between
    // them. Read once more then, so the view does not mix the import before it with the import after it.
    const after = yield* find(actor, draft.id)
    if (ImportPlace.same(after, draft)) return view
    const again = yield* asItStands(actor, after)
    return yield* viewOf(actor, again)
  })

  const readSparseView = Effect.fn("imports.get")(function* ({
    params,
    query
  }: GetImport): Effect.fn.Return<ImportView, DraftBusy | ImportNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* CurrentActor
    // Choices and decisions are separate reads. Only return the details if the draft stayed at this place.
    const attempt = Effect.fnUntraced(function* (): Effect.fn.Return<
      ImportView,
      DraftContention | ImportNotFound | StorageUnavailable
    > {
      const stored = yield* find(actor, params.id)
      const draft = yield* asItStands(actor, stored)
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

  // Asked from the rows alone, so a page loaded again while an import is written is answered at once.
  // decision: 2026-12-25-a-press-the-app-accepted-is-finished-for-the-person
  const press = Effect.fn("imports.press")(function* ({
    params
  }: {
    readonly params: { readonly id: ImportId; readonly commandId: ConfirmId }
  }): Effect.fn.Return<PressStanding, ImportNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* CurrentActor
    const { commandId } = params
    const asked = { importId: params.id, organizationId: actor.organizationId }
    const draft = yield* imports.find(params.id, actor.organizationId)
    if (O.isNone(draft)) return yield* missing(actor)
    // The waiting presses first: a press recorded between the two reads is then found in the second.
    const waits = yield* commands.confirmWaits({ ...asked, commandId })
    const events = yield* results.history(asked)
    const recorded = A.some(
      events,
      StoredEvent.match({ Confirmed: ({ confirm }) => confirm === commandId, TakenBack: () => false })
    )
    if (recorded) return PressStanding.Enum.Recorded
    return waits ? PressStanding.Enum.Sent : PressStanding.Enum.NotReceived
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

  // Every row of the import's result, as the Result step lists them. While the items of the confirm in force are still
  // being written there is no whole list, so the download is refused and never made from part of one, nor from an
  // earlier confirm's rows. Every confirm the model takes gets its rows, so the refusal ends. Where the model cannot be
  // read the download fails, to be tried again.
  const outcomesToDownload = Effect.fn("imports.outcomesToDownload")(function* (input: {
    readonly actor: Member
    readonly draft: Draft
  }): Effect.fn.Return<ReadonlyArray<RowOutcome>, DraftBusy | StorageUnavailable> {
    const { actor, draft } = input
    const written = yield* writtenResult({
      actor,
      draft,
      inForce: commands.confirmInForce({ importId: draft.id })
    })
    if (O.isSome(written)) return written.value.outcomes
    return yield* DraftBusy.make({ detail: failure.StillWritingDownload.make({ fileName: draft.fileName }) })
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
    yield* Span.note({ "import.id": params.id, "import.change": payload.change })
    const changed = ({ change }: Draft) => DraftMoved.make({ detail: failure.MovedDownload.make({}), change })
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
        revision: O.none(),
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
    yield* Span.note({ "import.id": params.id, "import.change": payload.change })
    const changed = ({ change }: Draft) => DraftMoved.make({ detail: failure.MovedReviewDownload.make({}), change })
    const actor = yield* CurrentActor
    const draft = yield* find(actor, params.id)
    if (!ImportPlace.same(draft, payload) || !DraftStatus.is.Open(draft.status)) return yield* changed(draft)
    const fact = ActivityFact.cases.ReviewDownload.make({
      importId: draft.id,
      change: O.some(draft.change),
      revision: O.none(),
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

  // The draft was read before this history, so a removal can never name a change newer than what the person is told.
  const lineOf = ({
    actor,
    open: { draft, itemsStored }
  }: {
    readonly actor: Member
    readonly open: OpenDraft
  }): Effect.Effect<OpenImportLine, StorageUnavailable> =>
    Effect.map(results.history({ importId: draft.id, organizationId: actor.organizationId }), (events) =>
      OpenImportLine.make({
        id: draft.id,
        fileName: draft.fileName,
        startedBy: draft.actorName,
        createdAt: draft.createdAt,
        rowCount: draft.rowCount,
        change: draft.change,
        history: toldHistoryOf(events),
        itemsStored
      })
    )

  // Any member may read the list. No file's rows are read for it: how many are left to decide is asked of one import at
  // a time (`get`). Once the model has forgotten one of the newest, a server that keeps its models in memory started
  // again and the older ones are forgotten too, so none is counted.
  const open = Effect.fn("imports.open")(function* (): Effect.fn.Return<OpenImports, StorageUnavailable, CurrentActor> {
    const actor = yield* CurrentActor
    const listed = yield* imports.listOpen(
      ImportListQuery.make({
        organizationId: actor.organizationId,
        limit: openImportsShown
      })
    )
    const known = yield* Effect.filter(listed.drafts, ({ draft }) => commands.known({ importId: draft.id }), {
      concurrency: 1
    })
    // One whose confirm the model took is not the person's to review again, so it is left out.
    // decision: 2026-12-25-a-press-the-app-accepted-is-finished-for-the-person
    const toReview = yield* Effect.filter(
      known,
      ({ draft }) =>
        Effect.map(heldInList({ actor, draft }), (held) => DraftStatus.is.Open(heldAs({ draft, held }).status)),
      { concurrency: 1 }
    )
    const lines = yield* Effect.forEach(toReview, (open) => lineOf({ actor, open }), { concurrency: 1 })
    const older = known.length < listed.drafts.length ? 0 : Math.max(0, listed.total - listed.drafts.length)
    return OpenImports.make({ imports: lines, older })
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
    return yield* Effect.filter(list.imports, ({ id }) => commands.known({ importId: id }), { concurrency: 1 })
  })

  // The model's `NotPermitted`: the role check passed here, and the model read the person's role since it changed.
  const notPermitted = (actor: Member) =>
    Forbidden.make({
      detail: AccessReason.cases.NeedsEditor.make({ organization: actor.organizationName }),
      required: "editor"
    })

  // Whether the model holds a press by its id: stored with the import's confirms and take-backs, or named as the confirm
  // in force where the rows have not come to it yet.
  const pressHeld = Effect.fnUntraced(function* (press: Press): Effect.fn.Return<boolean, StorageUnavailable> {
    const events = yield* results.history({ importId: press.id, organizationId: press.actor.organizationId })
    const stored = A.some(
      events,
      StoredEvent.match({
        Confirmed: ({ confirm }) => confirm === press.commandId,
        TakenBack: ({ takeBack }) => takeBack === press.commandId
      })
    )
    if (stored || FailedKind.is.TakeBack(press.kind)) return stored
    const inForce = yield* commands.confirmInForce({ importId: press.id })
    return O.contains(inForce, press.commandId)
  })

  // Whether the model may hold a press its rows do not show. A take-back's id is in the rows alone. But once the model
  // took one, it names no confirm in force, so the press can be the one whose rows are behind. A model that cannot be
  // read tells nothing either.
  const mayBeHeld = (press: Press): Effect.Effect<boolean> =>
    FailedKind.is.TakeBack(press.kind)
      ? commands.confirmInForce({ importId: press.id }).pipe(
          Effect.map(O.isNone),
          Effect.catchTag("StorageUnavailable", () => Effect.succeed(true)),
          Effect.catchDefect(() => Effect.succeed(true))
        )
      : Effect.succeed(false)

  // Runs a press of Confirm or Take back up to the model's answer, and answers whether the model took it. The person
  // decided when they pressed, so a press the model took is never said as failed, whatever failed around it: one whose
  // answer was lost is looked for by its id. Not found, nobody can tell, since the rows may be behind the model: the
  // request fails as a read that did not go through, and no line says that nothing was written. Only a press that failed
  // before it was sent leaves its failure line. A refusal is the person's to read, and leaves none.
  // decision: 2026-12-25-a-press-the-app-accepted-is-finished-for-the-person
  const pressed = Effect.fnUntraced(function* <E>({
    press,
    run
  }: {
    readonly press: Press
    readonly run: (sent: Sending) => Effect.Effect<boolean, E | StorageUnavailable>
  }): Effect.fn.Return<boolean, E | StorageUnavailable> {
    const went = yield* Ref.make(false)
    // A send that failed as a read never left: what it reads first could not be read.
    const sent: Sending = (send) =>
      Ref.set(went, true).pipe(
        Effect.andThen(send),
        Effect.tapError((error) =>
          StorageUnavailable.is(error) && error.during === "Read" ? Ref.set(went, false) : Effect.void
        )
      )
    const unread = StorageUnavailable.make({ during: "Read" })
    const found = pressHeld(press).pipe(Effect.catchDefect(() => Effect.fail(unread)))
    const lookedFor = Effect.fnUntraced(function* (
      cause: Cause.Cause<E | StorageUnavailable>
    ): Effect.fn.Return<boolean, E | StorageUnavailable> {
      const failure = cause.pipe(
        Cause.findErrorOption,
        O.orElse(() => cause.pipe(Cause.findDefect, Result.getSuccess))
      )
      // What failed, by its type alone: the answer the person gets says less than this, or nothing of it.
      const noted = Effect.annotateLogs({
        "import.id": press.id,
        "domain.correlation_id": press.commandId,
        "app.step": `imports.${press.kind}`,
        "error.type": O.match(failure, { onNone: () => "unknown", onSome: Span.errorType })
      })
      const left = yield* Ref.get(went)
      const held = yield* Effect.option(found)
      if (!O.contains(held, true)) {
        if (left) {
          yield* noted(Effect.logWarning("A press was sent and lost its answer: nothing shows whether it was taken"))
          return yield* unread
        }
        // Sent again after a lost answer, a press can fail before it is sent and still stand from the first time. So
        // the failure line is written only where the rows were read and do not hold the press, and the model does not
        // stand as if it had taken it.
        if (O.isSome(held)) {
          const maybe = yield* mayBeHeld(press)
          if (maybe) {
            yield* noted(Effect.logWarning("A press failed before it was sent, and may have been taken before"))
            return yield* unread
          }
          yield* sayFailed(press)
        }
        return yield* Effect.failCause(cause)
      }
      yield* noted(Effect.logWarning("A press that was taken lost its answer: it is answered from what is stored"))
      return true
    })
    return yield* run(sent).pipe(Effect.catchCauseIf(failedOnOurSide, lookedFor))
  })

  // The import as a press left it. The press stands by now, so a read that fails here is tried once more, and a second
  // failure is said as a read: it leaves no failure line.
  const answered = ({
    press,
    seen,
    taken
  }: {
    readonly press: Press
    readonly seen: number
    readonly taken: boolean
  }): Effect.Effect<ImportView, ImportNotFound | StorageUnavailable> => {
    const read = Effect.gen(function* () {
      const after = yield* find(press.actor, press.id)
      const draft = yield* asItStands(press.actor, after)
      if (taken) return yield* viewOf(press.actor, asPressed({ draft, kind: press.kind, seen }))
      const view = yield* viewOf(press.actor, draft)
      // Made anew: the server can encode only an instance of the class, and `assign` alone answers a plain object.
      return ImportView.make(Struct.assign(view, { alreadyTakenBack: takenBackBefore(view) }))
    })
    return read.pipe(
      Effect.catchCauseIf(failedOnOurSide, () =>
        Effect.logWarning("The import could not be read after its press was taken: it is read once more").pipe(
          Effect.annotateLogs({ "import.id": press.id, "domain.correlation_id": press.commandId }),
          Effect.andThen(read)
        )
      )
    )
  }

  const commit = Effect.fn("imports.commit")(function* ({
    params,
    payload
  }: {
    readonly params: { readonly id: ImportId }
    readonly payload: ConfirmRequest
  }): Effect.fn.Return<
    ImportView,
    AlreadyImported | DraftBusy | DraftMoved | Forbidden | ImportNotFound | StorageUnavailable,
    CurrentActor
  > {
    const actor = yield* requireRole("editor")
    const press: Press = { actor, id: params.id, commandId: payload.commandId, kind: FailedKind.Enum.Confirm }
    // Sent again after a lost answer, the press finds the import moved on, by itself: it is answered as the first time.
    const unlessOurs = (
      refused: AlreadyImported | DraftBusy | DraftMoved
    ): Effect.Effect<boolean, AlreadyImported | DraftBusy | DraftMoved | StorageUnavailable> =>
      Effect.flatMap(pressHeld(press), (ours) => (ours ? Effect.succeed(true) : Effect.fail(refused)))
    const taken = yield* pressed({
      press,
      run: (sent) =>
        confirmChecked({ actor, id: params.id, payload, sent }).pipe(
          Effect.as(true),
          Effect.catchTags({ AlreadyImported: unlessOurs, DraftBusy: unlessOurs, DraftMoved: unlessOurs })
        )
    })
    return yield* answered({ press, seen: payload.seen, taken })
  })

  // A press of Take back sent to the model, and once more when the first send failed on our side. Its answer may be all
  // that was lost, and the model answers a press it accepted with the first receipt when the same input is sent again
  // under the same id, however far behind its views are. A press that never arrived is taken now. Either way nothing is
  // taken back twice.
  const takeBackSent = (
    press: Parameters<ImportCommandsShape["takeBack"]>[0]
  ): ReturnType<ImportCommandsShape["takeBack"]> =>
    commands
      .takeBack(press)
      .pipe(
        Effect.catchCauseIf(failedOnOurSide, () =>
          Effect.logWarning("The catalog's model did not answer a take-back: it is sent again under the same id").pipe(
            Effect.annotateLogs({ "import.id": press.importId, "domain.correlation_id": press.commandId }),
            Effect.andThen(commands.takeBack(press))
          )
        )
      )

  // How many of the items the import created, and of those it replaced, someone changed since: the take-back keeps them.
  // Until a confirm's items are written nobody can count them, so the press waits.
  const keptCounts = Effect.fnUntraced(function* ({
    actor,
    draft
  }: {
    readonly actor: Member
    readonly draft: Draft
  }): Effect.fn.Return<TakeBackCounts, DraftBusy | StorageUnavailable> {
    const writing = DraftBusy.make({ detail: failure.StillWriting.make({ fileName: draft.fileName }) })
    const held = yield* heldOf({ actor, draft })
    if (ConfirmHeld.guards.Writing(held)) return yield* writing
    const preview = yield* previews.preview(draft.id, actor.organizationId)
    return yield* StoredTakeBackPreview.match(preview, {
      NotConfirmed: () => (DraftStatus.is.Imported(draft.status) ? Effect.fail(writing) : Effect.succeed(nothingKept)),
      StillWriting: () => Effect.fail(writing),
      Counted: ({ preview: counted }) =>
        Effect.succeed(
          TakeBackCounts.make({ kept: counted.changedCreatedCount, keptReplaced: counted.changedReplacedCount })
        )
    })
  })

  // Takes back everything the import has in force. The model records it once, with how many of the created and of the
  // replaced items someone changed since, and then takes the items one by one; refused there, nothing is written. A
  // second press (the model answers `NotImported`) writes nothing, and the answer is the import as it now is.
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
    const { commandId, seen } = payload
    const press: Press = { actor, id: params.id, commandId: ConfirmId.make(commandId), kind: FailedKind.Enum.TakeBack }
    const run = Effect.fnUntraced(function* (
      sent: Sending
    ): Effect.fn.Return<boolean, DraftBusy | DraftMoved | Forbidden | ImportNotFound | StorageUnavailable> {
      const draft = yield* find(actor, params.id)
      // Looked for by its id before anything is counted: the counts of a press sent again are of an import that the
      // first one already took back.
      if (yield* pressHeld(press)) return true
      const counted = Effect.gen(function* () {
        const counts = yield* keptCounts({ actor, draft })
        yield* sent(takeBackSent({ importId: draft.id, commandId, seen, counts }))
        return true
      })
      return yield* counted.pipe(
        // An item counted as changed left the import between the count and the press: counted once more.
        Effect.catchTag("MoreKeptThanInForce", () => counted),
        Effect.catchTags({
          NotImported: () => Effect.succeed(false),
          MoreKeptThanInForce: () => Effect.fail(DraftBusy.make({ detail: failure.Retry.make({}) })),
          ImportNotFound: () => unrecorded({ actor, draft, commandId }),
          NotPermitted: () => Effect.fail(notPermitted(actor)),
          ItemsStillBeingWritten: () =>
            Effect.fail(DraftBusy.make({ detail: failure.StillWriting.make({ fileName: draft.fileName }) })),
          ReviewMovedOn: ({ last }) => {
            const { change } = placeMovedOn({ draft, seen, last })
            const detail = failure.MovedTakeBack.make({ fileName: draft.fileName })
            return Effect.fail(DraftMoved.make({ detail, change }))
          }
        })
      )
    })
    const taken = yield* pressed({ press, run })
    return yield* answered({ press, seen, taken })
  })
  const reopen = Effect.fn("imports.reopen")(function* ({
    params
  }: {
    readonly params: { readonly id: ImportId }
  }): Effect.fn.Return<ImportView, DraftBusy | Forbidden | ImportNotFound | StorageUnavailable, CurrentActor> {
    const actor = yield* requireRole("editor")
    const found = yield* find(actor, params.id)
    // A confirm still being written is waited for.
    const held = yield* heldOf({ actor, draft: found })
    if (ConfirmHeld.guards.Writing(held)) {
      return yield* pendingWrites.ConfirmStillSaving()
    }
    if (DraftStatus.is.Open(found.status)) return yield* viewOf(actor, found)
    // DraftRows opens the draft with its Activity line.
    const commandId = yield* random.uuidV4()
    yield* commands.reopen({ importId: found.id, commandId }).pipe(
      Effect.catchTags({
        ...pendingWrites,
        // The words name what is still running and the one thing to do.
        StillBeingTakenBack: () => Effect.fail(DraftBusy.make({ detail: failure.StillTakingBack.make({}) })),
        // Opened by another press. The rows say so once they have come to it, as below.
        NotClosed: () => Effect.void,
        NotPermitted: () => Effect.fail(notPermitted(actor)),
        ImportNotFound: () => unrecorded({ actor, draft: found, commandId }),
        // The model's view of the import is a change behind its own. Nothing was written.
        ReviewMovedOn: () => Effect.fail(DraftBusy.make({ detail: failure.Retry.make({}) }))
      })
    )
    const after = yield* find(actor, found.id)
    // The command can be recorded while its projection is still behind. A later confirm closes the draft at a later
    // change, so it must not be mistaken for the closed row this request started with.
    if (after.change === found.change && !DraftStatus.is.Open(after.status)) {
      return yield* pendingWrites.ConfirmStillSaving()
    }
    const draft = yield* asItStands(actor, after)
    return yield* viewOf(actor, draft)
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
    if (!DraftStatus.is.Open(found.status)) return yield* kept(found)
    // The model took a confirm this draft does not say yet: what it writes is not known.
    const draft = yield* asItStands(actor, found)
    if (!DraftStatus.is.Open(draft.status)) return yield* keptUnfinished(draft)
    // An item it created that is still stored keeps the import: for good, or until the take-back that is running is done.
    const created = yield* createdStill({ actor, draft })
    if (A.isReadonlyArrayNonEmpty(created)) {
      const events = yield* results.history({ importId: draft.id, organizationId: actor.organizationId })
      return yield* takeBackUnderWay(events) ? keptDuringTakeBack : kept(draft)
    }
    // `DraftRows` removes the draft's rows and writes the audit line.
    yield* commands.remove({ importId: draft.id, commandId: payload.commandId, seen: payload.seen }).pipe(
      Effect.catchTags({
        NotPermitted: () => Effect.fail(notPermitted(actor)),
        ImportNotFound: () => unrecorded({ actor, draft, commandId: payload.commandId }),
        StillBeingTakenBack: () => Effect.fail(keptDuringTakeBack),
        // Closed by a confirm since it was read, taken back since or not.
        NotOpen: () => Effect.fail(kept(Struct.assign(draft, { status: DraftStatus.Enum.Imported }))),
        // Its last confirm is not recorded as written: it may still write, or may have failed.
        ItemsStillBeingWritten: () => Effect.fail(keptUnfinished(draft)),
        HasItemsInForce: () => Effect.fail(kept(draft)),
        ReviewMovedOn: ({ last }) => {
          const { change } = placeMovedOn({ draft, seen: payload.seen, last })
          const detail = failure.MovedRemove.make({ fileName: draft.fileName })
          return Effect.fail(DraftMoved.make({ detail, change }))
        }
      })
    )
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
    press,
    open,
    confirmed,
    commit,
    takeBack,
    reopen,
    remove
  }
})
