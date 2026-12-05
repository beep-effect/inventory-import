/**
 * Withdraw the Better Auth trust record for the browser that signs out or changes its remembered account.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { GenericEndpointContext, HookEndpointContext } from "@better-auth/core"
import { createAuthMiddleware } from "better-auth/api"
import { expireCookie } from "better-auth/cookies"

import { hook } from "@beep/better-auth/Hooks"

/** The pinned plugin signs a MAC and a random verification identifier together. */
const trustRecord = /^[^!]+!(trust-device-[A-Za-z0-9_-]{32})$/
const trustCookie = (ctx: Pick<GenericEndpointContext, "context">) => ctx.context.createAuthCookie("trust_device")

const withdraw = Effect.fnUntraced(function* (ctx: GenericEndpointContext): Effect.fn.Return<void> {
  const cookie = trustCookie(ctx)
  const signed = yield* Effect.promise(() => ctx.getSignedCookie(cookie.name, ctx.context.secret))
  const identifier = P.isString(signed) ? trustRecord.exec(signed)?.[1] : undefined
  if (identifier !== undefined)
    yield* Effect.promise(() => ctx.context.internalAdapter.deleteVerificationByIdentifier(identifier))
})

/**
 * Remove the server-side grant even if the last session on this browser has expired.
 *
 * @category programs
 */
export const forgetAuthenticatorTrust = createAuthMiddleware((ctx) =>
  withdraw(ctx).pipe(
    Effect.tap(() => Effect.sync(() => expireCookie(ctx, trustCookie(ctx)))),
    hook
  )
)

/**
 * The native plugin uses a single cookie per browser and can clear it when a different account signs in.
 *
 * @category constants
 */
export const retiredAuthenticatorTrust = {
  matcher: (ctx: HookEndpointContext) => {
    const cookies = ctx.context.responseHeaders?.getSetCookie()
    if (cookies === undefined || ctx.path === "/sign-out") return false
    return A.some(cookies, Str.startsWith(trustCookie(ctx).name + "="))
  },
  handler: createAuthMiddleware((ctx) => withdraw(ctx).pipe(hook))
}
