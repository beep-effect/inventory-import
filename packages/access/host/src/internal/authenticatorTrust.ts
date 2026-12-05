/**
 * Revoke the Better Auth trust record presented by this browser before ending its local sessions.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"

import { createAuthMiddleware } from "better-auth/api"
import { expireCookie } from "better-auth/cookies"

import { hook } from "@beep/better-auth/Hooks"

/** The pinned plugin signs a cookie containing a MAC, a separator and its random verification identifier. */
const trustRecord = /^[^!]+!(trust-device-[A-Za-z0-9_-]{32})$/

/** Clear this browser’s cookie and withdraw its server-side trust even when its last session has expired. */
export const forgetAuthenticatorTrust = createAuthMiddleware((ctx) =>
  Effect.gen(function* () {
    const cookie = ctx.context.createAuthCookie("trust_device")
    const signed = yield* Effect.promise(() => ctx.getSignedCookie(cookie.name, ctx.context.secret))
    const identifier = P.isString(signed) ? trustRecord.exec(signed)?.[1] : undefined
    if (identifier !== undefined)
      yield* Effect.promise(() => ctx.context.internalAdapter.deleteVerificationByIdentifier(identifier))
    expireCookie(ctx, cookie)
  }).pipe(hook)
)
