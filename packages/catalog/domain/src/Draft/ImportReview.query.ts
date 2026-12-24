/**
 * What the Review step opens on: one import's review as `DraftRows` stored it, asked once with the import's place and
 * followed from there. Every row that holds a decision, as it reads through the groups in force over it, with the
 * change and the member of the act that last shaped it; the parts the import's matches took back; the columns at each
 * matching and the choices a person made, read back from them; what its review is compared against (the stored items
 * under the file's keys, the rows an earlier confirm created, the stored suggestions); what `review` makes of all of
 * it (the mapping, the columns no field reads, the progress); the press, what a Confirm pressed on this answer names
 * (the last change it includes and the digest of what every row becomes); and the place, the last change all of it
 * includes. It is one answer, not paged: the screen reads the rows once, with their place. The app's slow tests
 * measure the bytes of this answer for a file of 50,000 decided rows, and what the read costs, on the local D1 and not
 * on a stage. If that is more than a host carries, the fallback is a paged query with the place on its first page.
 *
 * **Details**
 *
 * The handler runs the one `review`, over the staged table `DraftStore.compared` gives, the rows' decisions carried as
 * every review carries them (`carryDecisions`) and the choices `choicesAt` reads from the columns, so "N rows need a
 * decision" is the number every other screen works out from the same rows. It never judges a row of its own. The
 * table's rows are not in the answer: `GET /imports/:id/table` stays HTTP (decision 31). A query has no total, so the
 * count is `review`'s.
 *
 * The press's digest is made from that same review's rows by the functions the confirm's plan is made with
 * (`confirmPicture`, `digestOf`), over the stored items as `DraftStore.stored` gives them with their ids and
 * revisions. A confirm that names it is refused only when the import, or a stored item a row is compared with, changed
 * after this answer was read.
 *
 * Who may read it: every member of the import's organization, whatever their role, while the organization's record
 * still holds them, as `ImportStatus` lets them. A query's handler does its own check: it reads the import's
 * organization from the import itself, never from the input. Anybody else is answered `ImportNotFound`, the same for
 * another organization's import, for one never staged and for a member removed since their session was read. The one
 * thing not to break: a caller passes a command's receipt as `atLeast` and the read waits for `DraftRows` to have
 * handled it; a decision's receipt names its first stream only as `stream`, so a reader of a group act's rows passes
 * each of `receipt.commits`, the group's with the import's.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import * as Domain from "@alchemy.run/domain"

import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { UnusedColumn } from "@inventory/catalog-contract/Import/values/UnusedColumn.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { SessionLookup } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { CurrentActor } from "../Actor/Actor.context.ts"
import { Session } from "../Actor/Session.middleware.ts"
import { confirmPicture, digestOf } from "../Confirm/ConfirmDigest.rules.ts"
import { Import } from "../Import/Import.aggregate.ts"
import { ImportNotFound, NotPermitted } from "../Import/Import.rejection.ts"
import { notThere, requireReader } from "../Import/ImportReader.rules.ts"
import { ImportStatus } from "../Import/ImportStatus.view.ts"
import * as ImportStaged from "../Import/events/ImportStaged.event.ts"
import { ColumnsAt } from "../Import/values/ColumnsAt.value.ts"
import { TakenBack } from "../Import/values/TakenBack.value.ts"
import { Part } from "../Review/values/Part.value.ts"
import { $I } from "../internal/identity.ts"
import { Change } from "../values/Change.value.ts"
import { ImportKey } from "../values/ImportKey.id.ts"
import { Step } from "../values/Step.value.ts"
import { needsAtStartOf, reviewDraft } from "./DraftReview.rules.ts"
import { DraftRows, reviewFoldAt } from "./DraftRows.projection.ts"
import { DraftStore } from "./DraftStore.port.ts"
import { DecisionRow } from "./values/DecisionRow.value.ts"
import { DraftPlace } from "./values/DraftPlace.value.ts"

/**
 * How far the review is: rows that needed the person at first, and now
 *
 * **Details**
 *
 * How far an import's review is: the rows that needed the person when the file was staged, and now, by outcome.
 *
 * @see {@link ReviewProgress.Encoded} for fields such as `needsAtStart` and `needs`
 * @category models
 */
