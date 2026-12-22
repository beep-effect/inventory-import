/**
 * {@link accountOperators} gates Better Auth's Admin plugin on the same `AUTH_OPERATOR_EMAILS` list that
 * account recovery reads. An organization role never grants access. {@link closedOperatorPaths} disables
 * setting passwords and roles, creating, updating and removing users, and checking permissions.
 * {@link requireOperator} guards bans, unbans, session revocation and impersonation. The plugin records
 * those actions in `operatorActivity`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual, identity, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { InternalAdapter } from "@better-auth/core"
import type { BetterAuthPlugin, DBAdapter, Session, User } from "better-auth"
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
import { VerifiedFlag } from "./internal/authRead.ts"
import type { SignInRequest } from "./internal/changesSignIn.ts"
import { changesSignIn } from "./internal/changesSignIn.ts"
import { $I } from "./internal/identity.ts"
import { namesOperator } from "./internal/operatorEmail.ts"

/** How long an operator may stay signed in as a person. */
const impersonationHour = 60 * 60 * 1000

/**
 * Admin routes disabled by {@link accountOperators}. Ban, unban, session revocation and impersonation stay open
 * behind {@link requireOperator}.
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

// A token can outlive the marked session. Guard the initial authorization (including prior consent),
// consent itself and the device path before any grant can be made as the impersonated person.
const grantPaths = ["/oauth2/authorize", "/oauth2/consent", "/oauth2/continue", "/device/approve"]

const membershipPaths = [
  "/organization/update-member-role",
  "/organization/invite-member",
  "/organization/accept-invitation",
  "/organization/reject-invitation",
  "/organization/cancel-invitation",
  "/organization/create-team",
  "/organization/update-team",
  "/organization/remove-team",
  "/organization/add-team-member",
  "/organization/remove-team-member",
  "/organization/create-role",
  "/organization/update-role",
  "/organization/delete-role"
]

const refused: {
  (message: string): (code: string) => APIError
  (code: string, message: string): APIError
} = dual(2, (code: string, message: string): APIError => APIError.from("FORBIDDEN", { code, message }))

const guardImpersonation = Effect.fnUntraced(function* (ctx: SignInRequest): Effect.fn.Return<void, APIError> {
  if (A.contains(grantPaths, ctx.path))
    return yield* Effect.fail(
      refused("OPERATOR_CANNOT_AUTHORIZE", "An operator cannot authorize a client while signed in as a person.")
    )
  if (changesSignIn(ctx))
    return yield* Effect.fail(
      refused(
        ctx.path === "/change-password" ? "OPERATOR_CANNOT_SET_PASSWORD" : "OPERATOR_CANNOT_CHANGE_SIGN_IN",
        "You cannot change how this person signs in during support. They can make changes in their own session."
      )
    )
})

const missing = () => APIError.from("NOT_FOUND", { code: "USER_NOT_FOUND", message: "No account has that id." })
const unavailable = () =>
  APIError.from("SERVICE_UNAVAILABLE", {
    code: "OPERATOR_ACTIVITY_UNAVAILABLE",
    message: "Inventory could not record this operator action."
  })

const kept = (cause: unknown) => (isAPIError(cause) ? cause : unavailable())

interface OperatorSession {
  readonly user: { readonly id: string; readonly name: string; readonly email: string; readonly emailVerified: boolean }
  readonly session: { readonly token: string }
}

class Impersonation extends S.Opaque<Impersonation, { readonly brand: unique symbol }>()(
  S.Struct({
    impersonatedBy: S.OptionFromOptionalNullOr(S.String).pipe(
      S.annotateKey({ description: "The operator signed in as this person, when the session is marked" })
    )
  }).pipe($I.annotate("Impersonation", { description: "The operator a session impersonates for, when it is marked" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

const marked = (session: unknown) =>
  O.match(Impersonation.decodeUnknownOption(session), {
    onNone: () => false,
    onSome: ({ impersonatedBy }) => O.exists(impersonatedBy, Str.isNonEmpty)
  })

/**
 * A signed-in account whose email {@link namesOperator} finds on the list and whose verification flag
 * {@link VerifiedFlag} decodes as true.
 */
const namedOperator: {
  (user: {
    readonly email: string
    readonly emailVerified: boolean | number
  }): (operators: ReadonlyArray<string>) => boolean
  (
    operators: ReadonlyArray<string>,
    user: { readonly email: string; readonly emailVerified: boolean | number }
  ): boolean
} = dual(
  2,
  (
    operators: ReadonlyArray<string>,
    user: { readonly email: string; readonly emailVerified: boolean | number }
  ): boolean =>
    O.exists(VerifiedFlag.decodeUnknownOption(user.emailVerified), identity) && namesOperator(operators, user.email)
)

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

