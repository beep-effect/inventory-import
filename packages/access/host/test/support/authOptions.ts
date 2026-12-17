/**
 * Shared choices for Better Auth's direct callback and sign-in tests.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import { $I } from "../../src/internal/identity.ts"

/**
 * Unexpected rejection of a Better Auth call from a test fixture.
 *
 * @see {@link AuthCallFailed.Encoded} for the wire representation of the rejection.
 */
export class AuthCallFailed extends S.TaggedError<AuthCallFailed, { readonly brand: unique symbol }>(
  $I.id("AuthCallFailed")
)(
  "AuthCallFailed",
  { cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "The Better Auth rejection" })) },
  { description: "A Better Auth call in a fixture failed" }
) {}

/**
 * Types used by tests that inspect a rejected authentication call.
 *
 * @see {@link AuthCallFailed.Encoded} for the rejection tag and cause on the wire
 */
export declare namespace AuthCallFailed {
  /**
   * The serialized test failure, including the JSON representation of its cause.
   *
   * @see {@link AuthCallFailed} for the error schema that decodes this representation.
   */
  export interface Encoded {
    readonly _tag: "AuthCallFailed"
    readonly cause: S.Json
  }
}

/** Keep an unexpected Better Auth rejection in the test's error channel as an {@link AuthCallFailed}. */
export const rejectedAuthCall = (cause: unknown) => AuthCallFailed.make({ cause })

/** Read the JSON response as `schema`. An unreadable or unexpected body fails with {@link AuthCallFailed}. */
export const readJson = <A, I>(schema: S.Codec<A, I>) =>
  Effect.fnUntraced(function* (response: Response): Effect.fn.Return<A, AuthCallFailed> {
    const body = yield* Effect.tryPromise({ try: () => response.json(), catch: rejectedAuthCall })
    return yield* S.decodeUnknownEffect(schema)(body).pipe(Effect.mapError(rejectedAuthCall))
  })

export const choices = {
  baseURL: O.none(),
  secureCookies: false,
  pwnedPasswordCheck: false,
  rateLimit: true,
  mayCreateAccount: O.none(),
  passwordToVerify: O.none(),
  backgroundTasks: O.none()
}
export const secret = Redacted.make("a-test-secret-long-enough-for-better-auth")
