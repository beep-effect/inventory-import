/**
 * Every decision of one import's review with the matching it was made on: each row's own decision and every act on a
 * group, as their instances hold them. The one thing not to break: a decision is made whole on one matching, so each
 * part of it carries that one number.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { RowDecisionFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"

import { Part } from "../../Review/values/Part.value.ts"
import { Change } from "../../values/Change.value.ts"

// Every decision of one import's review with the matching it was made on: each row's own decision and every act on a
// group, as their instances hold them. A decision is made whole on one matching (an act is taken only on the matching
// now, or refused `MatchedSince`), so each part of it was made on that matching and none needs a number of its own.
const matchingMadeOn = S.Int.check(S.isGreaterThanOrEqualTo(0))

/**
 * **Details**
 *
 * `own`: each decided row's own decision, the change that recorded it and the matching it was made on. `groups`: every
 * act on a group, its change, the change that took it back (0 while it is in force), the matching it was made on and
 * its rows split by the exact patch each got.
 *
 * @category models
 * @since 0.0.0
 */
export class DecisionsMade extends S.Opaque<DecisionsMade, { readonly brand: unique symbol }>()(
  S.Struct({
    own: S.Record(
      S.String,
      S.Struct({
        change: Change.pipe(S.annotateKey({ description: "The change that recorded the decision" })),
        madeOn: matchingMadeOn.pipe(S.annotateKey({ description: "The import's matching it was made on" })),
        decision: RowDecision.pipe(S.annotateKey({ description: "The row's own decision, as its instance holds it" }))
      }).annotate({ description: "One row's own decision and the matching it was made on" })
    ).pipe(S.annotateKey({ description: "Each decided row's own decision, by row id" })),
    groups: S.Array(
      S.Struct({
        change: Change.pipe(S.annotateKey({ description: "The group act's own change" })),
        undoneAt: Change.pipe(S.annotateKey({ description: "The change that took it back; 0 while it is in force" })),
        madeOn: matchingMadeOn.pipe(S.annotateKey({ description: "The import's matching it was made on" })),
        parts: S.Array(Part.pipe(S.annotateKey({ description: "Some rows and their one patch" }))).pipe(
          S.annotateKey({ description: "The group's rows, split by the exact patch each got" })
        )
      }).annotate({ description: "One act on a group and the matching it was made on" })
    ).pipe(S.annotateKey({ description: "Every act on a group of the import, in any order" }))
  }).annotate({ description: "Every decision of one import's review, with the matching it was made on" })
) {}
/**
 * The encoded side of `DecisionsMade`: the same fields, each decision and patch encoded.
 *
 * @category models
 * @since 0.0.0
 */
export declare namespace DecisionsMade {
  export interface Encoded {
    readonly own: {
      readonly [row: string]: {
        readonly change: number
        readonly madeOn: number
        readonly decision: RowDecisionFlags.Encoded
      }
    }
    readonly groups: ReadonlyArray<{
      readonly change: number
      readonly undoneAt: number
      readonly madeOn: number
      readonly parts: ReadonlyArray<{
        readonly patch:
          | { readonly kind: "accept"; readonly column: string; readonly lift: boolean }
          | { readonly kind: "edit"; readonly column: string; readonly value: string }
          | { readonly kind: "leaveOut" }
          | { readonly kind: "keep" }
          | { readonly kind: "putBack" }
          | { readonly kind: "revert"; readonly column: string }
          | { readonly kind: "stored"; readonly choice: "keep" | "replace" }
        readonly rows: ReadonlyArray<string>
      }>
    }>
  }
}
/**
 * One row's own decision, as `DecisionsMade` holds it.
 *
 * @category models
 * @since 0.0.0
 */
export type OwnMade = DecisionsMade["own"][string]
/**
 * One act on a group, as `DecisionsMade` holds it.
 *
 * @category models
 * @since 0.0.0
 */
export type GroupMade = DecisionsMade["groups"][number]
