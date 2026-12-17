/**
 * What Better Auth's session says, in the access context's own ids: the two share their text and their rules. Read by
 * the session lookup and by the session answer the browser asks for, so both start from the same user. And the
 * request's headers as Better Auth reads them, the Fetch API's `Headers`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { AuthSession } from "@beep/better-auth/BetterAuthSession"
import { withStatics } from "@beep/schema/SchemaUtils"

import { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"

import { $I } from "./identity.ts"

/**
 * The signed-in user a Better Auth session names
 *
 * **Details**
 *
 * Decodes a Better Auth {@link AuthSession} into a {@link SignedInUser} with the access context's identifiers.
 * This conversion only reads sessions.
 *
 * @see {@link SignedInUserFromAuthSession.Encoded} for the session shape this schema accepts.
 * @category models
 */
export const SignedInUserFromAuthSession = S.toType(AuthSession).pipe(
  S.decodeTo(S.toType(SignedInUser), {
    decode: SchemaGetter.transform((session: AuthSession) =>
      SignedInUser.make({
        userId: UserId.make(session.userId),
        email: session.email,
        active: O.map(session.activeOrganizationId, (id) => OrganizationId.make(id))
      })
    ),
    encode: SchemaGetter.forbidden(() => "a signed-in user is never written back as a Better Auth session")
  }),
  $I.annotate("SignedInUserFromAuthSession", { description: "The signed-in user a Better Auth session names" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

export type SignedInUserFromAuthSession = typeof SignedInUserFromAuthSession.Type

export declare namespace SignedInUserFromAuthSession {
  /**
   * The Better Auth session from which the signed-in user is decoded.
   *
   * @see {@link SignedInUserFromAuthSession} for the schema that decodes the signed-in user.
   * @category models
   */
  export type Encoded = AuthSession
}

/**
 * The signed-in user of a session, if any, decoded by {@link SignedInUserFromAuthSession}. A session whose ids
 * the access context does not read is a fault of the database, not of the request: it dies with an
 * {@link Invariant}, as the brands' own constructors did.
 *
 * @category converting
 */
export const signedIn = (session: O.Option<AuthSession>): Effect.Effect<O.Option<SignedInUser>> =>
  session.pipe(
    O.map(SignedInUserFromAuthSession.decodeEffect),
    Effect.transposeOption,
    Effect.catchTag("SchemaError", () =>
      Effect.die(Invariant.make({ message: "a decoded Better Auth session did not read as a signed-in user" }))
    )
  )

/**
 * Convert Effect request headers to the web headers {@link requestSession} accepts for Better Auth's `getSession`.
 *
 * @category converting
 */
export const webHeadersOf = (headers: R.ReadonlyRecord<string, string>): Headers => new Headers(headers)

/**
 * The result the reader middleware stores in {@link RequestSession}, including a signed-out result.
 *
 * @category services
 */
export interface RequestSessionShape {
  readonly session: O.Option<AuthSession>
}
/**
 * Reuse the session resolved earlier in this request, including a signed-out result. Read it through
 * {@link requestSession}.
 *
 * @category services
 */
export class RequestSession extends Context.Service<RequestSession, RequestSessionShape>()($I.id("RequestSession")) {}

/**
 * Reuse the result in {@link RequestSession} when available. Other entry points, including model calls, resolve
 * their own session through {@link BetterAuthShape} using the request headers.
 *
 * @category programs
 */
export const requestSession = (input: { readonly auth: BetterAuthShape; readonly headers: Headers }) =>
  RequestSession.pipe(
    Effect.serviceOption,
    Effect.flatMap(
      O.match({
        onNone: () => input.auth.session(input.headers),
        onSome: ({ session }) => Effect.succeed(session)
      })
    )
  )
