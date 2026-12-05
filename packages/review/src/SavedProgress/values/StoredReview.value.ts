/**
 * The review region's decisions with their undo and redo history, as the saved progress stores them. Its identity is
 * the one it had in `SavedProgress.schema.ts`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { ReviewDecisionFromFlags } from "../../Draft/values/ReviewDecisionFromFlags.value.ts"
import { RowKey } from "../../Draft/values/RowKey.value.ts"
import { undoStepsKept } from "../../Draft/values/UndoStep.value.ts"
import { $I } from "../../internal/identity.ts"
import { StoredStep } from "./StoredStep.value.ts"

/**
 * The person's decisions on the review and the undo and redo history behind them
 *
 * **Details**
 *
 * The review region's decisions, undo history and redo history as stored (`ReviewDraft`). `redo` is optional on the
 * stored side so a draft saved before redo existed still decodes, with nothing to redo.
 *
 * @category models
 */
export class StoredReview extends S.Opaque<StoredReview, { readonly brand: unique symbol }>()(
  S.Struct({
    decisions: S.Record(RowKey, ReviewDecisionFromFlags).pipe(
      S.annotateKey({ description: "Each row's decision, by row id" })
    ),
    undo: S.Array(StoredStep)
      .check(S.isMaxLength(undoStepsKept))
      .pipe(S.annotateKey({ description: "The steps an undo takes back, the latest last" })),
    redo: S.Array(StoredStep)
      .check(S.isMaxLength(undoStepsKept))
      .pipe(
        S.annotateKey({ description: "The steps a redo puts back, the latest last" }),
        S.withDecodingDefaultTypeKey(Effect.succeed([])),
        S.withConstructorDefault(Effect.succeed([]))
      )
  }).pipe(
    $I.annotate("StoredReview", {
      description: "The person's decisions on the review and the undo and redo history behind them"
    })
  )
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
  )
}
export declare namespace StoredReview {
  /**
   * `StoredReview` as it is stored.
   *
   * @category models
   */
  export interface Encoded {
    readonly decisions: { readonly [row: string]: ReviewDecisionFromFlags.Encoded }
    readonly undo: ReadonlyArray<StoredStep.Encoded>
    readonly redo?: ReadonlyArray<StoredStep.Encoded>
  }
}
