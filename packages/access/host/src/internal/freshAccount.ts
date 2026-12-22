/**
 * Bind in-place fresh sign-in and its retries to the account that opened the prompt.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import type { GenericEndpointContext } from "@better-auth/core"
import type { BetterAuthPlugin } from "better-auth"
import { APIError, createAuthMiddleware } from "better-auth/api"

import { hook } from "@beep/better-auth/Hooks"

type RequestHeaders = { readonly headers?: Headers | undefined }

/**
 * Reads the original Better Auth user ID that {@link freshAccountGuard} checks before authentication.
 * The signed browser cookie supplies authority.
 *
 * @category getters
 */
export const freshAccount = (ctx: RequestHeaders): O.Option<string> =>
  O.fromNullishOr(ctx.headers?.get("x-inventory-fresh-account"))

/**
 * The browser must open a new prompt if its account changed during this one.
 * {@link freshAccountGuard} checks before authentication and {@link boundSessionCreation} checks again when
 * Better Auth creates the session.
 *
 * @category constructors
 */
export const freshAccountChanged = () =>
  APIError.from("CONFLICT", {
    code: "FRESH_ACCOUNT_CHANGED",
    message: "The account on this browser changed. Start again from your account."
  })

/**
 * Compare the user Better Auth is about to persist with the ID from {@link freshAccount}.
 * A mismatch fails with {@link freshAccountChanged}, even when the credential resolved independently.
 *
 * @category programs
 */
export const boundSessionCreation = (input: {
  readonly context: RequestHeaders | null
  readonly userId: string
}): Effect.Effect<void, APIError> => {
  // Better Auth can omit the endpoint context for a direct internal adapter call.
  const expected = O.flatMap(O.fromNullishOr(input.context), freshAccount)
  return O.exists(expected, (userId) => userId !== input.userId) ? Effect.fail(freshAccountChanged()) : Effect.void
}

const activeAccount = Effect.fnUntraced(function* (ctx: GenericEndpointContext): Effect.fn.Return<O.Option<string>> {
  // Read the signed session without refreshing it or writing a cookie on a refused request.
  const cookie = ctx.context.authCookies.sessionToken
  const token = yield* Effect.promise(() => ctx.getSignedCookie(cookie.name, ctx.context.secret))
  if (!P.isString(token)) return O.none()
  const current = yield* Effect.promise(() => ctx.context.internalAdapter.findSession(token))
  const now = yield* DateTime.nowAsDate
  return O.fromNullOr(current).pipe(
    O.filter(({ session, user }) => session.expiresAt > now && session.userId === user.id),
    O.map(({ user }) => user.id)
  )
})

const pendingAccount = Effect.fnUntraced(function* (ctx: GenericEndpointContext): Effect.fn.Return<O.Option<string>> {
  // Better Auth's two-factor plugin replaces the active cookie with this signed verification identifier.
  const cookie = ctx.context.createAuthCookie("two_factor")
  const identifier = yield* Effect.promise(() => ctx.getSignedCookie(cookie.name, ctx.context.secret))
  if (!P.isString(identifier)) return O.none()
  const challenge = yield* Effect.promise(() => ctx.context.internalAdapter.findVerificationValue(identifier))
  const now = yield* DateTime.nowAsDate
  return O.fromNullOr(challenge).pipe(
    O.filter(({ expiresAt }) => expiresAt > now),
    O.map(({ value }) => value)
  )
})

const activeAccountRoutes = HashSet.fromIterable<string>([
  "/sign-in/email",
  "/sign-in/username",
  "/passkey/generate-authenticate-options",
  "/passkey/verify-authentication",
  "/organization/set-active",
  "/passkey/generate-register-options",
  "/passkey/verify-registration",
  "/passkey/list-user-passkeys",
  "/passkey/delete-passkey",
  "/get-session",
  "/change-password",
  "/list-sessions",
  "/revoke-session",
  "/list-accounts",
  "/link-social",
  "/oauth2/get-consents",
  "/oauth2/public-client",
  "/oauth2/delete-consent",
  "/authenticator/settings",
  "/two-factor/enable",
  "/two-factor/generate-backup-codes",
  "/account-recovery/activity",
  "/email-otp/send-verification-otp",
  "/sign-in/email-otp",
  "/email-otp/request-email-change",
  "/email-otp/change-email",
  "/username/current",
  "/username/claim",
  "/browser-handoff/start"
])

