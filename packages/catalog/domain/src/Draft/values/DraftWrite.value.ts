/**
 * What one input of `DraftRows` writes for its import, as `DraftStore.write` is handed it. The one thing not to break:
 * every write carries the place of the event it came from, so a write handed twice is written once.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { TakenBack } from "../../Import/values/TakenBack.value.ts"
import { $I } from "../../internal/identity.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { RowKey } from "../../values/RowKey.id.ts"
import { DecisionHistory } from "./DecisionHistory.value.ts"
import { DecisionRow } from "./DecisionRow.value.ts"
import { DraftActivity } from "./DraftActivity.value.ts"
import { DraftFact } from "./DraftFact.value.ts"
import { DraftMatchActivity } from "./DraftMatchActivity.value.ts"
import { DraftPlace } from "./DraftPlace.value.ts"
import { DraftStart } from "./DraftStart.value.ts"
import type { DraftUploadActivity } from "./DraftUploadActivity.value.ts"
import { HistoryRow } from "./HistoryRow.value.ts"
import { InputPlace } from "./InputPlace.value.ts"

/**
 * Whether a write stages the import, records an act, reopens it or removes it
 *
 * @see {@link DraftWriteKindName.Encoded} for the input alternatives including `"Staged"` and `"Acted"`
 * @category models
 */
export const DraftWriteKindName = LiteralKit(["Staged", "Acted", "Reopened", "Removed"]).pipe(
  $I.annotate("DraftWriteKindName", {
    description: "Whether a write stages the import, records an act, reopens it or removes it"
  })
)
export type DraftWriteKindName = typeof DraftWriteKindName.Type
export declare namespace DraftWriteKindName {
  /**
   * The `DraftWriteKindName` shape as it is encoded.
   *
   * @see {@link DraftWriteKindName} for the schema that distinguishes the cases including `"Staged"` and `"Acted"`
   * @category models
   */
  export type Encoded = "Staged" | "Acted" | "Reopened" | "Removed"
}

/**
 * A write that stages the import
 *
 * **Details**
 *
 * A write that stages the import: the draft's start, and whether staging must consume an unfinished upload.
 *
 * @see {@link StagedWrite.Encoded} for fields such as `kind` and `start`
 * @category models
 */
export class StagedWrite extends S.Opaque<StagedWrite, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Staged"),
    start: DraftStart,
    fromUpload: S.Boolean.pipe(S.annotateKey({ description: "Whether staging must consume an unfinished upload" }))
  }).pipe($I.annotate("StagedWrite", { description: "A write that stages the import" }))
) {}
export declare namespace StagedWrite {
  /**
   * The `StagedWrite` shape as it is encoded.
   *
   * @see {@link StagedWrite} for the schema that checks fields such as `kind` and `start`
   * @category models
   */
  export interface Encoded {
    readonly kind: "Staged"
    readonly start: DraftStart.Encoded
    readonly fromUpload: boolean
  }
}

/**
 * A write of an ordinary input of the review
 *
 * **Details**
 *
 * A write of an ordinary input: an act, an undo, a match, a confirm.
 *
 * @see {@link ActedWrite.Encoded} for the `kind` field
 * @category models
 */
export class ActedWrite extends S.Opaque<ActedWrite, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("Acted") }).pipe(
    $I.annotate("ActedWrite", {
      description: "A write of an ordinary input of the review"
    })
  )
) {}
export declare namespace ActedWrite {
  /**
   * The `ActedWrite` shape as it is encoded.
   *
   * @see {@link ActedWrite} for the schema that checks the `kind` field
   * @category models
   */
  export interface Encoded {
    readonly kind: "Acted"
  }
}

/**
 * A write that reopens the import
 *
 * **Details**
 *
 * A write that reopens the import, with its Activity line.
 *
 * @see {@link ReopenedWrite.Encoded} for the `kind` and `activity` fields
 * @category models
 */
export class ReopenedWrite extends S.Opaque<ReopenedWrite, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Reopened"),
    activity: DraftActivity
  }).pipe($I.annotate("ReopenedWrite", { description: "A write that reopens the import" }))
) {}
export declare namespace ReopenedWrite {
  /**
   * The `ReopenedWrite` shape as it is encoded.
   *
   * @see {@link ReopenedWrite} for the schema that checks the `kind` and `activity` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Reopened"
    readonly activity: DraftActivity.Encoded
  }
}

/**
 * A write that removes the import's draft rows
 *
 * **Details**
 *
 * A write that removes the import: its Activity line, and the draft's stored rows cleared.
 *
 * @see {@link RemovedWrite.Encoded} for the `kind` and `activity` fields
 * @category models
 */
export class RemovedWrite extends S.Opaque<RemovedWrite, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("Removed"),
    activity: DraftActivity
  }).pipe($I.annotate("RemovedWrite", { description: "A write that removes the import's draft rows" }))
) {}
export declare namespace RemovedWrite {
  /**
   * The `RemovedWrite` shape as it is encoded.
   *
   * @see {@link RemovedWrite} for the schema that checks the `kind` and `activity` fields
   * @category models
   */
  export interface Encoded {
    readonly kind: "Removed"
    readonly activity: DraftActivity.Encoded
  }
}

