/**
 * An import as the screens read it: its view, the suggestions a request stored, and the open and the past imports.
 * Every number here is read back from what is stored.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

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
import { OpenImportLine } from "./values/OpenImportLine.value.ts"
import { PastImport } from "./values/PastImport.value.ts"
import { Proposal } from "./values/Proposal.value.ts"
import { RowReason } from "./values/RowReason.value.ts"
import { SavedDecisions } from "./values/SavedDecisions.value.ts"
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
 * @see {@link ImportView.Encoded} for fields such as `id` and `fileName`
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
        "The organization's items whose SKU stands in a cell of this file, whichever column it is in: the review skips a row that says the same, and asks about one that says something else. An item stored under a SKU that only a person typed is not among them, and `progress` counts that row as one that cannot be imported"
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
        proposals: S.Array(Proposal).annotateKey({ description: "Changes offered on this row at this change" })
      })
    )
      .annotateKey({ description: "Requested rows present in the review, once each in file order" })
      .pipe(emptyWhenLeftOut({ empty: [], isEmpty: A.isReadonlyArrayEmpty })),
    change: S.Int.annotateKey({
      description:
        "The import's last change this view was read at: goes up with everything done to the import, a decision, a confirm and a take-back included. Of two views the one with the later change is the newer",
      examples: [12]
    }),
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
    press: PressPicture.pipe(
      nullAsNone({
        description:
          "What a press of Confirm, Take back or Remove names, as the server read it with this view: send `seen` with each, and `shown` with Confirm. Null when the picture is unavailable"
      }),
      S.withConstructorDefault(Effect.succeedNone)
    ),
    alreadyTakenBack: S.Boolean.pipe(
      S.withConstructorDefault(Effect.succeed(false)),
      S.annotateKey({
        description:
          "This view answers a press of Take back that did nothing, because another press had taken the import back before it; false in every other answer"
      })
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
   * @see {@link ImportView} for the schema that checks fields such as `id` and `fileName`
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
    readonly change: number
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
    readonly press: PressPicture.Encoded | null
    readonly alreadyTakenBack: boolean
  }
}

/**
 * How many open imports the first screen lists. The rest are only counted: the screen asks for the count of rows left
 * to decide of each one listed, and the server works that count out over every row of the file.
 *
 * @category constants
 */
export const openImportsShown = 5

/**
 * The organization's imports open for review, so the first screen can offer to continue or remove each
 *
 * **Details**
 *
 * How many rows of each are left to decide is not here: that count is read with the import (`ImportView.progress`).
 *
 * @see {@link OpenImports.Encoded} for the `imports` and `older` fields
 * @category models
 */
export class OpenImports extends S.Opaque<OpenImports, { readonly brand: unique symbol }>()(
  S.Struct({
    imports: S.Array(OpenImportLine)
      .check(S.isMaxLength(openImportsShown))
      .annotateKey({
        description: `The open imports, newest first, at most ${openImportsShown}`
      }),
    older: S.Natural.annotateKey({
      description: "How many more open imports there are, older than those in imports. Zero when every one is listed"
    })
  }).pipe(
    $I.annotate("OpenImports", {
      description:
        "The organization's imports open for review, so the first screen can offer to continue or remove each"
    })
  )
) {
  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace OpenImports {
  /**
   * `OpenImports` on the wire.
   *
   * @see {@link OpenImports} for the schema that checks the `imports` and `older` fields
   * @category models
   */
  export interface Encoded {
    readonly imports: ReadonlyArray<OpenImportLine.Encoded>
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
 * @see {@link PastImportList.Encoded} for the `imports` and `older` fields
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
   * @see {@link PastImportList} for the schema that checks the `imports` and `older` fields
   * @category models
   */
  export interface Encoded {
    readonly imports: ReadonlyArray<PastImport.Encoded>
    readonly older: number
  }
}
