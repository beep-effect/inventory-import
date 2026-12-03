/**
 * Better Auth refused what the person's menu asked of it: signing in as another account, or signing out. Said in the
 * app's sentence for the refusal's code (`authSentence`), never in Better Auth's own text.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $AccessWebId } from "../../internal/identity.ts"

const $I = $AccessWebId.create("Session")

/** Better Auth refused a sign-in as another account or a sign-out; `reason` is the sentence the person reads. */
export class SessionRefused extends S.TaggedError<SessionRefused, { readonly brand: unique symbol }>()(
  "SessionRefused",
  { reason: S.String.pipe(S.annotateKey({ description: "The app's sentence for the refusal" })) },
  $I.annote("SessionRefused", {
    description: "Better Auth refused a sign-in as another account or a sign-out, in the person's sentence."
  })
) {}

/** `SessionRefused` encoded. */
export declare namespace SessionRefused {
  export interface Encoded {
    readonly _tag: "SessionRefused"
    readonly reason: string
  }
}
