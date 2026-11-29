/**
 * The one way `bun run two-reviewers` (two-reviewers.mjs) ends other than well: a step of the journey could not be
 * taken, or both screens did not show what the run expects. The script is JavaScript, which cannot name a class's own
 * type to `S.TaggedError`, so the class lives here and Node strips its types when the script imports it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/** The journey stopped: `message` is the sentence the last line prints, naming the step and what was seen. */
export class TwoReviewersFailed extends S.TaggedError<TwoReviewersFailed, { readonly brand: unique symbol }>()(
  "TwoReviewersFailed",
  {
    message: S.String.pipe(S.annotateKey({ description: "What stopped the journey, in a sentence for the person" }))
  }
) {}

/** What a `TwoReviewersFailed` is written as. */
export declare namespace TwoReviewersFailed {
  export interface Encoded {
    readonly _tag: "TwoReviewersFailed"
    readonly message: string
  }
}