/**
 * Which kind of input a write is, with what that kind alone carries, read with the union's own `match` and `guards`.
 *
 * @see {@link DraftWriteKind.Encoded} for the input alternatives including `StagedWrite.Encoded` and `ActedWrite.Encoded`
 * @category models
 */
export const DraftWriteKind = DraftWriteKindName.mapMembers(() =>
  Tuple.make(StagedWrite, ActedWrite, ReopenedWrite, RemovedWrite)
).pipe(
  $I.annotate("DraftWriteKind", {
    description:
      "Which kind of input a write is, with what that kind alone carries, read with the union's own `match` and `guards`."
  }),
  S.toTaggedUnion("kind")
)
export type DraftWriteKind = typeof DraftWriteKind.Type
export declare namespace DraftWriteKind {
  /**
   * The `DraftWriteKind` shape as it is encoded.
   *
   * @see {@link DraftWriteKind} for the schema that distinguishes the cases including `StagedWrite.Encoded` and `ActedWrite.Encoded`
   * @category models
   */
  export type Encoded = StagedWrite.Encoded | ActedWrite.Encoded | ReopenedWrite.Encoded | RemovedWrite.Encoded
}

/**
 * What one input of an import's review writes
 *
 * **Details**
 *
 * What one input of `DraftRows` writes for its import: the facts it adds, the decisions of the rows it touched
 * (and the rows that hold none now), the act it adds to the history, the parts a match took back that it names,
 * and the import's place after it. A batch's writes are made all at once, so its last one carries the touched rows and
 * the review history for all of them. Its {@link DraftWriteKind} identifies the input. Staging adds the draft's start
 * and upload Activity, reopening and removal add their Activity, and removal clears the draft's stored rows. Each
 * match whose place the input passed adds its "Matched a column" line, keyed by the match itself, so the line is
 * written once however often it is handed.
 *
 * **Gotchas**
 *
 * `place` and `at` carry no key annotation: annotating an `S.Opaque` field rebuilds it as its plain struct.
 *
 * @see {@link DraftWrite.Encoded} for fields such as `importId` and `kind`
 * @category models
 */
export class DraftWrite extends S.Opaque<DraftWrite, { readonly brand: unique symbol }>()(
  S.Struct({
    importId: ImportKey.pipe(S.annotateKey({ description: "The import written" })),
    kind: DraftWriteKind.pipe(
      S.annotateKey({ description: "Which kind of input this is, with what it alone carries" })
    ),
    matched: S.Array(DraftMatchActivity).pipe(
      S.annotateKey({ description: "The Activity line of each match whose place this input passed" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    decisionHistory: S.Array(DecisionHistory).pipe(
      S.OptionFromOptionalKey,
      S.annotateKey({
        description: "The whole review history through this place; none when a later write of the same batch brings it"
      })
    ),
    place: InputPlace,
    facts: S.Array(DraftFact).pipe(S.annotateKey({ description: "The facts the input adds" })),
    decisions: S.Array(DecisionRow).pipe(S.annotateKey({ description: "Each touched row's decision as it reads now" })),
    cleared: S.Array(RowKey).pipe(S.annotateKey({ description: "The touched rows that hold no decision now" })),
    history: S.Array(HistoryRow).pipe(S.annotateKey({ description: "The act on a row the input adds" })),
    takenBack: S.Array(TakenBack).pipe(
      S.annotateKey({ description: "The parts a match took back that the input names, the match's place passed" })
    ),
    at: DraftPlace
  }).pipe($I.annotate("DraftWrite", { description: "What one input of an import's review writes" }))
) {
  /** The draft's start a staging write carries; none for every other kind. */
  static readonly startOf = (write: DraftWrite): O.Option<DraftStart> =>
    O.liftPredicate(write.kind, DraftWriteKind.guards.Staged).pipe(O.map((staged) => staged.start))

  /** The import's Activity lines the write adds: the upload's for a staging, the reopen's or the removal's. */
  static readonly linesOf = (write: DraftWrite): ReadonlyArray<DraftUploadActivity | DraftActivity> =>
    DraftWriteKind.match(write.kind, {
      Staged: ({ start }) => A.of<DraftUploadActivity | DraftActivity>(start.activity),
      Acted: () => A.empty(),
      Reopened: ({ activity }) => A.of(activity),
      Removed: ({ activity }) => A.of(activity)
    })

  static readonly is = S.is(this)
}
export declare namespace DraftWrite {
  /**
   * The `DraftWrite` shape as it is encoded.
   *
   * @see {@link DraftWrite} for the schema that checks fields such as `importId` and `kind`
   * @category models
   */
  export interface Encoded {
    readonly importId: string
    readonly kind: DraftWriteKind.Encoded
    readonly matched?: ReadonlyArray<DraftMatchActivity.Encoded>
    readonly decisionHistory?: ReadonlyArray<DecisionHistory.Encoded>
    readonly place: InputPlace.Encoded
    readonly facts: ReadonlyArray<DraftFact.Encoded>
    readonly decisions: ReadonlyArray<DecisionRow.Encoded>
    readonly cleared: ReadonlyArray<string>
    readonly history: ReadonlyArray<HistoryRow.Encoded>
    readonly takenBack: ReadonlyArray<TakenBack.Encoded>
    readonly at: DraftPlace.Encoded
  }
}
