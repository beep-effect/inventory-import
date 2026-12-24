/**
 * One sentence of a reason a confirm's plan gives: never blank, so a row that is left out or skipped always says
 * why, in the result and in the download.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * One sentence of a reason: at least one character that is not a space.
 *
 * @see {@link Sentence.Encoded} for the sentence supplied as a string
 * @category models
 */
export const Sentence = S.String.check(
  S.isMinLength(1),
  S.isPattern(/\S/, { expected: "a reason with at least one character that is not a space" })
).pipe(
  $I.annotate("Sentence", { description: "One sentence of a reason: at least one character that is not a space." })
)
export type Sentence = typeof Sentence.Type
export declare namespace Sentence {
  /**
   * The `Sentence` shape as it is encoded.
   *
   * @see {@link Sentence} for the schema that checks the sentence supplied as a string
   * @category models
   */
  export type Encoded = string
}
