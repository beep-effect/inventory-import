/**
 * An import as the screens read it: its view, the suggestions a request stored, and the open and the past imports.
 * Every number here is read back from what is stored.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { BoolKeyDefaultFalse } from "@beep/schema/SchemaUtils/withKeyDefaults"
import { emptyWhenLeftOut, nullAsNone } from "@beep/schema/Wire"

import { Instant } from "@inventory/kernel/Text"

import { ItemFields } from "../Item/values/ItemFields.value.ts"
import { Suggestion } from "../Suggestion/values/Suggestion.value.ts"
import { personName } from "../internal/described.ts"
import { $I } from "../internal/identity.ts"
import { ImportId } from "../values/ImportId.id.ts"
import { RowId } from "../values/RowId.id.ts"
import { PressPicture } from "./Press.payload.ts"
import { ColumnMatch } from "./values/ColumnMatch.value.ts"
import { ImportEvent } from "./values/ImportEvent.value.ts"
import { ImportResult } from "./values/ImportResult.value.ts"
import { ImportStatus } from "./values/ImportStatus.value.ts"
import { MappingChoice } from "./values/MappingChoice.value.ts"
import { MatchTakeBack } from "./values/MatchTakeBack.value.ts"
import { PastImport } from "./values/PastImport.value.ts"
import { Proposal } from "./values/Proposal.value.ts"
import { RowReason } from "./values/RowReason.value.ts"
import { SavedDecisions } from "./values/SavedDecisions.value.ts"
import { SuggestionAnswer } from "./values/SuggestionAnswer.value.ts"
import { SuggestionLine } from "./values/SuggestionLine.value.ts"
import { TakeBackState } from "./values/TakeBackState.value.ts"
import { UnusedColumn } from "./values/UnusedColumn.value.ts"

/**
 * One file on its way in, without its rows (those are fetched once from `table`, since they never change)
 *
 * **Details**
 *
 * One file on its way in, without its rows (those are fetched once from `table`, since they never change). While
 * `status` is `open` nothing has been stored as an item.
 *
 * @category models
 */
