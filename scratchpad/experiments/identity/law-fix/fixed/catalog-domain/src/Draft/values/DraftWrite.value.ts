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
 * Which kind of input a write is.
 *
 * @category models
 * @since 0.0.0
 */
export const DraftWriteKindName = LiteralKit(["staged", "acted", "reopened", "removed"]).pipe($I.annotate("DraftWriteKindName", {
  description: "Whether a write stages the import, records an act, reopens it or removes it"
}))
/**
 * The decoded value of `DraftWriteKindName`.
 *
 * @category models
 * @since 0.0.0
 */
export type DraftWriteKindName = typeof DraftWriteKindName.Type
/** `DraftWriteKindName` in memory. */
export declare namespace DraftWriteKindName {
  export type Encoded = "staged" | "acted" | "reopened" | "removed"
}

/**
 * A write that stages the import: the draft's start, and whether staging must consume an unfinished upload.
 *
 * @category models
 * @since 0.0.0
 */
export class StagedWrite extends S.Opaque<StagedWrite, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("staged"),
    start: DraftStart,
    fromUpload: S.Boolean.pipe(S.annotateKey({ description: "Whether staging must consume an unfinished upload" }))
  }).pipe($I.annotate("StagedWrite", { description: "A write that stages the import" }))
) {}
/** `StagedWrite` in memory. */
export declare namespace StagedWrite {
  export interface Encoded {
    readonly kind: "staged"
    readonly start: DraftStart.Encoded
    readonly fromUpload: boolean
  }
}

/**
 * A write of an ordinary input: an act, an undo, a match, a confirm.
 *
 * @category models
 * @since 0.0.0
 */
export class ActedWrite extends S.Opaque<ActedWrite, { readonly brand: unique symbol }>()(
  S.Struct({ kind: S.tag("acted") }).pipe($I.annotate("ActedWrite", {
    description: "A write of an ordinary input of the review"
  }))
) {}
/** `ActedWrite` in memory. */
export declare namespace ActedWrite {
  export interface Encoded {
    readonly kind: "acted"
  }
}

/**
 * A write that reopens the import, with its Activity line.
 *
 * @category models
 * @since 0.0.0
 */
export class ReopenedWrite extends S.Opaque<ReopenedWrite, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("reopened"),
    activity: DraftActivity
  }).pipe($I.annotate("ReopenedWrite", { description: "A write that reopens the import" }))
) {}
/** `ReopenedWrite` in memory. */
export declare namespace ReopenedWrite {
  export interface Encoded {
    readonly kind: "reopened"
    readonly activity: DraftActivity.Encoded
  }
}

/**
 * A write that removes the import: its Activity line, and the draft's stored rows cleared.
 *
 * @category models
 * @since 0.0.0
 */
export class RemovedWrite extends S.Opaque<RemovedWrite, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("removed"),
    activity: DraftActivity
  }).pipe($I.annotate("RemovedWrite", { description: "A write that removes the import's draft rows" }))
) {}
/** `RemovedWrite` in memory. */
export declare namespace RemovedWrite {
  export interface Encoded {
    readonly kind: "removed"
    readonly activity: DraftActivity.Encoded
  }
}

/**
 * Which kind of input a write is, with what that kind alone carries, read with the union's own `match` and `guards`.
 *
 * @category models
 * @since 0.0.0
 */
export const DraftWriteKind = DraftWriteKindName.mapMembers(() =>
  Tuple.make(StagedWrite, ActedWrite, ReopenedWrite, RemovedWrite)
).pipe(S.toTaggedUnion("kind"))
/**
 * The decoded value of `DraftWriteKind`.
 *
 * @category models
 * @since 0.0.0
 */
export type DraftWriteKind = typeof DraftWriteKind.Type
/** `DraftWriteKind` in memory. */
export declare namespace DraftWriteKind {
  export type Encoded = StagedWrite.Encoded | ActedWrite.Encoded | ReopenedWrite.Encoded | RemovedWrite.Encoded
}

/**
 * **Details**
 *
 * What one input of `DraftRows` writes for its import: the facts it adds, the decisions of the rows it touched (and
 * the rows that hold none now), the act it adds to the history, the parts a match took back that it names, and the
 * import's place after it. Its `kind` says which input it is: staging adds the draft's start and upload Activity,
 * reopening and removal add their Activity, and removal clears the draft's stored rows. Each match whose place the input passed adds its "Matched a
 * column" line, keyed by the match itself, so the line is written once however often it is handed.
 *
 * **Gotchas**
 *
 * `place` and `at` carry no key annotation: annotating an `S.Opaque` field rebuilds it as its plain struct.
 *
 * @category models
 * @since 0.0.0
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
    decisionHistory: S.Array(DecisionHistory).annotateKey({ description: "The review history through this place" }),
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
    O.liftPredicate(write.kind, DraftWriteKind.guards.staged).pipe(O.map((staged) => staged.start))

  /** The import's Activity lines the write adds: the upload's for a staging, the reopen's or the removal's. */
  static readonly linesOf = (write: DraftWrite): ReadonlyArray<DraftUploadActivity | DraftActivity> =>
    DraftWriteKind.match(write.kind, {
      staged: ({ start }) => A.of<DraftUploadActivity | DraftActivity>(start.activity),
      acted: () => A.empty(),
      reopened: ({ activity }) => A.of(activity),
      removed: ({ activity }) => A.of(activity)
    })
}
/**
 * The encoded side of `DraftWrite`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftWrite {
  export interface Encoded {
    readonly importId: string
    readonly kind: DraftWriteKind.Encoded
    readonly matched?: ReadonlyArray<DraftMatchActivity.Encoded>
    readonly decisionHistory: ReadonlyArray<DecisionHistory.Encoded>
    readonly place: InputPlace.Encoded
    readonly facts: ReadonlyArray<DraftFact.Encoded>
    readonly decisions: ReadonlyArray<DecisionRow.Encoded>
    readonly cleared: ReadonlyArray<string>
    readonly history: ReadonlyArray<HistoryRow.Encoded>
    readonly takenBack: ReadonlyArray<TakenBack.Encoded>
    readonly at: DraftPlace.Encoded
  }
}
