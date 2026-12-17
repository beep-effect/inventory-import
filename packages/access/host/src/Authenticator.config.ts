/**
 * Authenticator enrollment and sign-in on the PostgreSQL authentication stage.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import type { GenericEndpointContext, HookEndpointContext } from "@better-auth/core"
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
  freshSessionMiddleware,
  getAuthoritativeSessionFromCtx,
  sensitiveSessionMiddleware
} from "better-auth/api"
import { generateRandomString } from "better-auth/crypto"
import { twoFactor } from "better-auth/plugins/two-factor"

import { hook } from "@beep/better-auth/Hooks"
import { withStatics } from "@beep/schema/SchemaUtils"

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

const address = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)
const requestedAddress = S.decodeUnknownOption(S.Struct({ email: S.RedactedFromValue(address) }))
// literal-case: Better Auth's email OTP type, which it sends and reads as written
const signInCodeRequest = S.decodeUnknownOption(S.Struct({ type: S.Literal("sign-in") }))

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
  if (!P.isString(identifier) || Str.isEmpty(identifier)) return yield* Effect.fail(enrollmentRefused())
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

const memberRequest = Effect.fnUntraced(function* (
  ctx: GenericEndpointContext
): Effect.fn.Return<{ readonly context: { readonly context: { readonly session: ConfirmedMember } } }, APIError> {
  const member = yield* Effect.promise(() => getAuthoritativeSessionFromCtx(ctx))
  if (member?.user.emailVerified !== true) return yield* Effect.fail(enrollmentRefused())
  const addresses = O.all({
    requested: requestedAddress(ctx.body),
    own: address.decodeUnknownOption(member.user.email)
  })
  if (!O.exists(addresses, ({ own, requested }) => Redacted.value(requested.email) === own))
    return yield* Effect.fail(enrollmentRefused())
  if (ctx.path === sendCode && O.isNone(signInCodeRequest(ctx.body))) return yield* Effect.fail(enrollmentRefused())
  if (ctx.path === signInWithCode) yield* pendingRequest(ctx)(member.session.id)
  return { context: { context: { session: member } } }
})

const requireMember = createAuthMiddleware((ctx) => memberRequest(ctx).pipe(hook))

/** The delivery route answered that it sent the code. */
const delivered = (returned: unknown): boolean => P.hasProperty(returned, "success") && returned.success === true

/** Only a successful delivery request for this member starts the enrollment window. */
const savedRequest = Effect.fnUntraced(function* (ctx: GenericEndpointContext): Effect.fn.Return<void, APIError> {
  const member = O.fromNullishOr(ctx.context.session)
  if (O.isNone(member)) return
  const identifier = "authenticator-request-" + generateRandomString(32)
  const expiresAt = yield* deadline
  const saved = yield* Effect.promise(() =>
    ctx.context.internalAdapter.reserveVerificationValue({
      identifier,
      value: member.value.session.id,
      expiresAt
    })
  )
  if (!saved) return yield* Effect.fail(enrollmentRefused())
  const cookie = enrollmentCookie(ctx)
  yield* Effect.promise(() => ctx.setSignedCookie(cookie.name, identifier, ctx.context.secret, cookie.attributes))
})

const rememberRequest = createAuthMiddleware((ctx) =>
  (delivered(ctx.context.returned) ? savedRequest(ctx) : Effect.void).pipe(hook)
)

/** The delivered code established a new session for the member who started enrollment in this browser. */
const savedConfirmation = Effect.fnUntraced(function* (ctx: GenericEndpointContext): Effect.fn.Return<void, APIError> {
  const sessions = O.filter(
    O.all({ previous: O.fromNullishOr(ctx.context.session), next: O.fromNullishOr(ctx.context.newSession) }),
    ({ next, previous }) => previous.user.id === next.user.id
  )
  if (O.isNone(sessions)) return
  const { next, previous } = sessions.value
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
})

const rememberConfirmation = createAuthMiddleware((ctx) => savedConfirmation(ctx).pipe(hook))

/** A member may set up an authenticator once the address is verified and none is on yet. */
const mayEnroll = (member: ConfirmedMember | null): member is ConfirmedMember =>
  member?.user.emailVerified === true && member.user.twoFactorEnabled !== true

/** A credential account that holds a password, which Better Auth checks itself. */
const holdsPassword = (account: { readonly password?: string | null | undefined } | null): boolean =>
  O.exists(O.fromNullishOr(account?.password), Str.isNonEmpty)

/** Better Auth checks the existing password itself. A passwordless member redeems the fresh session-bound proof. */
const enrollmentConfirmed = Effect.fnUntraced(function* (
  ctx: GenericEndpointContext
): Effect.fn.Return<void, APIError> {
  const member = yield* Effect.promise(() => getAuthoritativeSessionFromCtx(ctx))
  if (!mayEnroll(member)) return yield* Effect.fail(enrollmentRefused())
  const account = yield* Effect.promise(() => ctx.context.internalAdapter.findCredentialAccount(member.user.id))
  if (holdsPassword(account)) return
  const proof = yield* Effect.promise(() =>
    ctx.context.internalAdapter.consumeVerificationValue(proofFor(member.session.id))
  )
  if (proof?.value !== member.user.id) return yield* Effect.fail(enrollmentRefused())
})

const confirmEnrollment = createAuthMiddleware((ctx) => enrollmentConfirmed(ctx).pipe(hook))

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
  disabledPaths: ["/two-factor/get-totp-uri", "/two-factor/send-otp", "/two-factor/verify-otp", "/two-factor/disable"],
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
                email: member.email,
                userId: member.id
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
          { matcher: (ctx) => ctx.path === "/two-factor/enable", handler: confirmEnrollment },
          {
            matcher: (ctx) => ctx.path === "/two-factor/generate-backup-codes",
            handler: createAuthMiddleware((ctx) =>
              Effect.tryPromise({
                try: () => freshSessionMiddleware(ctx),
                catch: (error) => (error instanceof APIError ? error : new Cause.UnknownError(error))
              }).pipe(
                Effect.catchTag("UnknownError", (error) => Effect.die(error.cause)),
                Effect.andThen(Effect.sync(() => ctx.setHeader("cache-control", "no-store"))),
                hook
              )
            )
          }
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