export class ImportView extends S.Class<ImportView, { readonly brand: unique symbol }>($I.id("ImportView"))(
  {
    id: ImportId.annotateKey({ description: "The import's id: the id its upload was given" }),
    fileName: S.String.annotateKey({
      description: "The file's name as it was chosen",
      examples: ["items_messy.csv"]
    }),
    status: ImportStatus.annotateKey({
      description: "Under review, confirmed, or confirmed and then taken back"
    }),
    startedBy: personName("Who uploaded the file"),
    createdAt: Instant.pipe(S.annotateKey({ description: "When the upload finished and the import began" })),
    rowCount: S.Natural.annotateKey({ description: "Data rows the file was uploaded with", examples: [200] }),
    storedItems: S.Array(ItemFields).annotateKey({
      description:
        "The organization's items that share a SKU with a row of this file: the review skips a row that says the same, and asks about one that says something else"
    }),
    mapping: S.Array(ColumnMatch).annotateKey({ description: "Which file column fills each field, and how" }),
    choices: S.Array(MappingChoice).annotateKey({ description: "The matches people made, as the review takes them" }),
    unusedColumns: S.Array(UnusedColumn).annotateKey({
      description: "File columns no field reads, each with how many rows hold a value in it. They are never stored"
    }),
    createdRows: S.Array(S.Int).annotateKey({
      description: "Rows an earlier confirm of this import turned into items: already there when it is opened again"
    }),
    createdIds: S.Array(RowId).annotateKey({
      description:
        "The items an earlier confirm of this import created, by row id (`row-7`, or `row-8.2` for the second item of row 8): what the review counts as already there",
      examples: [[RowId.make("row-7"), RowId.make("row-8.2")]]
    }),
    decisions: SavedDecisions.annotateKey({ description: "The saved draft: what has been decided about each row" }),
    suggestions: S.Array(Suggestion).annotateKey({
      description:
        "The stored suggestions for this import (`suggest` makes them): pass them to the review as `suggestions`, as the server does at the confirm, so each shows as a proposal on its row. A column suggestion is offered for the person to match"
    }),
    rowDetails: S.Array(
      S.Struct({
        id: RowId.annotateKey({ description: "The requested item of the file" }),
        reasons: S.Array(RowReason).annotateKey({ description: "Why this row has its standing, in review order" }),
        proposals: S.Array(Proposal).annotateKey({ description: "Changes offered on this row at this revision" })
      })
    )
      .annotateKey({ description: "Requested rows present in the review, once each in file order" })
      .pipe(emptyWhenLeftOut({ empty: [], isEmpty: A.isReadonlyArrayEmpty })),
    revision: S.Int.annotateKey({ description: "Goes up with every saved decision, from any screen", examples: [3] }),
    progress: S.Struct({
      needsAtStart: S.Natural.annotateKey({ description: "Rows that needed the person when the file was staged" }),
      needs: S.Natural.annotateKey({ description: "Rows that still need the person: decision and cannot together" }),
      decision: S.Natural.annotateKey({ description: "Rows that wait for a proposal or a choice: Needs a decision" }),
      cannot: S.Natural.annotateKey({ description: "Rows that wait for a typed value: Cannot import" }),
      ready: S.Natural.annotateKey({ description: "Rows a confirm would write now" }),
      fixedRows: S.Natural.annotateKey({ description: "Rows with a value a form-only rule changed, still in force" }),
      fixedCells: S.Natural.annotateKey({ description: "Values a form-only rule changed, still in force" }),
      rows: S.Natural.annotateKey({ description: "Record rows in the file: every row but blank and total rows" })
    }).annotateKey({ description: "How far the review is: rows that needed the person at first, and now" }),
    result: ImportResult.pipe(
      nullAsNone({ description: "What the confirms did, once there has been one; null before the first" })
    ),
    history: S.Array(ImportEvent).annotateKey({
      description: "Every confirm and take-back of this import, oldest first"
    }),
    takeBack: TakeBackState,
    takenBack: S.Array(MatchTakeBack).annotateKey({
      description:
        "What each match of this open import took back from the stored decisions, oldest first: what a screen names as taken back. Empty once the import is confirmed"
    }),
    legacyReview: BoolKeyDefaultFalse.annotateKey({
      description: "The server accepts row edits through the legacy save for this draft"
    }),
    press: PressPicture.pipe(
      nullAsNone({
        description:
          "What a press of Confirm, Take back or Remove names, as the server read it with this view: send `seen` with each, and `shown` with Confirm. Null when the picture is unavailable"
      }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  },
  {
    description:
      "One file on its way in, without its rows (those are fetched once from `table`, since they never change)"
  }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}
export declare namespace ImportView {
  /**
   * `ImportView` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly id: string
    readonly fileName: string
    readonly status: ImportStatus.Encoded
    readonly startedBy: string
    readonly createdAt: string
    readonly rowCount: number
    readonly storedItems: ReadonlyArray<ItemFields.Encoded>
    readonly mapping: ReadonlyArray<ColumnMatch.Encoded>
    readonly choices: ReadonlyArray<MappingChoice.Encoded>
    readonly unusedColumns: ReadonlyArray<UnusedColumn.Encoded>
    readonly createdRows: ReadonlyArray<number>
    readonly createdIds: ReadonlyArray<string>
    readonly decisions: SavedDecisions.Encoded
    readonly suggestions: ReadonlyArray<Suggestion.Encoded>
    readonly rowDetails?: ReadonlyArray<{
      readonly id: string
      readonly reasons: ReadonlyArray<RowReason.Encoded>
      readonly proposals: ReadonlyArray<Proposal.Encoded>
    }>
    readonly revision: number
    readonly progress: {
      readonly needsAtStart: number
      readonly needs: number
      readonly decision: number
      readonly cannot: number
      readonly ready: number
      readonly fixedRows: number
      readonly fixedCells: number
      readonly rows: number
    }
    readonly result: ImportResult.Encoded | null
    readonly history: ReadonlyArray<ImportEvent.Encoded>
    readonly takeBack: TakeBackState.Encoded
    readonly takenBack: ReadonlyArray<MatchTakeBack.Encoded>
    readonly legacyReview?: boolean
    readonly press: PressPicture.Encoded | null
  }
}

/**
 * What a request for suggestions did: what it stored, who answered and what happened, in lines
 *
 * **Details**
 *
 * What a request for suggestions did: what it stored this time, everything now stored for the import, who answered
 * (a model, or the rules with the reason no model did) and what happened in past-tense lines. Nothing in it has
 * changed a row: each suggestion waits in the review for the person.
 *
 * @category models
 */
export class SuggestOutcome extends S.Opaque<SuggestOutcome, { readonly brand: unique symbol }>()(
  S.Struct({
    made: S.Array(Suggestion).annotateKey({
      description: "The suggestions this request stored; empty when it added none"
    }),
    suggestions: S.Array(Suggestion).annotateKey({
      description: "Every suggestion now stored for the import: what `ImportView.suggestions` holds from now on"
    }),
    answeredBy: SuggestionAnswer.annotateKey({ description: "The model or rules that answered" }),
    lines: S.NonEmptyArray(
      SuggestionLine.annotateKey({ description: "One counted result of the request" })
    ).annotateKey({
      description: "What was suggested, refused or left open"
    })
  }).pipe(
    $I.annotate("SuggestOutcome", {
      description: "What a request for suggestions did: what it stored, who answered and what happened, in lines"
    })
  )
) {}
export declare namespace SuggestOutcome {
  /**
   * `SuggestOutcome` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly made: ReadonlyArray<Suggestion.Encoded>
    readonly suggestions: ReadonlyArray<Suggestion.Encoded>
    readonly answeredBy: SuggestionAnswer.Encoded
    readonly lines: readonly [SuggestionLine.Encoded, ...ReadonlyArray<SuggestionLine.Encoded>]
  }
}

/**
 * How many open imports the first screen is sent in full. Each one is sent with its review worked out (the same
 * review the screen runs, over every row of the file), so the list is capped and the rest are only counted.
 *
 * @category constants
 */
export const openImportsShown = 5

/**
 * The organization's imports nobody has confirmed yet, so the first screen can offer to continue or remove each
 *
 * @category models
 */
export class OpenImports extends S.Opaque<OpenImports, { readonly brand: unique symbol }>()(
  S.Struct({
    views: S.Array(ImportView)
      .check(S.isMaxLength(openImportsShown))
      .annotateKey({
        description: `The open imports, newest first, at most ${openImportsShown}`
      }),
    older: S.Natural.annotateKey({
      description: "How many more open imports there are, older than those in views. Zero when every one is shown"
    })
  }).pipe(
    $I.annotate("OpenImports", {
      description:
        "The organization's imports nobody has confirmed yet, so the first screen can offer to continue or remove each"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace OpenImports {
  /**
   * `OpenImports` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly views: ReadonlyArray<ImportView.Encoded>
    readonly older: number
  }
}

/**
 * How many past imports the Upload screen is sent. The rest are counted.
 *
 * @category constants
 */
export const pastImportsShown = 50

/**
 * The organization's confirmed imports, newest first, and how many older ones were left out
 *
 * **Details**
 *
 * What the catalog model's `PastImports` query answers: the newest confirmed imports and a count of the rest.
 *
 * @category models
 */
export class PastImportList extends S.Opaque<PastImportList, { readonly brand: unique symbol }>()(
  S.Struct({
    imports: S.Array(PastImport)
      .check(S.isMaxLength(pastImportsShown))
      .annotateKey({
        description: `The confirmed imports, last confirmed first, at most ${pastImportsShown}`
      }),
    older: S.Natural.annotateKey({ description: "How many more there are, older than those listed. Zero when all are" })
  }).pipe(
    $I.annotate("PastImportList", {
      description: "The organization's confirmed imports, newest first, and how many older ones were left out"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace PastImportList {
  /**
   * `PastImportList` on the wire.
   *
   * @category models
   */
  export interface Encoded {
    readonly imports: ReadonlyArray<PastImport.Encoded>
    readonly older: number
  }
}
