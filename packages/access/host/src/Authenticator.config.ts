/**
 * Authenticator enrollment and sign-in on the PostgreSQL authentication stage.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import type { GenericEndpointContext, HookEndpointContext } from "@better-auth/core"
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
  getAuthoritativeSessionFromCtx,
  sensitiveSessionMiddleware
} from "better-auth/api"
import { generateRandomString } from "better-auth/crypto"
import { twoFactor } from "better-auth/plugins/two-factor"

import { hook } from "@beep/better-auth/Hooks"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { forgetAuthenticatorTrust, retiredAuthenticatorTrust } from "./internal/authenticatorTrust.ts"

const sendCode = "/email-otp/send-verification-otp"
const signInWithCode = "/sign-in/email-otp"
const enrollmentRequested = (ctx: HookEndpointContext) => ctx.headers?.get("x-inventory-authenticator") === "enroll"
const enrollmentRefused = () =>
  APIError.from("FORBIDDEN", {
    code: "AUTHENTICATOR_CONFIRMATION_REQUIRED",
    message: "Confirm your account with a fresh sign-in code before setting up an authenticator."
  })

const address = S.String.pipe(S.decode(SchemaTransformation.toLowerCase()))
const requestedAddress = S.decodeUnknownOption(S.Struct({ email: address }))
const memberAddress = S.decodeEffect(address)

const enrollmentCookie = (ctx: GenericEndpointContext) =>
  ctx.context.createAuthCookie("authenticator_enrollment", { maxAge: 300 })
const deadline = DateTime.now.pipe(Effect.map(DateTime.add({ minutes: 5 })), Effect.map(DateTime.toDateUtc))
const proofFor = (session: string) => "authenticator-confirmed-" + session

/** Only a cookie signed by Inventory identifies the enrollment that this browser started. */
const enrollmentRequestId = Effect.fnUntraced(function* (
  ctx: GenericEndpointContext
): Effect.fn.Return<string, APIError> {
  const cookie = enrollmentCookie(ctx)
  const identifier = yield* Effect.promise(() => ctx.getSignedCookie(cookie.name, ctx.context.secret))
  if (!P.isString(identifier) || identifier.length === 0) return yield* Effect.fail(enrollmentRefused())
  return identifier
})

/** Check the browser binding before the sign-in route consumes the member's email code. */
const pendingRequest = (ctx: GenericEndpointContext) =>
  Effect.fnUntraced(function* (sessionId: string): Effect.fn.Return<void, APIError> {
    const identifier = yield* enrollmentRequestId(ctx)
    const pending = yield* Effect.promise(() => ctx.context.internalAdapter.findVerificationValue(identifier))
    const now = yield* DateTime.nowAsDate
    if (pending?.value !== sessionId || pending.expiresAt <= now) return yield* Effect.fail(enrollmentRefused())
  })

/** Read the issuing session before either email route can mint a new session cookie. */
type ConfirmedMember = NonNullable<Awaited<ReturnType<typeof getAuthoritativeSessionFromCtx>>>

const requireMember = createAuthMiddleware((ctx) =>
  Effect.gen(function* (): Effect.fn.Return<
    { readonly context: { readonly context: { readonly session: ConfirmedMember } } },
    APIError
  > {
    const member = yield* Effect.promise(() => getAuthoritativeSessionFromCtx(ctx))
    if (member?.user.emailVerified !== true) return yield* Effect.fail(enrollmentRefused())
    // Lower-casing a string cannot fail, so a failure here is a defect.
    const email = yield* memberAddress(member.user.email).pipe(Effect.orDie)
    if (!O.exists(requestedAddress(ctx.body), (requested) => requested.email === email))
      return yield* Effect.fail(enrollmentRefused())
    if (ctx.path === sendCode && ctx.body.type !== "sign-in") return yield* Effect.fail(enrollmentRefused())
    if (ctx.path === signInWithCode) yield* pendingRequest(ctx)(member.session.id)
    return { context: { context: { session: member } } }
  }).pipe(hook)
)

/** Only a successful delivery request for this member starts the enrollment window. */
const rememberRequest = createAuthMiddleware((ctx) =>
  Effect.gen(function* (): Effect.fn.Return<void, APIError> {
    const member = ctx.context.session
    const response = ctx.context.returned
    if (member === null || !P.hasProperty(response, "success") || response.success !== true) return
    const identifier = "authenticator-request-" + generateRandomString(32)
    const expiresAt = yield* deadline
    const saved = yield* Effect.promise(() =>
      ctx.context.internalAdapter.reserveVerificationValue({
        identifier,
        value: member.session.id,
        expiresAt
      })
    )
    if (!saved) return yield* Effect.fail(enrollmentRefused())
    const cookie = enrollmentCookie(ctx)
    yield* Effect.promise(() => ctx.setSignedCookie(cookie.name, identifier, ctx.context.secret, cookie.attributes))
  }).pipe(hook)
)