const pendingAccountRoutes = HashSet.fromIterable<string>([
  "/two-factor/verify-totp",
  "/two-factor/verify-otp",
  "/two-factor/verify-backup-code"
])

const emailAddress = S.decodeUnknownOption(S.String.pipe(S.decode(SchemaTransformation.toLowerCase())))

const requireEmailOwner = Effect.fnUntraced(function* ({
  ctx,
  account
}: {
  readonly ctx: GenericEndpointContext
  readonly account: string
}): Effect.fn.Return<void, APIError> {
  const body: unknown = ctx.body
  const email = P.hasProperty(body, "email") ? emailAddress(body.email) : O.none()
  if (O.isNone(email)) return yield* Effect.fail(freshAccountChanged())
  const found = yield* Effect.promise(() => ctx.context.internalAdapter.findUserByEmail(email.value))
  if (found?.user.id !== account) return yield* Effect.fail(freshAccountChanged())
})

// Enrollment verifies a code in the signed-in session. Second-factor sign-in verifies the pending challenge.
const verifiesPendingSignIn = (ctx: GenericEndpointContext) => {
  if (ctx.path === "/two-factor/verify-totp" && ctx.headers?.get("x-inventory-authenticator") === "enroll") return false
  return HashSet.has(pendingAccountRoutes, ctx.path)
}

const checksEmailOwner = (ctx: GenericEndpointContext) => {
  const emailCode = ctx.path === "/sign-in/email-otp" || ctx.path === "/email-otp/send-verification-otp"
  // The trial enrollment hook checks the verified address and browser together and owns its 403 refusal.
  if (emailCode && ctx.headers?.get("x-inventory-authenticator") === "enroll" && ctx.context.hasPlugin("two-factor"))
    return false
  return ctx.path === "/sign-in/email" || emailCode
}

const requireOriginalAccount = Effect.fnUntraced(function* (
  ctx: GenericEndpointContext
): Effect.fn.Return<void, APIError> {
  const expected = freshAccount(ctx)
  if (O.isNone(expected)) return
  const current = yield* activeAccount(ctx)
  if (verifiesPendingSignIn(ctx)) {
    // With an active session, the native verifier uses that session instead of completing the pending sign-in.
    if (O.isSome(current)) return yield* Effect.fail(freshAccountChanged())
    const pending = yield* pendingAccount(ctx)
    if (!O.contains(pending, expected.value)) return yield* Effect.fail(freshAccountChanged())
    return
  }
  if (!O.contains(current, expected.value)) return yield* Effect.fail(freshAccountChanged())
  if (checksEmailOwner(ctx)) yield* requireEmailOwner({ ctx, account: expected.value })
})

/**
 * Check the ID from {@link freshAccount} before the native handlers run. Ordinary authentication stays with
 * Better Auth. {@link boundSessionCreation} checks the user again when the session is created.
 *
 * @category constants
 */
export const freshAccountGuard = {
  id: "fresh-account-guard",
  hooks: {
    before: [
      {
        matcher: (ctx) =>
          O.isSome(freshAccount(ctx)) &&
          O.exists(
            O.fromUndefinedOr(ctx.path),
            (path) => HashSet.has(activeAccountRoutes, path) || HashSet.has(pendingAccountRoutes, path)
          ),
        handler: createAuthMiddleware((ctx) => hook(requireOriginalAccount(ctx)))
      }
    ]
  }
} satisfies BetterAuthPlugin
