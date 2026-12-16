/**
 * The positive integer the OpenAI embedding options size their vectors with.
 *
 * **Details**
 *
 * Effect's schema module names no positive integer, so the package names the composition here once, where the
 * embedding options read it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "./internal/identity.ts"

/**
 * An integer above zero, for the size of an embedding vector.
 *
 * **Details**
 *
 * Zero, a negative and a fraction are refused with "Expected a positive integer", by decoding and by `PosInt.make`
 * alike. The decoded type is a plain `number`.
 *
 * **Example** (Build a positive integer)
 *
 * ```ts
 * import { PosInt } from "@beep/openai/PosInt"
 *
 * PosInt.make(1536) // => 1536
 * ```
 *
 * @see {@link PosInt.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PosInt = S.Int.check(S.isGreaterThan(0, { expected: "a positive integer" })).pipe(
  $I.annotate("PosInt", { description: "An integer above zero, for the size of an embedding vector." })
)

export type PosInt = typeof PosInt.Type

export declare namespace PosInt {
  /**
   * The wire form of {@link PosInt}: the same number.
   *
   * @see {@link PosInt} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = number
}
