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
 * @category models
 */
export const Count = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
  $I.annotate("Count", { description: "A count of rows: a whole number, never negative." })
)

/** The decoded value of `Count`. */
export type Count = typeof Count.Type
/** `Count` as it is encoded. */
export declare namespace Count {
  export type Encoded = number
}
