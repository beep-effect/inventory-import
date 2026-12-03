/**
 * One sentence of a reason a confirm's plan gives: never blank, so a row that is left out or skipped always says
 * why, in the result and in the download.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/** One sentence of a reason: at least one character that is not a space. */
export const Sentence = S.String.check(
  S.isMinLength(1),
  S.isPattern(/\S/, { expected: "a reason with at least one character that is not a space" })
)
/** The decoded value of `Sentence`. */
export type Sentence = typeof Sentence.Type
/** `Sentence` on the wire. */
export declare namespace Sentence {
  export type Encoded = string
}
