/**
 * What Better Auth's session says, in the access context's own ids: the two share their text and their rules. Read by
 * the session lookup and by the session answer the browser asks for, so both start from the same user. And the
 * request's headers as Better Auth reads them, the Fetch API's `Headers`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { AuthSession } from "@beep/better-auth/BetterAuthSession"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { Invariant } from "@inventory/kernel/Invariant"

import { $AccessHostId } from "./identity.ts"

const $I = $AccessHostId.create("SignedIn")

/**
 * The signed-in user a Better Auth session names, read through the access context's own ids. One way: a session is
 * never written from a signed-in user.
 */
export const SignedInUserFromAuthSession = S.toType(AuthSession).pipe(
  S.decodeTo(
    // The ids are read again as the access context's; the email is already the kit's `Email` and stays a `Redacted`,
    // so it is checked on its decoded side and never opened here.
    S.Struct({ ...SignedInUser.fields, email: S.toType(AccountEmail) }),
    {
      decode: SchemaGetter.transform((session: AuthSession) => ({
        userId: session.userId,
        email: session.email,
        active: session.activeOrganizationId
      })),
      encode: SchemaGetter.forbidden(() => "a signed-in user is never written back as a Better Auth session")
    }
  ),
  S.decodeTo(S.toType(SignedInUser), {
    // Proved: the struct above is `SignedInUser`'s own fields, its email checked on the decoded side.
    decode: SchemaGetter.transform((user) => SignedInUser.make(user, { disableChecks: true })),
    encode: SchemaGetter.forbidden(() => "a signed-in user is never written back as a Better Auth session")
  }),
  $I.annoteSchema("SignedInUserFromAuthSession", { description: "The signed-in user a Better Auth session names" })
)

/** The signed-in user a session names. */
export type SignedInUserFromAuthSession = typeof SignedInUserFromAuthSession.Type

/** The Better Auth session it is read from. */
export declare namespace SignedInUserFromAuthSession {
  export type Encoded = AuthSession
}

/**
 * The signed-in user of a session, if any. A session whose ids the access context does not read is a fault of the
 * database, not of the request: it dies, as the brands' own constructors did.
 */
export const signedIn = (session: O.Option<AuthSession>): Effect.Effect<O.Option<SignedInUser>> =>
  Effect.transposeOption(O.map(session, S.decodeEffect(SignedInUserFromAuthSession))).pipe(
    Effect.catchTag("SchemaError", () =>
      Effect.die(Invariant.make({ message: "a decoded Better Auth session did not read as a signed-in user" }))
    )
  )

/** A request's headers, as Effect holds them, in the form Better Auth's `getSession` takes. */
export const webHeadersOf = (headers: Readonly<Record<string, string>>): Headers => new Headers(headers)
