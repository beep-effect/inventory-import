/**
 * What the matches of one import put out of force, as the screen and the projection that writes the decisions read
 * it: what each row reads as with those parts left out, and the parts themselves.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import type { RowDecisionFlags } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"

import { $I } from "../../internal/identity.ts"
import { TakenBack } from "./TakenBack.value.ts"

/**
 * What the matches of one import put out of force
 *
 * **Details**
 *
 * `reads`: each row as it reads now, its own decision and then every act on a group in force over it, oldest first,
 * each without the parts a match took back. `takenBack`: those parts, by match, row, field and kind, and whose each
 * was.
 *
 * @see {@link OutOfForce.Encoded} for the `reads` and `takenBack` fields
 * @category models
 */
export class OutOfForce extends S.Opaque<OutOfForce, { readonly brand: unique symbol }>()(
  S.Struct({
    reads: SavedDecisions.pipe(
      S.annotateKey({ description: "Each row as it reads now, without the parts a match took back" })
    ),
    takenBack: S.Array(TakenBack.pipe(S.annotateKey({ description: "One part a match took back" }))).pipe(
      S.annotateKey({ description: "Every part a match put out of force, oldest match first" })
    )
  }).pipe($I.annotate("OutOfForce", { description: "What the matches of one import put out of force" }))
) {}
export declare namespace OutOfForce {
  /**
   * The `OutOfForce` shape as it is encoded.
   *
   * @see {@link OutOfForce} for the schema that checks the `reads` and `takenBack` fields
   * @category models
   */
  export interface Encoded {
    readonly reads: { readonly [row: string]: RowDecisionFlags.Encoded }
    readonly takenBack: ReadonlyArray<TakenBack.Encoded>
  }
}