export class ReviewProgress extends S.Opaque<ReviewProgress, { readonly brand: unique symbol }>()(
  S.Struct({
    needsAtStart: S.Natural.pipe(
      S.annotateKey({ description: "Rows that needed the person when the file was staged" })
    ),
    needs: S.Natural.pipe(
      S.annotateKey({ description: "Rows that still need the person: decision and cannot together" })
    ),
    decision: S.Natural.pipe(
      S.annotateKey({ description: "Rows that wait for a proposal or a choice: Needs a decision" })
    ),
    cannot: S.Natural.pipe(S.annotateKey({ description: "Rows that wait for a typed value: Cannot import" })),
    ready: S.Natural.pipe(S.annotateKey({ description: "Rows a confirm would write now" })),
    fixedRows: S.Natural.pipe(
      S.annotateKey({ description: "Rows with a value a form-only rule changed, still in force" })
    ),
    fixedCells: S.Natural.pipe(S.annotateKey({ description: "Values a form-only rule changed, still in force" })),
    rows: S.Natural.pipe(S.annotateKey({ description: "Record rows in the file: every row but blank and total rows" }))
  }).pipe(
    $I.annotate("ReviewProgress", {
      description: "How far the review is: rows that needed the person at first, and now"
    })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}
export declare namespace ReviewProgress {
  /**
   * The `ReviewProgress` shape as it is encoded.
   *
   * @see {@link ReviewProgress} for the schema that checks fields such as `needsAtStart` and `needs`
   * @category models
   */
  export interface Encoded {
    readonly needsAtStart: number
    readonly needs: number
    readonly decision: number
    readonly cannot: number
    readonly ready: number
    readonly fixedRows: number
    readonly fixedCells: number
    readonly rows: number
  }
}

/**
 * One import's review as it is stored, up to its place
 *
 * **Details**
 *
 * One import's review as it is stored, up to its place: every row that holds a decision, the parts its matches took
 * back, the columns at each matching and the choices read from them, what its review is compared against, what
 * `review` makes of it, the press a confirm of it names, and the place.
 *
 * **Gotchas**
 *
 * `press.seen` is `place.change`, said again as what a press sends. `press.shown` is as old as this answer: a screen
 * that changes the answer it holds without asking again (stored suggestions laid on it) keeps the digest it was given.
 *
 * `place`, `press`, `columnsAt` and `progress` carry no key annotation: annotating an `S.Opaque` field rebuilds
 * it as its plain struct. An act on a group is two events that may arrive in either order, and the rows a group names are
 * written when its rows arrive, so `decisions` may hold a group act's rows past `place` while the import's count of it
 * is on its way.
 *
 * @see {@link ImportReviewRead.Encoded} for fields such as `place` and `press`
 * @category models
 */
export class ImportReviewRead extends S.Opaque<ImportReviewRead, { readonly brand: unique symbol }>()(
  S.Struct({
    place: DraftPlace,
    press: PressPicture,
    decisions: S.Array(DecisionRow).pipe(
      S.annotateKey({ description: "Every row that holds a decision, as it reads through the groups in force" })
    ),
    own: S.Record(
      S.String,
      S.Struct({
        change: Change,
        madeOn: S.Natural.annotateKey({ description: "The matching on which the decision was made" }),
        by: S.String.annotateKey({ description: "The member who made the decision" }),
        decision: RowDecision
      })
    ).annotateKey({ description: "Each row's own decision before any group is laid over it, by row id" }),
    namesByChange: S.Record(S.String, S.String).annotateKey({
      description: "Display names recorded with review acts and column matches, by change"
    }),
    undone: S.Record(S.String, Change).annotateKey({
      description: "The change most recently undone on each row, even when it now holds no decision"
    }),
    lastGroup: Change.pipe(S.annotateKey({ description: "The latest group decision or undo at this place" })),
    opening: S.Natural.annotateKey({ description: "The number of confirms counted by this place" }),
    groups: S.Array(
      S.Struct({
        step: Step,
        change: Change,
        madeOn: S.Natural.annotateKey({ description: "The matching on which the group was made" }),
        by: S.String.annotateKey({ description: "The member who made the group" }),
        parts: S.Array(Part).annotateKey({ description: "The rows split by the exact patch each got" })
      })
    ).annotateKey({ description: "The groups in force at the read's place, oldest first" }),
    takenBack: S.Array(TakenBack).pipe(
      S.annotateKey({ description: "The parts the import's matches took back, oldest match first" })
    ),
    columnsAt: ColumnsAt,
    fileName: S.String.pipe(S.annotateKey({ description: "The file's name as it was chosen" })),
    choices: S.Array(MappingChoice).pipe(
      S.annotateKey({
        description: "The columns a person chose, read from the columns at each matching; `at` is a matching"
      })
    ),
    mapping: S.Array(ColumnMatch).pipe(S.annotateKey({ description: "Which file column fills each field, and how" })),
    unusedColumns: S.Array(UnusedColumn).pipe(
      S.annotateKey({ description: "File columns no field reads, each with how many rows hold a value in it" })
    ),
    progress: ReviewProgress,
    storedItems: S.Array(ItemFields).pipe(
      S.annotateKey({
        description: "The organization's stored items under the file's keys, which the rows compare with"
      })
    ),
    createdIds: S.Array(S.String).pipe(
      S.annotateKey({ description: "The rows an earlier confirm of this import created, by row id: already there" })
    ),
    suggestions: S.Array(Suggestion).pipe(
      S.annotateKey({ description: "The import's stored suggestions, each a proposal that waits on its row" })
    )
  }).pipe($I.annotate("ImportReviewRead", { description: "One import's review as it is stored, up to its place" }))
) {}
export declare namespace ImportReviewRead {
  /**
   * The `ImportReviewRead` shape as it is encoded.
   *
   * @see {@link ImportReviewRead} for the schema that checks fields such as `place` and `press`
   * @category models
   */
  export interface Encoded {
    readonly place: DraftPlace.Encoded
    readonly press: PressPicture.Encoded
    readonly decisions: ReadonlyArray<DecisionRow.Encoded>
    readonly own: R.ReadonlyRecord<
      string,
      {
        readonly change: Change.Encoded
        readonly madeOn: number
        readonly by: string
        readonly decision: RowDecision.Encoded
      }
    >
    readonly namesByChange: R.ReadonlyRecord<string, string>
    readonly undone: R.ReadonlyRecord<string, Change.Encoded>
    readonly lastGroup: Change.Encoded
    readonly opening: number
    readonly groups: ReadonlyArray<{
      readonly step: Step.Encoded
      readonly change: Change.Encoded
      readonly madeOn: number
      readonly by: string
      readonly parts: ReadonlyArray<Part.Encoded>
    }>
    readonly takenBack: ReadonlyArray<TakenBack.Encoded>
    readonly columnsAt: ColumnsAt.Encoded
    readonly fileName: string
    readonly choices: ReadonlyArray<MappingChoice.Encoded>
    readonly mapping: ReadonlyArray<ColumnMatch.Encoded>
    readonly unusedColumns: ReadonlyArray<UnusedColumn.Encoded>
    readonly progress: ReviewProgress.Encoded
    readonly storedItems: ReadonlyArray<ItemFields.Encoded>
    readonly createdIds: ReadonlyArray<string>
    readonly suggestions: ReadonlyArray<Suggestion.Encoded>
  }
}

/**
 * One import's review as it is stored: each row's decision with whose act shaped it, what its matches took back, its columns and choices, the review's mapping and progress, the last change it includes with the digest of what a confirm would do, and its own row decisions and the groups in force
 *
 * **Details**
 *
 * One import's review as a member's screen opens on it.
 *
 * Asked with a command's receipt as `atLeast`, it waits until `DraftRows` has handled that command's events, and fails
 * `ConsistencyTimeout` after 10 seconds when it has not, with the command still committed.
 *
 * **Gotchas**
 *
 * `NotPermitted` is declared and never answered today: every role may read an import. It is here so that a role rule on
 * this read, if added, changes no client's contract.
 *
 * @category models
 */
export class ImportReview extends Domain.Query(
  "ImportReview",
  {
    input: { importId: ImportKey },
    success: ImportReviewRead,
    waitsFor: [DraftRows],
    middleware: [Session],
    rejects: [ImportNotFound, NotPermitted, StorageUnavailable]
  },
  $I.named("ImportReview", {
    description:
      "One import's review as it is stored: each row's decision with whose act shaped it, what its matches took back, its columns and choices, the review's mapping and progress, the last change it includes with the digest of what a confirm would do, and its own row decisions and the groups in force"
  })
) {}

/**
 * The handler of `ImportReview`: it checks the caller against the import, then reads what `DraftRows` wrote. The
 * import's organization comes from the import's own state, read as of its latest commit, and the member record through
 * the kernel's `SessionLookup`, both resolved when the Layer is built.
 *
 * @category layers
 */
export const ImportReviewLive = ImportReview.toLayer(
  Effect.gen(function* () {
    const store = yield* DraftStore
    const sessions = yield* SessionLookup
    const imports = yield* Import
    const status = yield* ImportStatus
    return Effect.fn("ImportReview.read")(function* ({
      importId
    }): Effect.fn.Return<ImportReviewRead, ImportNotFound | StorageUnavailable, CurrentActor> {
      yield* requireReader({ state: yield* imports.get(Import.ref(importId)), sessions })
      const written = yield* store.read(importId)
      const facts = yield* store.facts(importId)
      // Before DraftRows writes the draft, read the upload named by the committed event.
      const staged = yield* O.match(written.start, {
        onSome: () => Effect.succeedNone,
        onNone: Effect.fnUntraced(function* (): Effect.fn.Return<
          O.Option<ImportStaged.Event>,
          ImportNotFound | StorageUnavailable
        > {
          const page = yield* status.list(Import.ref(importId), { take: 1 })
          const first = A.head(page.entries)
          if (O.isNone(first) || !ImportStaged.Event.is(first.value.event)) return yield* notThere
          return O.some(first.value.event)
        })
      })
      const compared = yield* store.compared({ importId, staging: staged })
      // `staged` is read exactly when nothing is written of the start, so the start or the staging names the file.
      const named = written.start.pipe(
        O.map((start) => start.fileName),
        O.orElse(() => O.map(staged, (event) => event.fileName))
      )
      if (O.isNone(named)) return yield* notThere
      const fileName = named.value
      const neededAtStart = O.match(written.start, {
        onSome: (start) => start.needsAtStart,
        onNone: () => needsAtStartOf(compared.table)
      })
      const { current, columnsAt, choices } = reviewDraft({ written, facts, compared })
      // What a confirm would do now, as its plan reads it: the same rows, against the stored items whole.
      const storedItems = yield* store.stored(importId)
      const shown = yield* digestOf(confirmPicture({ rows: current.rows, storedItems }))
      return ImportReviewRead.make({
        place: written.place,
        press: PressPicture.make({ seen: written.place.change, shown }),
        decisions: written.decisions,
        ...reviewFoldAt(facts, written.place.change),
        takenBack: written.takenBack,
        columnsAt,
        fileName,
        choices,
        mapping: current.mapping,
        unusedColumns: current.unusedColumns,
        progress: ReviewProgress.make({
          needsAtStart: neededAtStart,
          needs: current.counts.needs,
          decision: current.counts.decision,
          cannot: current.counts.cannot,
          ready: current.counts.ready,
          fixedRows: current.fixed.rows,
          fixedCells: current.fixed.cells,
          rows: current.counts.rows
        }),
        storedItems: compared.storedItems,
        createdIds: compared.createdIds,
        suggestions: compared.suggestions
      })
    })
  })
)
