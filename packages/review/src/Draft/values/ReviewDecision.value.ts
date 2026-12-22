/**
 * What the person decided about one row, as the region holds it. The stored form is the flag object drafts have always
 * held (`DecisionFlags`, `ReviewDecisionFromFlags`), so a draft saved by an older build still restores; only the
 * decoded side is a tagged union. Its identity is the one it had in `ReviewDecision.schema.ts`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { CellText } from "./CellText.value.ts"
import { ColumnKey } from "./ColumnKey.value.ts"
import { RowPlace, isKept, isLeftOut, open } from "./RowPlace.value.ts"

/**
 * What the person decided about one row
 *
 * **Details**
 *
 * What the person decided about one row: its place, the fixes they accepted or undid by column, and the values they
 * typed by column. Built with `ReviewDecision.make`; every part but none starts empty.
 *
 * @see {@link ReviewDecision.Encoded} for fields such as `place` and `accepted`
 * @see {@link RowPlace} for the possible states of a row
 * @category models
 */
export class ReviewDecision extends S.Opaque<ReviewDecision, { readonly brand: unique symbol }>()(
  S.Struct({
    place: RowPlace.pipe(
      S.annotateKey({ description: "Where the row stands by the person's own word" }),
      S.withConstructorDefault(Effect.succeed(open))
    ),
    accepted: S.Array(ColumnKey).pipe(
      S.annotateKey({ description: "Columns whose proposed fix the person accepted" }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    reverted: S.Array(ColumnKey).pipe(
      S.annotateKey({ description: "Columns whose applied fix the person undid" }),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    edits: S.Record(ColumnKey, CellText).pipe(
      S.annotateKey({ description: "Values the person typed, by column" }),
      S.withConstructorDefault(Effect.succeed({}))
    )
  }).pipe($I.annotate("ReviewDecision", { description: "What the person decided about one row" }))
) {
  /** True when the decision says nothing: open, nothing accepted, undone or typed. */
  static readonly isEmpty = (decision: ReviewDecision): boolean =>
    RowPlace.guards.Open(decision.place) &&
    A.isReadonlyArrayEmpty(decision.accepted) &&
    A.isReadonlyArrayEmpty(decision.reverted) &&
    R.isEmptyReadonlyRecord(decision.edits)

  /** Whether the person has said anything about the row: proposals and group actions leave such rows alone. */
  static readonly decidedByPerson = (decision: O.Option<ReviewDecision>): boolean =>
    O.exists(decision, (decision) => !ReviewDecision.isEmpty(decision))

  /** A keep, leave-out or typed value protects a rival from being left out by another row's keep. */
  static readonly protectsRival = (decision: O.Option<ReviewDecision>): boolean =>
    O.exists(decision, (d) => isKept(d.place) || isLeftOut(d.place) || !R.isEmptyReadonlyRecord(d.edits))
}
export declare namespace ReviewDecision {
  /**
   * The encoded form accepted by the `ReviewDecision` schema.
   *
   * @see {@link ReviewDecision} for the schema that checks fields such as `place` and `accepted`
   * @category models
   */
  export interface Encoded {
    readonly place: RowPlace.Encoded
    readonly accepted: ReadonlyArray<ColumnKey.Encoded>
    readonly reverted: ReadonlyArray<ColumnKey.Encoded>
    readonly edits: { readonly [column: string]: CellText.Encoded }
  }
}
