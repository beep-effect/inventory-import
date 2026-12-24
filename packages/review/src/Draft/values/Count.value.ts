/**
 * `Count`, as `ReviewRegion.schema.ts` first wrote it privately: exported now that several
 * shapes, each in its own file, read it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A count of rows: a whole number, never negative.
 *
 * @see {@link Count.Encoded} for the count supplied as a number
 * @category models
 */
export const Count = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
  $I.annotate("Count", { description: "A count of rows: a whole number, never negative." })
)

export type Count = typeof Count.Type
export declare namespace Count {
  /**
   * `Count` as it is encoded.
   *
   * @see {@link Count} for the schema that checks the count supplied as a number
   * @category models
   */
  export type Encoded = number
}
