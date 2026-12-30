/**
 * One import's review as it is stored, which a screen draws from and a device builds its next command on.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { PressPicture } from "@inventory/catalog-contract/Import/Press.payload"
import { ColumnMatch } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { UnusedColumn } from "@inventory/catalog-contract/Import/values/UnusedColumn.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"

import { ColumnsAt } from "../../Import/values/ColumnsAt.value.ts"
import { TakenBack } from "../../Import/values/TakenBack.value.ts"
import { Part } from "../../Review/values/Part.value.ts"
import { $I } from "../../internal/identity.ts"
import { Change } from "../../values/Change.value.ts"
import { Step } from "../../values/Step.value.ts"
import { DecisionRow } from "./DecisionRow.value.ts"
import { DraftPlace } from "./DraftPlace.value.ts"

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
 * While `itemsAfter` holds a key, `storedItems` are only the first of them, and a review over this answer would call a
 * stored item new: read the rest with `ImportReviewItems` first.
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
        description:
          "The organization's stored items under a cell of the file, which the rows compare with, as many as fit the answer"
      })
    ),
    itemsAfter: S.OptionFromNullOr(
      S.String.annotateKey({
        description:
          "The SKU key after which the stored items left out go on, read with ImportReviewItems; none when all are here"
      })
    ),
    takenKeys: S.Array(S.String).pipe(
      S.annotateKey({
        description: "The SKU keys of the organization's other stored items: a row cannot be given one of them"
      })
    ),
    createdIds: S.Array(S.String).pipe(
      S.annotateKey({ description: "The rows an earlier confirm of this import created, by row id: already there" })
    ),
    suggestions: S.Array(Suggestion).pipe(
      S.annotateKey({ description: "The import's stored suggestions, each a proposal that waits on its row" })
    )
  }).pipe($I.annotate("ImportReviewRead", { description: "One import's review as it is stored, up to its place" }))
) {
  /** The answer as JSON text, as it is sent. */
  static readonly encodeJsonEffect = this.pipe(S.fromJsonString, S.encodeEffect)
}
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
    readonly itemsAfter: string | null
    readonly takenKeys: ReadonlyArray<string>
    readonly createdIds: ReadonlyArray<string>
    readonly suggestions: ReadonlyArray<Suggestion.Encoded>
  }
}
