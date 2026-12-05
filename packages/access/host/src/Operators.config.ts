/**
 * Named operators on Better Auth's Admin plugin. The stage setting `AUTH_OPERATOR_EMAILS` is the list, the same one
 * account recovery reads. An organization role never grants it. The plugin's password, role, membership, create and
 * remove routes stay closed. Ban, unban, ending sessions and signing in as a person are recorded on `operatorActivity`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { BetterAuthPlugin } from "better-auth"
import {
  APIError,
  createAuthEndpoint,
  createAuthMiddleware,
  getAuthoritativeSessionFromCtx,
  isAPIError
} from "better-auth/api"
import { deleteSessionCookie, setSessionCookie } from "better-auth/cookies"
import { admin } from "better-auth/plugins/admin"
import { userAc } from "better-auth/plugins/admin/access"

import { hook } from "@beep/better-auth/Hooks"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { $I } from "./internal/identity.ts"

/** How long an operator may stay signed in as a person. */
const impersonationHour = 60 * 60 * 1000

/**
 * Admin routes this app does not serve. Ban, unban, session revocation and impersonation stay open and are gated on
 * the named list.
 *
 * @category constants
 */
export const closedOperatorPaths = [
  "/admin/set-role",
  "/admin/set-user-password",
  "/admin/create-user",
  "/admin/remove-user",
  "/admin/update-user",
  "/admin/has-permission"
]

const membershipPaths = ["/organization/update-member-role", "/organization/invite-member"]

const refused = (code: string, message: string) => APIError.from("FORBIDDEN", { code, message })
const missing = () => APIError.from("NOT_FOUND", { code: "USER_NOT_FOUND", message: "No account has that id." })
const unavailable = () =>
  APIError.from("SERVICE_UNAVAILABLE", {
    code: "OPERATOR_ACTIVITY_UNAVAILABLE",
    message: "Inventory could not record this operator action."
  })

const kept = (cause: unknown) => (isAPIError(cause) ? cause : unavailable())

interface OperatorSession {
  readonly user: { readonly id: string; readonly name: string; readonly email: string; readonly emailVerified: boolean }
  readonly session: { readonly token: string; readonly impersonatedBy?: string | null }
}

