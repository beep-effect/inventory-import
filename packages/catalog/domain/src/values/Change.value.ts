/**
 * Every change to an import's review has a number the import itself gives, one higher each time, so no two changes
 * ever share one and no sender's id has to be trusted to be unique.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/** A change named by its number, or 0 for none. */
export const Change = S.Int.annotate({ description: "A change of an import's review, named by its number; 0 for none" })
/** The decoded value of `Change`. */
export type Change = typeof Change.Type
/** `Change` on the wire. */
export declare namespace Change {
  export type Encoded = number
}