/** The delivered code established a new session for the member who started enrollment in this browser. */
const rememberConfirmation = createAuthMiddleware((ctx) =>
  Effect.gen(function* (): Effect.fn.Return<void, APIError> {
    const previous = ctx.context.session
    const next = ctx.context.newSession
    if (previous === null || next === null || previous.user.id !== next.user.id) return
    const cookie = enrollmentCookie(ctx)
    const identifier = yield* enrollmentRequestId(ctx)
    const request = yield* Effect.promise(() => ctx.context.internalAdapter.consumeVerificationValue(identifier))
    if (request?.value !== previous.session.id) return yield* Effect.fail(enrollmentRefused())
    const saved = yield* Effect.promise(() =>
      ctx.context.internalAdapter.reserveVerificationValue({
        identifier: proofFor(next.session.id),
        value: next.user.id,
        expiresAt: request.expiresAt
      })
    )
    if (!saved) return yield* Effect.fail(enrollmentRefused())
    ctx.setCookie(cookie.name, "", { ...cookie.attributes, maxAge: 0 })
  }).pipe(hook)
)

/** Better Auth checks the existing password itself. A passwordless member redeems the fresh session-bound proof. */
const confirmEnrollment = createAuthMiddleware((ctx) =>
  Effect.gen(function* (): Effect.fn.Return<void, APIError> {
    const member = yield* Effect.promise(() => getAuthoritativeSessionFromCtx(ctx))
    if (member?.user.emailVerified !== true || Boolean(member.user.twoFactorEnabled))
      return yield* Effect.fail(enrollmentRefused())
    const account = yield* Effect.promise(() => ctx.context.internalAdapter.findCredentialAccount(member.user.id))
    const password = account?.password
    if (P.isString(password) && password.length > 0) return
    const proof = yield* Effect.promise(() =>
      ctx.context.internalAdapter.consumeVerificationValue(proofFor(member.session.id))
    )
    if (proof?.value !== member.user.id) return yield* Effect.fail(enrollmentRefused())
  }).pipe(hook)
)

const native = twoFactor({
  issuer: "Inventory",
  allowPasswordless: true,
  backupCodeOptions: { amount: 10, storeBackupCodes: "encrypted" }
})

/**
 * The installed plugin challenges password and username sign-ins. Its same challenge also guards email-code sign-in.
 * A member receives the authenticator secret only at enrollment.
 *
 * @category constants
 */
export const authenticator: AuthPluginDeclaration = {
  id: native.id,
  stores: PluginStores.Enum.Postgres,
  disabledPaths: [
    "/two-factor/get-totp-uri",
    "/two-factor/send-otp",
    "/two-factor/verify-otp",
    "/two-factor/disable",
    "/two-factor/generate-backup-codes"
  ],
  plugins: [
    {
      ...native,
      endpoints: {
        ...native.endpoints,
        authenticatorSettings: createAuthEndpoint(
          "/authenticator/settings",
          {
            method: "GET",
            use: [sensitiveSessionMiddleware],
            metadata: { noStore: true }
          },
          (ctx) => {
            const member = ctx.context.session.user
            return Effect.promise(() => ctx.context.internalAdapter.findCredentialAccount(member.id)).pipe(
              Effect.map((account) => ({
                enabled: member.twoFactorEnabled === true,
                hasPassword: Boolean(account?.password),
                email: member.email
              })),
              hook
            )
          }
        )
      },
      hooks: {
        before: [
          { matcher: (ctx) => ctx.path === "/sign-out", handler: forgetAuthenticatorTrust },
          {
            matcher: (ctx) => (ctx.path === sendCode || ctx.path === signInWithCode) && enrollmentRequested(ctx),
            handler: requireMember
          },
          { matcher: (ctx) => ctx.path === "/two-factor/enable", handler: confirmEnrollment }
        ],
        after: [
          ...A.map(native.hooks.after, (challenge) => ({
            ...challenge,
            matcher: (ctx: HookEndpointContext) =>
              ctx.path === signInWithCode || ctx.path === "/passkey/verify-authentication" || challenge.matcher(ctx)
          })),
          retiredAuthenticatorTrust,
          { matcher: (ctx) => ctx.path === sendCode && enrollmentRequested(ctx), handler: rememberRequest },
          { matcher: (ctx) => ctx.path === signInWithCode && enrollmentRequested(ctx), handler: rememberConfirmation }
        ]
      }
    }
  ]
}
