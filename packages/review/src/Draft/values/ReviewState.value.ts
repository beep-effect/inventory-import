/**
 * `ReviewState`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { ReviewDecision } from "./ReviewDecision.value.ts"
import { RowKey } from "./RowKey.value.ts"
import { UndoStep } from "./UndoStep.value.ts"

/**
 * The person's decisions and the history behind them
 *
 * **Details**
 *
 * Everything the person has decided so far, with the history that takes it back and puts it in force again.
 *
 * @see {@link ReviewState.Encoded} for fields such as `decisions` and `undo`
 * @category models
 */
export const ReviewState = S.Struct({
  decisions: S.HashMap(RowKey, ReviewDecision).pipe(S.annotateKey({ description: "Each decided row's decision" })),
  undo: S.Array(UndoStep).pipe(
    S.annotateKey({ description: "The steps an undo takes back, the latest last" }),
    S.withConstructorDefault(Effect.succeed([]))
  ),
  redo: S.Array(UndoStep).pipe(
    S.annotateKey({
      description:
        "Steps taken back, the latest last: a redo puts the last one in force again. Any new decision empties it. " +
        "Each is shaped like an undo step: `before` holds the decisions its rows had when it was undone."
    }),
    S.withConstructorDefault(Effect.succeed([]))
  )
}).pipe(
  $I.annotate("ReviewState", { description: "The person's decisions and the history behind them" }),
  withStatics((schema) => ({ empty: schema.make({ decisions: HashMap.empty() }) }))
)

export type ReviewState = typeof ReviewState.Type
export declare namespace ReviewState {
  /**
   * `ReviewState` as it is encoded.
   *
   * @see {@link ReviewState} for the schema that checks fields such as `decisions` and `undo`
   * @category models
   */
  export interface Encoded {
    readonly decisions: HashMap.HashMap<RowKey.Encoded, ReviewDecision.Encoded>
    readonly undo: ReadonlyArray<UndoStep.Encoded>
    readonly redo: ReadonlyArray<UndoStep.Encoded>
  }
}
