/**
 * The positive integer the package's counts, limits, sizes and one-based positions share.
 *
 * **Details**
 *
 * `effect/Schema` names no positive-integer schema, so the package names the composition once here instead of
 * repeating it at each use.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * An integer greater than zero.
 *
 * **Details**
 *
 * Decoding and `PosInt.make` refuse zero, negatives and non-integers. The decoded type is `number`; no brand is
 * attached.
 *
 * **Example** (Build a positive limit)
 *
 * ```ts
 * import { PosInt } from "@beep/nlp-processing/PosInt"
 *
 * PosInt.make(25)
 * // => 25
 * ```
 *
 * @category models
 */
export const PosInt = S.Int.check(S.isGreaterThan(0, { expected: "a positive integer" })).pipe(
  $I.annotate("PosInt", { description: "An integer greater than zero." })
)

export type PosInt = typeof PosInt.Type

export declare namespace PosInt {
  /**
   * Encoded representation of {@link PosInt}.
   *
   * @category models
   */
  export type Encoded = number
}
