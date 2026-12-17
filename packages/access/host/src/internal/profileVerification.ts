/**
 * A password sign-in binds Profile verification to one fresh session. Only Better Auth can spend
 * the code and update the account. The marker is useless without its live session cookie.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"

import type { GenericEndpointContext } from "@better-auth/core"
import { APIError, createAuthMiddleware, getAuthoritativeSessionFromCtx } from "better-auth/api"
import { emailOTP } from "better-auth/plugins/email-otp"

import { hook } from "@beep/better-auth/Hooks"

import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { SignInCodeMessage } from "@inventory/access-domain/Session/values/SignInCode.value"

import type { AuthPluginDeclaration } from "../AuthComposition.config.ts"
import { PluginStores } from "../AuthComposition.config.ts"
import { VerifiedFlag } from "./authRead.ts"

/**
 * The website supplies one pending account and a verification-only sender.
 *
 * @category models
 */
export interface ProfileVerification {
  readonly recipient: AccountEmail
  readonly origin: string
  readonly deliver: SignInCodeDeliveryShape["deliver"]
}

const send = "/email-otp/send-verification-otp"
const verify = "/email-otp/verify-email"
const refused = () => APIError.fromStatus("FORBIDDEN")
const marker = (ctx: GenericEndpointContext) => ctx.context.createAuthCookie("profile_password", { maxAge: 600 })
const unmarked = S.is(S.Struct({ impersonatedBy: S.optional(S.Null) }))
// literal-case: Better Auth names this email OTP purpose on the wire.
const verificationPurpose = S.is(S.Struct({ type: S.Literal("email-verification") }))
const requested = S.decodeUnknownOption(S.Struct({ email: S.String, type: S.optional(S.String) }))

const rememberPassword = (recipient: string) =>
  createAuthMiddleware(
    Effect.fnUntraced(function* (ctx: GenericEndpointContext): Effect.fn.Return<void, APIError> {
      const signed = ctx.context.newSession
      if (signed?.user.email !== recipient || !unmarked(signed.session)) return
      const cookie = marker(ctx)
      yield* Effect.promise(() =>
        ctx.setSignedCookie(cookie.name, signed.session.id, ctx.context.secret, cookie.attributes)
      )
    }, hook)
  )

const matchesRequest = ({
  ctx,
  recipient,
  origin
}: {
  readonly ctx: GenericEndpointContext
  readonly recipient: string
  readonly origin: string
}) =>
  ctx.headers?.get("origin") === origin &&
  O.exists(
    requested(ctx.body),
    (body) => body.email === recipient && (ctx.path === verify || verificationPurpose(body))
  )

const currentProof = ({ proof, id, age }: { readonly proof: unknown; readonly id: string; readonly age: number }) =>
  proof === id && age >= 0 && age < 600000

const guard = ({ recipient, origin }: { readonly recipient: string; readonly origin: string }) =>
  createAuthMiddleware(
    Effect.fnUntraced(function* (ctx: GenericEndpointContext): Effect.fn.Return<void, APIError> {
      if (!matchesRequest({ ctx, recipient, origin })) return yield* Effect.fail(refused())
      const member = yield* Effect.promise(() => getAuthoritativeSessionFromCtx(ctx))
      if (member?.user.email !== recipient || !unmarked(member.session)) return yield* Effect.fail(refused())
      if (!O.contains(VerifiedFlag.decodeUnknownOption(member.user.emailVerified), false))
        return yield* Effect.fail(refused())
      const proof = yield* Effect.promise(() => ctx.getSignedCookie(marker(ctx).name, ctx.context.secret))
      const now = yield* DateTime.nowAsDate
      const age = now.getTime() - member.session.createdAt.getTime()
      if (!currentProof({ proof, id: member.session.id, age })) return yield* Effect.fail(refused())
    }, hook)
  )

/**
 * Register only the two Profile endpoints. Never install the code sign-in, reset or address-change routes.
 *
 * @category constructors
 */
export const profileVerification = (input: ProfileVerification): AuthPluginDeclaration => {
  const recipient = Redacted.value(input.recipient)
  const native = emailOTP({
    otpLength: 6,
    expiresIn: 300,
    allowedAttempts: 3,
    storeOTP: "hashed",
    disableSignUp: true,
    sendVerificationOTP: (data) =>
      hook(
        verificationPurpose(data) && data.email === recipient
          ? SignInCodeMessage.decodeEffect({ to: data.email, code: data.otp }).pipe(
              Effect.flatMap(input.deliver),
              Effect.mapError(refused)
            )
          : Effect.fail(refused())
      )
  })
  const { sendVerificationOTP, verifyEmailOTP } = native.endpoints
  return {
    id: "profile-verification",
    stores: PluginStores.Enum.Both,
    disabledPaths: [],
    plugins: [
      {
        id: "profile-verification",
        endpoints: { sendVerificationOTP, verifyEmailOTP },
        rateLimit: native.rateLimit,
        hooks: {
          before: [
            {
              matcher: (ctx) => ctx.path === send || ctx.path === verify,
              handler: guard({ recipient, origin: input.origin })
            }
          ],
          after: [{ matcher: (ctx) => ctx.path === "/sign-in/email", handler: rememberPassword(recipient) }]
        }
      }
    ]
  }
}
