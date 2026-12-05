/**
 * `ReviewDraft`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { DraftStep } from "./DraftStep.value.ts"
import { SavedDecisions } from "./SavedDecisions.value.ts"

/**
 * The decisions and the undo history behind them, as JSON-safe data
 *
 * **Details**
 *
 * The decisions and the undo history behind them, as JSON-safe data (`toDraft`, `fromDraft`).
 *
 * @category models
 */
export class ReviewDraft extends S.Opaque<ReviewDraft, { readonly brand: unique symbol }>()(
  S.Struct({
    decisions: SavedDecisions.pipe(S.annotateKey({ description: "Each row's decision, by row id" })),
    undo: S.Array(DraftStep).pipe(S.annotateKey({ description: "The steps an undo takes back, the latest last" })),
    redo: S.Array(DraftStep).pipe(
      S.annotateKey({
        description: "Steps taken back and not yet redone. Absent in a draft from before redo existed."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed([])),
      S.withConstructorDefault(Effect.succeed([]))
    )
  }).pipe(
    $I.annotate("ReviewDraft", { description: "The decisions and the undo history behind them, as JSON-safe data" })
  )
) {}
export declare namespace ReviewDraft {
  /**
   * `ReviewDraft` as it is encoded.
   *
   * @category models
   */
  export interface Encoded {
    readonly decisions: SavedDecisions.Encoded
    readonly undo: ReadonlyArray<DraftStep.Encoded>
    readonly redo?: ReadonlyArray<DraftStep.Encoded>
  }
}
