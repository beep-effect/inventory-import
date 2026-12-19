/**
 * Better Auth refused what the person's menu asked of it: signing in as another account, or signing out. Said in the
 * app's sentence for the refusal's code (`authSentence`), never in Better Auth's own text.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * Better Auth refused a sign-in as another account or a sign-out, in the person's sentence.
 *
 * **Details**
 *
 * Better Auth refused a sign-in as another account or a sign-out; `reason` is the sentence the person reads.
 *
 * @see {@link SessionRefused.Encoded} for the refusal tag and the explanation shown to the user
 * @category errors
 */
export class SessionRefused extends S.TaggedError<SessionRefused, { readonly brand: unique symbol }>(
  $I.id("SessionRefused")
)(
  "SessionRefused",
  { reason: S.String.pipe(S.annotateKey({ description: "The app's sentence for the refusal" })) },
  {
    description: "Better Auth refused a sign-in as another account or a sign-out, in the person's sentence."
  }
) {}

export declare namespace SessionRefused {
  /**
   * The refusal tag and the reason shown when the session request fails.
   *
   * @see {@link SessionRefused} for the schema that decodes a refused session request
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SessionRefused"
    readonly reason: string
  }
}
