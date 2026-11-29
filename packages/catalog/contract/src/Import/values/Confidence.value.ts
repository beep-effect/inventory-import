/**
 * How sure a proposal's source is, in a word.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/** How sure a proposal's source is, in a word. Code sets it from the file's own rows. */
export const Confidence = S.Literals(["high", "medium", "low"]).annotate({
  description: "How sure a proposal's source is, in a word"
})
/** The decoded value of `Confidence`: how sure a proposal's source is, in a word. */
export type Confidence = typeof Confidence.Type
/** The encoded value of `Confidence`, written out. */
export declare namespace Confidence {
  export type Encoded = "high" | "medium" | "low"
}
