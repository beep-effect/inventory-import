/**
 * Names the database that keeps a change log, so positions from one log are never read against another.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * One life of an organization's change log: 32 lowercase hexadecimal digits, drawn at random
 *
 * **Details**
 *
 * A replaced database starts its positions again. Its new source id tells a reader that the old positions mean
 * nothing there and that the copy must be built again. A database trigger can draw this form without help from code.
 *
 * @see {@link ComparisonSourceId.Encoded} for the source id supplied as a string
 * @category models
 */
export const ComparisonSourceId = S.String.check(S.isPattern(/^[0-9a-f]{32}$/)).pipe(
  S.brand("ComparisonSourceId"),
  $I.annotate("ComparisonSourceId", {
    description: "One life of an organization's change log: 32 lowercase hexadecimal digits, drawn at random"
  })
)
export type ComparisonSourceId = typeof ComparisonSourceId.Type
export declare namespace ComparisonSourceId {
  /**
   * The source id as plain text.
   *
   * @see {@link ComparisonSourceId} for the schema that checks the source id supplied as a string
   * @category models
   */
  export type Encoded = string
}
