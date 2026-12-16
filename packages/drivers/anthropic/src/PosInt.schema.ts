/**
 * The positive integer the Anthropic options count output tokens with.
 *
 * **Details**
 *
 * Effect's schema module names no positive integer, so the package names the composition once here instead of
 * repeating it at each use.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * An integer above zero, for a token budget.
 *
 * **Details**
 *
 * Decoding and `PosInt.make` refuse zero, negatives and non-integers, saying "Expected a positive integer". The
 * decoded type is `number`; no brand is attached.
 *
 * **Example** (Build a positive integer)
 *
 * ```ts
 * import { PosInt } from "@beep/anthropic/PosInt"
 *
 * PosInt.make(4096) // => 4096
 * ```
 *
 * @see {@link PosInt.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PosInt = S.Int.check(S.isGreaterThan(0, { expected: "a positive integer" })).pipe(
  $I.annotate("PosInt", { description: "An integer above zero, for a token budget." })
)

export type PosInt = typeof PosInt.Type

export declare namespace PosInt {
  /**
   * Encoded representation of {@link PosInt}.
   *
   * @see {@link PosInt} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}