/**
 * Require the operator's own session for an administrative action. {@link namesOperator} checks the address
 * against the configured list, and {@link VerifiedFlag} must decode the verification flag as true.
 *
 * @category programs
 */
export const requireOperator = Effect.fn("Operators.require")(function* (input: {
  readonly operators: ReadonlyArray<string>
  readonly ctx: Parameters<typeof getAuthoritativeSessionFromCtx>[0]
}): Effect.fn.Return<OperatorSession, APIError> {
  const found = yield* Effect.tryPromise({
    try: () => getAuthoritativeSessionFromCtx(input.ctx),
    catch: kept
  }).pipe(Effect.map(O.fromNullOr))
  if (O.isNone(found)) return yield* Effect.fail(APIError.fromStatus("UNAUTHORIZED"))
  const session = found.value
  if (marked(session.session) || !namedOperator(input.operators, session.user))
    return yield* Effect.fail(refused("OPERATOR_FORBIDDEN", "Only a named Inventory operator can do that."))
  return session
})

/** One operator action on one account, and when it happened. */
interface OperatorAction {
  readonly action: string
  readonly actor: OperatorSession
  readonly member: { readonly id: string; readonly name: string }
  readonly createdAt: Date
}

/** The request an operator endpoint answers: where its activity line is written. */
interface ActivityContext {
  readonly context: { readonly adapter: { readonly create: DBAdapter["create"] } }
}

const record: {
  (act: OperatorAction): (ctx: ActivityContext) => Effect.Effect<unknown, APIError>
  (ctx: ActivityContext, act: OperatorAction): Effect.Effect<unknown, APIError>
} = dual(2, (ctx: ActivityContext, act: OperatorAction): Effect.Effect<unknown, APIError> =>
  Effect.tryPromise({
    try: () =>
      ctx.context.adapter.create({
        model: "operatorActivity",
        data: {
          action: act.action,
          memberId: act.member.id,
          memberName: act.member.name,
          operatorId: act.actor.user.id,
          operatorName: act.actor.user.name,
          createdAt: act.createdAt
        }
      }),
    catch: kept
  })
)

/** A request naming the account an operator acts on. */
interface TargetRequest {
  readonly body: { readonly userId: string }
  readonly context: { readonly internalAdapter: Pick<InternalAdapter, "findUserById"> }
}

/** The account a request's `userId` names, or a not-found refusal. */
const targetOf = (ctx: TargetRequest): Effect.Effect<User, APIError> =>
  Effect.tryPromise({
    try: () => ctx.context.internalAdapter.findUserById(ctx.body.userId),
    catch: kept
  }).pipe(Effect.map(O.fromNullishOr), Effect.flatMap(accountOf))

const userBody = S.toStandardSchemaV1(
  S.Struct({
    userId: S.String,
    banReason: S.String.pipe(S.withDecodingDefaultTypeKey(Effect.succeed("No reason")))
  })
)
const sessionBody = S.toStandardSchemaV1(S.Struct({ sessionToken: S.RedactedFromValue(S.String) }))

