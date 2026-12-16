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
 * The signed-in user a Better Auth session names, read through the access context's own ids. One way: a session is
 * never written from a signed-in user.
 *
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
   * @category models
   */
  export type Encoded = AuthSession
}

/**
 * The signed-in user of a session, if any. A session whose ids the access context does not read is a fault of the
 * database, not of the request: it dies, as the brands' own constructors did.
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
 * A request's headers, as Effect holds them, in the form Better Auth's `getSession` takes.
 *
 * @category converting
 */
export const webHeadersOf = (headers: R.ReadonlyRecord<string, string>): Headers => new Headers(headers)

/**
 * The session the reader middleware already resolved for this request, including a signed-out result.
 *
 * @category services
 */
export interface RequestSessionShape {
  readonly session: O.Option<AuthSession>
}
/**
 * Reuse the session resolved earlier in this request, including a signed-out result.
 *
 * @category services
 */
export class RequestSession extends Context.Service<RequestSession, RequestSessionShape>()($I.id("RequestSession")) {}

/**
 * Other entry points, including model calls, still resolve their own session.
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
