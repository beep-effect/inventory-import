/**
 * A move of a held row.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * What the held row does when focus leaves it: goes, the table no longer holding it; leaves the table's query; moves
 * into another group (named); or moves in the order.
 *
 * @category models
 */
export const HeldMove = S.TaggedUnion({
  Removed: {},
  Leaves: {},
  Regroups: {
    group: S.String.pipe(S.annotateKey({ description: "The group it moves into, as its heading names it." }))
  },
  Reorders: {}
}).pipe($I.annotate("HeldMove", { description: "What an edited row held in place does when focus leaves it." }))

/**
 * Runtime type of {@link HeldMove}.
 *
 * @category models
 */
export type HeldMove = typeof HeldMove.Type

/**
 * Companion namespace for {@link HeldMove}.
 *
 * @category type-level
 */
export declare namespace HeldMove {
  /**
   * Encoded form of {@link HeldMove}.
   *
   * @category type-level
   */
  export type Encoded =
    | { readonly _tag: "Removed" }
    | { readonly _tag: "Leaves" }
    | { readonly _tag: "Regroups"; readonly group: string }
    | {
        readonly _tag: "Reorders"
      }
}
