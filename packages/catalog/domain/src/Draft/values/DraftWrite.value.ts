/**
 * What one input of `DraftRows` writes for its import, as `DraftStore.write` is handed it. The one thing not to break:
 * every write carries the place of the event it came from, so a write handed twice is written once.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { TakenBack } from "../../Import/values/TakenBack.value.ts"
import { ImportKey } from "../../values/ImportKey.id.ts"
import { RowKey } from "../../values/RowKey.id.ts"
import { DecisionHistory } from "./DecisionHistory.value.ts"
import { DecisionRow } from "./DecisionRow.value.ts"
import { DraftActivity } from "./DraftActivity.value.ts"
import { DraftFact } from "./DraftFact.value.ts"
import { DraftMatchActivity } from "./DraftMatchActivity.value.ts"
import { DraftPlace } from "./DraftPlace.value.ts"
import { DraftStart } from "./DraftStart.value.ts"
import { HistoryRow } from "./HistoryRow.value.ts"
import { InputPlace } from "./InputPlace.value.ts"

/**
 * **Details**
 *
 * What one input of `DraftRows` writes for its import: the facts it adds, the decisions of the rows it touched (and
 * the rows that hold none now), the act it adds to the history, the parts a match took back that it names, and the
 * import's place after it. Staging adds the draft's start and upload Activity. Reopening and removal add their
 * Activity, and removal clears the draft's stored rows. Each match whose place the input passed adds its "Matched a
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
    start: DraftStart.pipe(S.OptionFromOptionalKey),
    activity: DraftActivity.pipe(S.OptionFromOptionalKey, S.withConstructorDefault(Effect.succeedNone)),
    matched: S.Array(DraftMatchActivity).pipe(
      S.annotateKey({ description: "The Activity line of each match whose place this input passed" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    fromUpload: S.Boolean.pipe(
      S.annotateKey({ description: "Whether staging must consume an unfinished upload" }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    ),
    removes: S.Boolean.pipe(
      S.annotateKey({ description: "Whether this write removes the import's draft rows" }),
      S.withConstructorDefault(Effect.succeed(false)),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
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
  }).annotate({ description: "What one input of an import's review writes" })
) {}
/**
 * The encoded side of `DraftWrite`: the same fields.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DraftWrite {
  export interface Encoded {
    readonly importId: string
    readonly start?: DraftStart.Encoded
    readonly activity?: DraftActivity.Encoded
    readonly matched?: ReadonlyArray<DraftMatchActivity.Encoded>
    readonly fromUpload?: boolean
    readonly removes?: boolean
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
