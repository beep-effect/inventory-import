/**
 * The positive integer that counts, limits, sizes and one-based positions share across packages.
 *
 * **Details**
 *
 * `effect/Schema` names no positive-integer schema, so this package names the composition once for every package
 * that counts, instead of each repeating it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * An integer greater than zero.
 *
 * **When to use**
 *
 * For a count, a limit, a size or a one-based position that zero cannot be: a page number, a most-results limit, a
 * chunk size.
 *
 * **Details**
 *
 * Decoding and `PosInt.make` refuse zero, negatives and non-integers. The decoded type is `number`; no brand is
 * attached, so a plain `number` from a `PosInt` field needs no unwrapping.
 *
 * **Example** (Build a positive limit)
 *
 * ```ts
 * import { PosInt } from "@beep/schema/PosInt"
 *
 * PosInt.make(25) // => 25
 * ```
 *
 * **Example** (Zero is refused)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { PosInt } from "@beep/schema/PosInt"
 *
 * S.is(PosInt)(0) // => false
 * ```
 *
 * @see {@link PosInt.Encoded} for the pos int supplied as a number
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
   * @see {@link PosInt} for the schema that checks the pos int supplied as a number
   * @category models
   */
  export type Encoded = number
}
