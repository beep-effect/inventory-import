/**
 * Shared choices for Better Auth's direct callback and sign-in tests.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { hookWith } from "@beep/better-auth/Hooks"

import { $AccessHostId } from "../../src/internal/identity.ts"

const $I = $AccessHostId.create("AuthOptionsTest")

/** Unexpected rejection of a Better Auth call from a test fixture. */
export class AuthCallFailed extends S.TaggedError<AuthCallFailed, { readonly brand: unique symbol }>()(
  "AuthCallFailed",
  { cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "The Better Auth rejection" })) },
  $I.annoteError<AuthCallFailed>("AuthCallFailed", { description: "A Better Auth call in a fixture failed" })
) {}

/** The test failure on the wire. */
export declare namespace AuthCallFailed {
  export interface Encoded {
    readonly _tag: "AuthCallFailed"
    readonly cause: S.Json
  }
}

/** Keep an unexpected Better Auth rejection in the test's error channel. */
export const rejectedAuthCall = (cause: unknown) => AuthCallFailed.make({ cause })

export const choices = {
  baseURL: O.none(),
  secureCookies: false,
  pwnedPasswordCheck: false,
  rateLimit: true,
  mayCreateAccount: O.none(),
  passwordToVerify: O.none(),
  backgroundTasks: O.none(),
  hook: hookWith(Context.empty())
}
export const secret = "a-test-secret-long-enough-for-better-auth"
