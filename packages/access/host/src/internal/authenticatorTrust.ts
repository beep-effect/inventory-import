/**
 * Withdraw the Better Auth trust record for the browser that signs out or changes its remembered account.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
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
  if (!P.isString(signed)) return
  const identifier = O.fromUndefinedOr(trustRecord.exec(signed)?.[1])
  if (O.isSome(identifier))
    yield* Effect.promise(() => ctx.context.internalAdapter.deleteVerificationByIdentifier(identifier.value))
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
 * Sign-out is excluded because {@link forgetAuthenticatorTrust} withdraws the grant there.
 *
 * @category programs
 */
export const retiredAuthenticatorTrust = {
  matcher: (ctx: HookEndpointContext) =>
    ctx.path !== "/sign-out" &&
    O.exists(O.fromUndefinedOr(ctx.context.responseHeaders), (headers) =>
      A.some(headers.getSetCookie(), Str.startsWith(trustCookie(ctx).name + "="))
    ),
  handler: createAuthMiddleware((ctx) => withdraw(ctx).pipe(hook))
}