class Impersonation extends S.Opaque<Impersonation, { readonly brand: unique symbol }>()(
  S.Struct({ impersonatedBy: S.String.pipe(S.NullOr, S.optional) }).pipe(
    $I.annotate("Impersonation", { description: "The operator a session impersonates for, when it is marked" })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

const marked = (session: unknown) =>
  O.match(Impersonation.decodeUnknownOption(session), {
    onNone: () => false,
    onSome: ({ impersonatedBy }) => impersonatedBy !== undefined && impersonatedBy !== null && impersonatedBy.length > 0
  })

const isOperator = (operators: ReadonlyArray<string>, email: string) =>
  A.some(operators, (operator) => Str.toLowerCase(operator) === Str.toLowerCase(email))

/** A signed-in account on the named list, with a verified email. */
const namedOperator = (
  operators: ReadonlyArray<string>,
  user: { readonly email: string; readonly emailVerified: boolean }
) => user.emailVerified === true && isOperator(operators, user.email)

const accountOf = <Account extends { readonly id: string; readonly name: string }>(found: O.Option<Account>) =>
  Effect.fromOption(found).pipe(Effect.mapError(() => missing()))

const clock = Effect.fn("Operators.clock")(function* (): Effect.fn.Return<
  { readonly createdAt: Date; readonly expiresAt: Date },
  never
> {
  const now = yield* DateTime.now
  return {
    createdAt: DateTime.toDateUtc(now),
    expiresAt: pipe(now, DateTime.addDuration(Duration.hours(1)), DateTime.toDateUtc)
  }
})

const requireOperator = Effect.fn("Operators.require")(function* (input: {
  readonly operators: ReadonlyArray<string>
  readonly ctx: Parameters<typeof getAuthoritativeSessionFromCtx>[0]
}): Effect.fn.Return<OperatorSession, APIError> {
  const session = yield* Effect.tryPromise({
    try: () => getAuthoritativeSessionFromCtx(input.ctx),
    catch: kept
  })
  if (session === null) return yield* Effect.fail(APIError.fromStatus("UNAUTHORIZED"))
  if (marked(session.session) || !namedOperator(input.operators, session.user))
    return yield* Effect.fail(refused("OPERATOR_FORBIDDEN", "Only a named Inventory operator can do that."))
  return session
})

interface ActivityLine {
  readonly action: string
  readonly memberId: string
  readonly memberName: string
  readonly operatorId: string
  readonly operatorName: string
}

const record = (
  create: (input: {
    readonly model: string
    readonly data: ActivityLine & { readonly createdAt: Date }
  }) => Promise<unknown>,
  line: ActivityLine,
  createdAt: Date
) =>
  Effect.tryPromise({
    try: () => create({ model: "operatorActivity", data: { ...line, createdAt } }),
    catch: kept
  })

const userBody = S.toStandardSchemaV1(S.Struct({ userId: S.String, banReason: S.optional(S.String) }))
const sessionBody = S.toStandardSchemaV1(S.Struct({ sessionToken: S.String }))

/**
 * The Admin plugin gated on the named operator list, plus the account activity it writes.
 *
 * @category constructors
 */
export const accountOperators = (input: { readonly operators: ReadonlyArray<string> }): AuthPluginDeclaration => {
  const native = admin({
    defaultRole: "user",
    adminRoles: ["operator"],
    impersonationSessionDuration: impersonationHour / 1000,
    roles: { user: userAc, operator: userAc }
  })
  const operators = input.operators
  const banUser = createAuthEndpoint(
    "/admin/ban-user",
    { method: "POST", body: userBody, requireHeaders: true },
    (ctx) =>
      Effect.gen(function* () {
        const actor = yield* requireOperator({ operators, ctx })
        const { createdAt } = yield* clock()
        if (ctx.body.userId === actor.user.id)
          return yield* Effect.fail(
            APIError.from("BAD_REQUEST", { code: "OPERATOR_FORBIDDEN", message: "You cannot ban your own account." })
          )
        const target = yield* Effect.tryPromise({
          try: () => ctx.context.internalAdapter.findUserById(ctx.body.userId),
          catch: kept
        }).pipe(Effect.map(O.fromNullishOr), Effect.flatMap(accountOf))
        const user = yield* Effect.tryPromise({
          try: () =>
            ctx.context.internalAdapter.updateUser(ctx.body.userId, {
              banned: true,
              banReason: ctx.body.banReason ?? "No reason",
              banExpires: null,
              updatedAt: createdAt
            }),
          catch: kept
        })
        yield* Effect.tryPromise({
          try: () => ctx.context.internalAdapter.deleteUserSessions(ctx.body.userId),
          catch: kept
        })
        yield* record(
          ctx.context.adapter.create,
          {
            action: "Banned",
            memberId: target.id,
            memberName: target.name,
            operatorId: actor.user.id,
            operatorName: actor.user.name
          },
          createdAt
        )
        return { user }
      }).pipe(hook)
  )
  const unbanUser = createAuthEndpoint(
    "/admin/unban-user",
    { method: "POST", body: userBody, requireHeaders: true },
    (ctx) =>
      Effect.gen(function* () {
        const actor = yield* requireOperator({ operators, ctx })
        const { createdAt } = yield* clock()
        const target = yield* Effect.tryPromise({
          try: () => ctx.context.internalAdapter.findUserById(ctx.body.userId),
          catch: kept
        }).pipe(Effect.map(O.fromNullishOr), Effect.flatMap(accountOf))
        const user = yield* Effect.tryPromise({
          try: () =>
            ctx.context.internalAdapter.updateUser(ctx.body.userId, {
              banned: false,
              banReason: null,
              banExpires: null,
              updatedAt: createdAt
            }),
          catch: kept
        })
        yield* record(
          ctx.context.adapter.create,
          {
            action: "Unbanned",
            memberId: target.id,
            memberName: target.name,
            operatorId: actor.user.id,
            operatorName: actor.user.name
          },
          createdAt
        )
        return { user }
      }).pipe(hook)
  )
  const revokeUserSessions = createAuthEndpoint(
    "/admin/revoke-user-sessions",
    { method: "POST", body: userBody, requireHeaders: true },
    (ctx) =>
      Effect.gen(function* () {
        const actor = yield* requireOperator({ operators, ctx })
        const { createdAt } = yield* clock()
        const target = yield* Effect.tryPromise({
          try: () => ctx.context.internalAdapter.findUserById(ctx.body.userId),
          catch: kept
        }).pipe(Effect.map(O.fromNullishOr), Effect.flatMap(accountOf))
        yield* Effect.tryPromise({
          try: () => ctx.context.internalAdapter.deleteUserSessions(ctx.body.userId),
          catch: kept
        })
        yield* record(
          ctx.context.adapter.create,
          {
            action: "EndedSessions",
            memberId: target.id,
            memberName: target.name,
            operatorId: actor.user.id,
            operatorName: actor.user.name
          },
          createdAt
        )
        return { success: true }
      }).pipe(hook)
  )
  const revokeUserSession = createAuthEndpoint(
    "/admin/revoke-user-session",
    { method: "POST", body: sessionBody, requireHeaders: true },
    (ctx) =>
      Effect.gen(function* () {
        const actor = yield* requireOperator({ operators, ctx })
        const { createdAt } = yield* clock()
        const found = yield* Effect.tryPromise({
          try: () => ctx.context.internalAdapter.findSession(ctx.body.sessionToken),
          catch: kept
        })
        yield* Effect.tryPromise({
          try: () => ctx.context.internalAdapter.deleteSession(ctx.body.sessionToken),
          catch: kept
        })
        if (found !== null)
          yield* record(
            ctx.context.adapter.create,
            {
              action: "EndedSession",
              memberId: found.user.id,
              memberName: found.user.name,
              operatorId: actor.user.id,
              operatorName: actor.user.name
            },
            createdAt
          )
        return { success: true }
      }).pipe(hook)
  )
  const impersonateUser = createAuthEndpoint(
    "/admin/impersonate-user",
    { method: "POST", body: userBody, requireHeaders: true },
    (ctx) =>
      Effect.gen(function* () {
        const actor = yield* requireOperator({ operators, ctx })
        const { createdAt, expiresAt } = yield* clock()
        if (ctx.body.userId === actor.user.id)
          return yield* Effect.fail(refused("OPERATOR_FORBIDDEN", "You cannot sign in as your own account."))
        const target = yield* Effect.tryPromise({
          try: () => ctx.context.internalAdapter.findUserById(ctx.body.userId),
          catch: kept
        }).pipe(Effect.map(O.fromNullishOr), Effect.flatMap(accountOf))
        const session = yield* Effect.tryPromise({
          try: () =>
            ctx.context.internalAdapter.createSession(
              target.id,
              true,
              { impersonatedBy: actor.user.id, impersonatorName: actor.user.name, expiresAt },
              true
            ),
          catch: kept
        })
        if (session === null) return yield* Effect.fail(unavailable())
        deleteSessionCookie(ctx)
        const remembered = yield* Effect.tryPromise({
          try: () => ctx.getSignedCookie(ctx.context.authCookies.dontRememberToken.name, ctx.context.secret),
          catch: kept
        })
        const adminCookie = ctx.context.createAuthCookie("admin_session")
        yield* Effect.tryPromise({
          try: () =>
            ctx.setSignedCookie(
              adminCookie.name,
              `${actor.session.token}:${remembered ?? ""}`,
              ctx.context.secret,
              ctx.context.authCookies.sessionToken.attributes
            ),
          catch: kept
        })
        yield* Effect.tryPromise({
          try: () => setSessionCookie(ctx, { session, user: target }, true),
          catch: kept
        })
        yield* record(
          ctx.context.adapter.create,
          {
            action: "SignedInAs",
            memberId: target.id,
            memberName: target.name,
            operatorId: actor.user.id,
            operatorName: actor.user.name
          },
          createdAt
        )
        return { session, user: target }
      }).pipe(hook)
  )
  const plugin: BetterAuthPlugin = {
    ...native,
    endpoints: {
      banUser,
      unbanUser,
      revokeUserSession,
      revokeUserSessions,
      impersonateUser,
      stopImpersonating: native.endpoints.stopImpersonating
    },
    hooks: {
      ...native.hooks,
      before: [
        {
          matcher: (context) => A.contains(membershipPaths, context.path) || context.path === "/change-password",
          handler: createAuthMiddleware((ctx) =>
            Effect.gen(function* () {
              const session = yield* Effect.tryPromise({
                try: () => getAuthoritativeSessionFromCtx(ctx),
                catch: kept
              })
              if (session === null) return
              const impersonating = marked(session.session)
              const operator = namedOperator(operators, session.user)
              if (ctx.path === "/change-password" && impersonating)
                return yield* Effect.fail(
                  refused(
                    "OPERATOR_CANNOT_SET_PASSWORD",
                    "An operator cannot set a password while signed in as a person."
                  )
                )
              if (A.contains(membershipPaths, ctx.path) && (operator || impersonating))
                return yield* Effect.fail(
                  refused("OPERATOR_CANNOT_CHANGE_MEMBERSHIP", "An operator cannot change a membership.")
                )
            }).pipe(hook)
          )
        }
      ]
    }
  }
  const activity: BetterAuthPlugin = {
    id: "operator-activity",
    schema: {
      session: {
        fields: {
          impersonatorName: { type: "string", required: false, input: false }
        }
      },
      operatorActivity: {
        fields: {
          operatorId: { type: "string", required: true, input: false },
          operatorName: { type: "string", required: true, input: false },
          memberId: { type: "string", required: true, input: false },
          memberName: { type: "string", required: true, input: false },
          action: { type: "string", required: true, input: false },
          createdAt: { type: "date", required: true, input: false }
        }
      }
    }
  }
  return {
    id: native.id,
    stores: PluginStores.Enum.Both,
    plugins: [plugin, activity],
    disabledPaths: closedOperatorPaths
  }
}
