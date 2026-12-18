/**
 * Accounts authenticated in this browser. Better Auth resolves its signed cookies and changes the active session.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import type { AuthContext } from "better-auth"
import { APIError, createAuthEndpoint, getSessionFromCtx, sessionMiddleware } from "better-auth/api"
import { multiSession } from "better-auth/plugins/multi-session"

import { hook } from "@beep/better-auth/Hooks"
import { withStatics } from "@beep/schema/SchemaUtils"

import { UserId } from "@inventory/kernel/Ids"

import type { AuthPluginDeclaration } from "../AuthComposition.config.ts"
import { PluginStores } from "../AuthComposition.config.ts"

const native = multiSession()
const unavailable = () =>
  APIError.from("SERVICE_UNAVAILABLE", {
    code: "BROWSER_ACCOUNTS_UNAVAILABLE",
    message: "Could not read the accounts on this browser."
  })
const changed = () =>
  APIError.from("CONFLICT", {
    code: "BROWSER_ACCOUNT_CHANGED",
    message: "The accounts on this browser changed. Open the account menu again."
  })
const list = (input: { readonly headers: Headers; readonly context: AuthContext }) =>
  Effect.tryPromise({ try: () => native.endpoints.listDeviceSessions(input), catch: () => unavailable() })

const SessionCookieSuffix = S.String.pipe(
  S.decodeTo(S.String, SchemaTransformation.toLowerCase()),
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema) }))
)

const selection = S.toStandardSchemaV1(S.Struct({ current: UserId, account: UserId }))
const options = {
  method: "POST" as const,
  body: selection,
  use: [sessionMiddleware],
  requireHeaders: true as const,
  metadata: { noStore: true }
}

const change = (action: typeof native.endpoints.setActiveSession | typeof native.endpoints.revokeDeviceSession) =>
  Effect.fn("BrowserAccounts.change")(function* (input: {
    readonly context: AuthContext
    readonly headers: Headers
    readonly output: Headers
    readonly current: string
    readonly expected: string
    readonly account: string
  }): Effect.fn.Return<{ readonly status: true }, APIError> {
    if (input.current !== input.expected) return yield* Effect.fail(changed())
    const accounts = yield* list({ context: input.context, headers: input.headers })
    const target = A.findFirst(accounts, ({ user }) => user.id === input.account)
    if (O.isNone(target)) return yield* Effect.fail(changed())
    const { headers } = yield* Effect.tryPromise<{ readonly headers: Headers }, APIError>({
      try: () =>
        action({
          context: input.context,
          headers: input.headers,
          body: { sessionToken: target.value.session.token },
          returnHeaders: true
        }),
      catch: () => changed()
    })
    for (const cookie of headers.getSetCookie()) input.output.append("set-cookie", cookie)
    return { status: true }
  })
const select = change(native.endpoints.setActiveSession)
const remove = change(native.endpoints.revokeDeviceSession)

const continuation = S.toStandardSchemaV1(S.Struct({ account: UserId }))
const currentSession = (ctx: Parameters<typeof getSessionFromCtx>[0]) =>
  Effect.tryPromise({ try: () => getSessionFromCtx(ctx, { disableRefresh: true }), catch: unavailable }).pipe(
    Effect.map(O.fromNullishOr)
  )

const remaining = Effect.fn("BrowserAccounts.remaining")(function* (
  ctx: Parameters<typeof getSessionFromCtx>[0]
): Effect.fn.Return<
  { readonly accounts: ReadonlyArray<{ readonly id: string; readonly name: string; readonly email: string }> },
  APIError
> {
  const active = yield* currentSession(ctx)
  if (O.isSome(active)) return { accounts: [] }
  const accounts = yield* list({ context: ctx.context, headers: new Headers(ctx.headers) })
  return { accounts: A.map(accounts, ({ user }) => ({ id: user.id, name: user.name, email: user.email })) }
})

const resume = Effect.fn("BrowserAccounts.continue")(function* (input: {
  readonly ctx: Parameters<typeof getSessionFromCtx>[0]
  readonly output: Headers
  readonly account: string
}): Effect.fn.Return<{ readonly status: true }, APIError> {
  const active = yield* currentSession(input.ctx)
  if (O.isSome(active)) return yield* Effect.fail(changed())
  const headers = new Headers(input.ctx.headers)
  const accounts = yield* list({ context: input.ctx.context, headers })
  const target = A.findFirst(accounts, ({ user }) => user.id === input.account)
  if (O.isNone(target)) return yield* Effect.fail(changed())
  const set = yield* Effect.tryPromise<{ readonly headers: Headers }, APIError>({
    try: () =>
      native.endpoints.setActiveSession({
        context: input.ctx.context,
        headers,
        body: { sessionToken: target.value.session.token },
        returnHeaders: true
      }),
    catch: changed
  })
  for (const cookie of set.headers.getSetCookie()) input.output.append("set-cookie", cookie)
  return { status: true }
})

/**
 * List and select by stable account ID ({@link UserId}). Better Auth reads the matching token only from this
 * browser's signed cookies. When the active account's session has ended (signed out elsewhere, or reset by an
 * operator), the browser offers the accounts still signed in on it and opens one only once someone chooses it.
 * decision: 2026-12-05-a-browser-offers-continue-as-the-account-still-signed-in
 *
 * @category constants
 */
