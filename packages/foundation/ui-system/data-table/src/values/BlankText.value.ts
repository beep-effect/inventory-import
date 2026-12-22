/**
 * A text that holds nothing but spaces, or nothing at all.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * A text that holds nothing but spaces, or nothing at all.
 *
 * **Details**
 *
 * A box left blank.
 *
 * @see {@link BlankText.Encoded} for the blank text supplied as a string
 * @category models
 */
export const BlankText = S.String.check(S.isPattern(/^\s*$/u)).pipe(
  $I.annotate("BlankText", { description: "A text that holds nothing but spaces, or nothing at all." })
)

export type BlankText = typeof BlankText.Type

export declare namespace BlankText {
  /**
   * `BlankText` encoded: the text as typed.
   *
   * @see {@link BlankText} for the schema that checks the blank text supplied as a string
   * @category models
   */
  export type Encoded = string
}