/**
 * An {@link AuthPluginDeclaration} that disables {@link closedOperatorPaths}, gates admin actions with
 * {@link requireOperator} and records account activity.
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
    Effect.fn("Operators.banUser")(function* (ctx): Effect.fn.Return<{ readonly user: User }, APIError> {
      const actor = yield* requireOperator({ operators, ctx })
      const { createdAt } = yield* clock()
      if (ctx.body.userId === actor.user.id)
        return yield* Effect.fail(
          APIError.from("BAD_REQUEST", { code: "OPERATOR_FORBIDDEN", message: "You cannot ban your own account." })
        )
      const target = yield* targetOf(ctx)
      const user = yield* Effect.tryPromise({
        try: () =>
          ctx.context.internalAdapter.updateUser(ctx.body.userId, {
            banned: true,
            banReason: ctx.body.banReason,
            banExpires: null,
            updatedAt: createdAt
          }),
        catch: kept
      })
      yield* Effect.tryPromise({
        try: () => ctx.context.internalAdapter.deleteUserSessions(ctx.body.userId),
        catch: kept
      })
      yield* record(ctx, { action: "Banned", actor, member: target, createdAt })
      return { user }
    }, hook)
  )
  const unbanUser = createAuthEndpoint(
    "/admin/unban-user",
    { method: "POST", body: userBody, requireHeaders: true },
    Effect.fn("Operators.unbanUser")(function* (ctx): Effect.fn.Return<{ readonly user: User }, APIError> {
      const actor = yield* requireOperator({ operators, ctx })
      const { createdAt } = yield* clock()
      const target = yield* targetOf(ctx)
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
      yield* record(ctx, { action: "Unbanned", actor, member: target, createdAt })
      return { user }
    }, hook)
  )
  const revokeUserSessions = createAuthEndpoint(
    "/admin/revoke-user-sessions",
    { method: "POST", body: userBody, requireHeaders: true },
    Effect.fn("Operators.revokeUserSessions")(function* (
      ctx
    ): Effect.fn.Return<{ readonly success: boolean }, APIError> {
      const actor = yield* requireOperator({ operators, ctx })
      const { createdAt } = yield* clock()
      const target = yield* targetOf(ctx)
      yield* Effect.tryPromise({
        try: () => ctx.context.internalAdapter.deleteUserSessions(ctx.body.userId),
        catch: kept
      })
      yield* record(ctx, { action: "EndedSessions", actor, member: target, createdAt })
      return { success: true }
    }, hook)
  )
  const revokeUserSession = createAuthEndpoint(
    "/admin/revoke-user-session",
    { method: "POST", body: sessionBody, requireHeaders: true },
    Effect.fn("Operators.revokeUserSession")(function* (
      ctx
    ): Effect.fn.Return<{ readonly success: boolean }, APIError> {
      const actor = yield* requireOperator({ operators, ctx })
      const { createdAt } = yield* clock()
      const token = Redacted.value(ctx.body.sessionToken)
      const found = yield* Effect.tryPromise({
        try: () => ctx.context.internalAdapter.findSession(token),
        catch: kept
      }).pipe(Effect.map(O.fromNullOr))
      yield* Effect.tryPromise({
        try: () => ctx.context.internalAdapter.deleteSession(token),
        catch: kept
      })
      if (O.isSome(found)) yield* record(ctx, { action: "EndedSession", actor, member: found.value.user, createdAt })
      return { success: true }
    }, hook)
  )
  const impersonateUser = createAuthEndpoint(
    "/admin/impersonate-user",
    { method: "POST", body: userBody, requireHeaders: true },
    Effect.fn("Operators.impersonateUser")(function* (
      ctx
    ): Effect.fn.Return<{ readonly session: Session; readonly user: User }, APIError> {
      const actor = yield* requireOperator({ operators, ctx })
      const { createdAt, expiresAt } = yield* clock()
      if (ctx.body.userId === actor.user.id)
        return yield* Effect.fail(refused("OPERATOR_FORBIDDEN", "You cannot sign in as your own account."))
      const target = yield* targetOf(ctx)
      const created = yield* Effect.tryPromise({
        try: () =>
          ctx.context.internalAdapter.createSession(
            target.id,
            true,
            { impersonatedBy: actor.user.id, impersonatorName: actor.user.name, createdAt, expiresAt },
            true
          ),
        catch: kept
      }).pipe(Effect.map(O.fromNullOr))
      if (O.isNone(created)) return yield* Effect.fail(unavailable())
      const session = created.value
      deleteSessionCookie(ctx)
      const remembered = yield* Effect.tryPromise({
        try: () => ctx.getSignedCookie(ctx.context.authCookies.dontRememberToken.name, ctx.context.secret),
        catch: kept
      }).pipe(Effect.map((cookie) => O.filter(O.fromNullOr(cookie), Str.isString)))
      const adminCookie = ctx.context.createAuthCookie("admin_session")
      yield* Effect.tryPromise({
        try: () =>
          ctx.setSignedCookie(
            adminCookie.name,
            O.match(remembered, {
              onNone: () => `${actor.session.token}:`,
              onSome: (choice) => `${actor.session.token}:${choice}`
            }),
            ctx.context.secret,
            ctx.context.authCookies.sessionToken.attributes
          ),
        catch: kept
      })
      yield* Effect.tryPromise({
        try: () => setSessionCookie(ctx, { session, user: target }, true),
        catch: kept
      })
      yield* record(ctx, { action: "SignedInAs", actor, member: target, createdAt })
      return { session, user: target }
    }, hook)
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
          matcher: (context) =>
            A.contains(membershipPaths, context.path) || A.contains(grantPaths, context.path) || changesSignIn(context),
          handler: createAuthMiddleware(
            Effect.fn("Operators.guardSupportSession")(function* (ctx): Effect.fn.Return<void, APIError> {
              const found = yield* Effect.tryPromise({
                try: () => getAuthoritativeSessionFromCtx(ctx),
                catch: kept
              }).pipe(Effect.map(O.fromNullOr))
              if (O.isNone(found)) return
              const session = found.value
              const impersonating = marked(session.session)
              const operator = namedOperator(operators, session.user)
              if (impersonating) {
                yield* guardImpersonation({
                  path: ctx.path,
                  ...R.getSomes({ headers: O.fromUndefinedOr(ctx.headers) })
                })
              }
              if (A.contains(membershipPaths, ctx.path) && (operator || impersonating))
                return yield* Effect.fail(
                  refused("OPERATOR_CANNOT_CHANGE_MEMBERSHIP", "An operator cannot change a membership.")
                )
            }, hook)
          )
        }
      ]
    }
  }
  const activity: BetterAuthPlugin = {
    id: "operator-activity",
    schema: {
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