export const browserAccounts: AuthPluginDeclaration = {
  id: native.id,
  stores: PluginStores.Enum.Both,
  disabledPaths: [],
  plugins: [
    {
      ...native,
      endpoints: {
        browserAccounts: createAuthEndpoint(
          "/browser-accounts/list",
          { method: "GET", use: [sessionMiddleware], requireHeaders: true, metadata: { noStore: true } },
          (ctx) =>
            list({ headers: ctx.headers, context: ctx.context }).pipe(
              Effect.map((accounts) => ({
                current: ctx.context.session.user.id,
                accounts: A.map(accounts, ({ user }) => ({ id: user.id, name: user.name, email: user.email }))
              })),
              hook
            )
        ),
        rememberBrowserAccount: createAuthEndpoint(
          "/browser-accounts/remember",
          {
            method: "POST",
            body: S.toStandardSchemaV1(S.Struct({ current: UserId })),
            use: [sessionMiddleware],
            requireHeaders: true,
            metadata: { noStore: true }
          },
          (ctx) => {
            const { user, session } = ctx.context.session
            const remember = Effect.fnUntraced(function* (): Effect.fn.Return<{ readonly status: true }, APIError> {
              if (ctx.body.current !== user.id) return yield* Effect.fail(changed())
              const cookie = ctx.context.authCookies.sessionToken
              const suffix = yield* SessionCookieSuffix.decodeEffect(session.token).pipe(Effect.mapError(unavailable))
              yield* Effect.tryPromise({
                try: () =>
                  ctx.setSignedCookie(
                    cookie.name + "_multi-" + suffix,
                    session.token,
                    ctx.context.secret,
                    cookie.attributes
                  ),
                catch: () => unavailable()
              })
              return { status: true }
            })
            return remember().pipe(hook)
          }
        ),
        selectBrowserAccount: createAuthEndpoint("/browser-accounts/select", options, (ctx) =>
          select({
            headers: ctx.headers,
            context: ctx.context,
            output: ctx.responseHeaders,
            current: ctx.context.session.user.id,
            expected: ctx.body.current,
            account: ctx.body.account
          }).pipe(hook)
        ),
        remainingBrowserAccounts: createAuthEndpoint(
          "/browser-accounts/remaining",
          { method: "GET", requireHeaders: true, metadata: { noStore: true } },
          (ctx) => remaining(ctx).pipe(hook)
        ),
        continueBrowserAccount: createAuthEndpoint(
          "/browser-accounts/continue",
          { method: "POST", body: continuation, requireHeaders: true, metadata: { noStore: true } },
          (ctx) => resume({ ctx, output: ctx.responseHeaders, account: ctx.body.account }).pipe(hook)
        ),
        removeBrowserAccount: createAuthEndpoint("/browser-accounts/remove", options, (ctx) =>
          remove({
            headers: ctx.headers,
            context: ctx.context,
            output: ctx.responseHeaders,
            current: ctx.context.session.user.id,
            expected: ctx.body.current,
            account: ctx.body.account
          }).pipe(hook)
        )
      }
    }
  ]
}
