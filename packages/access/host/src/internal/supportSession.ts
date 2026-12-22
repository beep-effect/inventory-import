/**
 * Active browser session for account and operator policy checks.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { GenericEndpointContext, InternalAdapter } from "@better-auth/core"
import { APIError } from "better-auth/api"

import { $I } from "./identity.ts"

class Impersonation extends S.Opaque<Impersonation, { readonly brand: unique symbol }>()(
  S.Struct({
    impersonatedBy: S.OptionFromOptionalNullOr(S.String).pipe(
      S.annotateKey({ description: "The operator signed in as this person, when the session is marked" })
    )
  }).pipe($I.annotate("Impersonation", { description: "The operator a session impersonates for, when it is marked" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

/**
 * Whether an operator is signed in as the person receiving support.
 *
 * @category predicates
 */
export const marked = (session: unknown) =>
  O.match(Impersonation.decodeUnknownOption(session), {
    onNone: () => false,
    onSome: ({ impersonatedBy }) => O.exists(impersonatedBy, Str.isNonEmpty)
  })

type ActiveSession = NonNullable<Awaited<ReturnType<InternalAdapter["findSession"]>>>

const unavailable = () =>
  APIError.from("SERVICE_UNAVAILABLE", {
    code: "SESSION_LOOKUP_UNAVAILABLE",
    message: "We could not check your session. Try again."
  })

/**
 * Read the current browser session from the store without refreshing its cookie.
 *
 * **Details**
 *
 * A missing or expired session counts as signed out. A failed lookup stops the request
 * because the guard cannot determine whether an operator is acting for the account holder.
 *
 * @category programs
 */
export const activeSession = Effect.fnUntraced(function* (
  ctx: GenericEndpointContext
): Effect.fn.Return<O.Option<ActiveSession>, APIError> {
  const cookie = ctx.context.authCookies.sessionToken
  const token = yield* Effect.tryPromise({
    try: () => ctx.getSignedCookie(cookie.name, ctx.context.secret),
    catch: unavailable
  })
  if (!Str.isString(token)) return O.none()
  const current = yield* Effect.tryPromise({
    try: () => ctx.context.internalAdapter.findSession(token),
    catch: unavailable
  }).pipe(Effect.map(O.fromNullOr))
  const now = yield* DateTime.nowAsDate
  if (O.isNone(current) || current.value.session.expiresAt <= now) return O.none()
  if (current.value.session.userId !== current.value.user.id) return yield* Effect.fail(unavailable())
  return current
})

type LinkTarget = O.Option<{ readonly userId: string }>
type LinkRefusal = O.Option<{ readonly error: string }>

/**
 * Refuse an explicit provider link when the browser is in a support session.
 *
 * **Details**
 *
 * Better Auth also validates ordinary sign-in against an existing verified address.
 * Only an explicit link has a target account in the provider callback state.
 *
 * @category programs
 */
export const supportLinkRefusal: {
  /**
   * Data-last, with the link target ready for the browser context.
   *
   * **Example** (Preparing a check for a provider link)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { supportLinkRefusal } from "./supportSession.ts"
   *
   * const checkBrowser = supportLinkRefusal(O.some({ userId: "user_ada" }))
   * typeof checkBrowser
   * // => "function"
   * ```
   */
  (link: LinkTarget): (ctx: GenericEndpointContext) => Effect.Effect<LinkRefusal, APIError>
  /**
   * Data-first, with the browser context and the callback's optional target.
   *
   * **Example** (Checking whether an ordinary sign-in is refused)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import type { GenericEndpointContext } from "@better-auth/core"
   * import { supportLinkRefusal } from "./supportSession.ts"
   *
   * const refused = (ctx: GenericEndpointContext) =>
   *   supportLinkRefusal(ctx, O.none()).pipe(Effect.map(O.isSome))
   * typeof refused
   * // => "function"
   * ```
   */
  (ctx: GenericEndpointContext, link: LinkTarget): Effect.Effect<LinkRefusal, APIError>
} = dual(
  2,
  Effect.fn("Auth.supportLinkRefusal")(function* (
    ctx: GenericEndpointContext,
    link: LinkTarget
  ): Effect.fn.Return<LinkRefusal, APIError> {
    if (O.isNone(link)) return O.none()
    const current = yield* activeSession(ctx)
    return O.exists(current, ({ session }) => marked(session))
      ? O.some({ error: "OPERATOR_CANNOT_CHANGE_SIGN_IN" })
      : O.none()
  })
)
