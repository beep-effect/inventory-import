/**
 * How many rows one act on a group covers: a value the group's state, its event and the command that decides it share.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * How many rows an act on a group covers: at least one
 *
 * **Details**
 *
 * The count is a whole number, and it is its sender's word: the model reads no row out of a group's rows, so nothing
 * ties it to them. It is held by the schema of the event and of the state, so Verify proves it kept as part of "the
 * state stays in its schema".
 *
 * **Example** (A group covers at least one row)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as Size from "@inventory/catalog-domain/values/Size.value"
 *
 * O.isSome(Size.Size.makeOption(1)) // => true
 * O.isNone(Size.Size.makeOption(0)) // => true
 * O.isNone(Size.Size.makeOption(1.5)) // => true
 * ```
 *
 * @see {@link Size.Encoded} for the size supplied as a number
 * @category models
 */
export const Size = S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
  $I.annotate("Size", {
    description: "How many rows an act on a group covers: at least one"
  })
)
export type Size = typeof Size.Type
export declare namespace Size {
  /**
   * The `Size` shape as it is encoded.
   *
   * @see {@link Size} for the schema that checks the size supplied as a number
   * @category models
   */
  export type Encoded = number
}
