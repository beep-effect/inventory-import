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
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import type { GenericEndpointContext } from "@better-auth/core"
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
import { withStatics } from "@beep/schema/SchemaUtils"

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

const refused: {
  (message: string): (code: string) => APIError
  (code: string, message: string): APIError
} = dual(2, (code: string, message: string): APIError => APIError.from("FORBIDDEN", { code, message }))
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
  S.Struct({ impersonatedBy: S.OptionFromOptionalNullOr(S.String) }).pipe(
    $I.annotate("Impersonation", { description: "The operator a session impersonates for, when it is marked" })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

const marked = (session: unknown) =>
  O.exists(Impersonation.decodeUnknownOption(session), ({ impersonatedBy }) => O.exists(impersonatedBy, Str.isNonEmpty))

/** An email compared whatever its case: decoding lowercases it. */
const FoldedEmail = S.String.pipe(
  S.decodeTo(S.String, SchemaTransformation.toLowerCase()),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

class OperatorAccount extends S.Opaque<OperatorAccount, { readonly brand: unique symbol }>()(
  S.Struct({ email: S.RedactedFromValue(FoldedEmail), emailVerified: S.Boolean }).pipe(
    $I.annotate("OperatorAccount", {
      description: "A signed-in account's email, lowercased, and whether it is verified"
    })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

/** A signed-in account on the named list, with a verified email. */
const namedOperator: {
  (operators: ReadonlyArray<string>): (user: unknown) => boolean
  (user: unknown, operators: ReadonlyArray<string>): boolean
} = dual(2, (user: unknown, operators: ReadonlyArray<string>): boolean =>
  O.exists(
    OperatorAccount.decodeUnknownOption(user),
    (account) =>
      account.emailVerified === true &&
      A.some(operators, (operator) => O.contains(FoldedEmail.decodeOption(operator), Redacted.value(account.email)))
  )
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

const requireOperator = Effect.fn("Operators.require")(function* (input: {
  readonly operators: ReadonlyArray<string>
  readonly ctx: GenericEndpointContext
}): Effect.fn.Return<OperatorSession, APIError> {
  const found = yield* Effect.tryPromise({
    try: () => getAuthoritativeSessionFromCtx(input.ctx),
    catch: kept
  }).pipe(Effect.map(O.fromNullishOr))
  if (O.isNone(found)) return yield* Effect.fail(APIError.fromStatus("UNAUTHORIZED"))
  const session = found.value
  if (marked(session.session) || !namedOperator(session.user, input.operators))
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

/** Writes one line of operator activity. */
const record: {
  (create: DBAdapter["create"], createdAt: Date): (line: ActivityLine) => Effect.Effect<unknown, APIError>
  (line: ActivityLine, create: DBAdapter["create"], createdAt: Date): Effect.Effect<unknown, APIError>
} = dual(3, (line: ActivityLine, create: DBAdapter["create"], createdAt: Date): Effect.Effect<unknown, APIError> =>
  Effect.tryPromise({
    try: () => create({ model: "operatorActivity", data: { ...line, createdAt } }),
    catch: kept
  })
)

class UserBody extends S.Opaque<UserBody, { readonly brand: unique symbol }>()(
  S.Struct({ userId: S.String, banReason: S.String.pipe(S.withDecodingDefault(Effect.succeed("No reason"))) }).pipe(
    $I.annotate("UserBody", { description: "An operator request naming an account, and a ban's reason" })
  )
) {}

class SessionBody extends S.Opaque<SessionBody, { readonly brand: unique symbol }>()(
  S.Struct({ sessionToken: S.RedactedFromValue(S.String) }).pipe(
    $I.annotate("SessionBody", { description: "An operator request naming one session by its token" })
  )
) {}

const userBody = S.toStandardSchemaV1(UserBody)
const sessionBody = S.toStandardSchemaV1(SessionBody)

/** One operator request: the endpoint's context, its decoded body, and the named operator list. */
interface OperatorCall<Body> {
  readonly ctx: GenericEndpointContext
  readonly body: Body
  readonly operators: ReadonlyArray<string>
}

/** The account a request names, or `USER_NOT_FOUND`. */
const targetOf = Effect.fn("Operators.target")(function* (
  call: OperatorCall<UserBody>
): Effect.fn.Return<User, APIError> {
  return yield* Effect.tryPromise({
    try: () => call.ctx.context.internalAdapter.findUserById(call.body.userId),
    catch: kept
  }).pipe(Effect.map(O.fromNullishOr), Effect.flatMap(accountOf))
})

const banning = Effect.fn("Operators.ban")(function* (
  call: OperatorCall<UserBody>
): Effect.fn.Return<{ readonly user: User }, APIError> {
  const { ctx, body } = call
  const actor = yield* requireOperator(call)
  const { createdAt } = yield* clock()
  if (body.userId === actor.user.id)
    return yield* Effect.fail(
      APIError.from("BAD_REQUEST", { code: "OPERATOR_FORBIDDEN", message: "You cannot ban your own account." })
    )
  const target = yield* targetOf(call)
  const user = yield* Effect.tryPromise({
    try: () =>
      ctx.context.internalAdapter.updateUser(body.userId, {
        banned: true,
        banReason: body.banReason,
        banExpires: null,
        updatedAt: createdAt
      }),
    catch: kept
  })
  yield* Effect.tryPromise({
    try: () => ctx.context.internalAdapter.deleteUserSessions(body.userId),
    catch: kept
  })
  yield* record(
    {
      action: "Banned",
      memberId: target.id,
      memberName: target.name,
      operatorId: actor.user.id,
      operatorName: actor.user.name
    },
    ctx.context.adapter.create,
    createdAt
  )
  return { user }
})

const unbanning = Effect.fn("Operators.unban")(function* (
  call: OperatorCall<UserBody>
): Effect.fn.Return<{ readonly user: User }, APIError> {
  const { ctx, body } = call
  const actor = yield* requireOperator(call)
  const { createdAt } = yield* clock()
  const target = yield* targetOf(call)
  const user = yield* Effect.tryPromise({
    try: () =>
      ctx.context.internalAdapter.updateUser(body.userId, {
        banned: false,
        banReason: null,
        banExpires: null,
        updatedAt: createdAt
      }),
    catch: kept
  })
  yield* record(
    {
      action: "Unbanned",
      memberId: target.id,
      memberName: target.name,
      operatorId: actor.user.id,
      operatorName: actor.user.name
    },
    ctx.context.adapter.create,
    createdAt
  )
  return { user }
})

const endingSessions = Effect.fn("Operators.endSessions")(function* (
  call: OperatorCall<UserBody>
): Effect.fn.Return<{ readonly success: boolean }, APIError> {
  const { ctx, body } = call
  const actor = yield* requireOperator(call)
  const { createdAt } = yield* clock()
  const target = yield* targetOf(call)
  yield* Effect.tryPromise({
    try: () => ctx.context.internalAdapter.deleteUserSessions(body.userId),
    catch: kept
  })
  yield* record(
    {
      action: "EndedSessions",
      memberId: target.id,
      memberName: target.name,
      operatorId: actor.user.id,
      operatorName: actor.user.name
    },
    ctx.context.adapter.create,
    createdAt
  )
  return { success: true }
})

const endingSession = Effect.fn("Operators.endSession")(function* (
  call: OperatorCall<SessionBody>
): Effect.fn.Return<{ readonly success: boolean }, APIError> {
  const { ctx, body } = call
  const token = Redacted.value(body.sessionToken)
  const actor = yield* requireOperator(call)
  const { createdAt } = yield* clock()
  const found = yield* Effect.tryPromise({
    try: () => ctx.context.internalAdapter.findSession(token),
    catch: kept
  }).pipe(Effect.map(O.fromNullishOr))
  yield* Effect.tryPromise({
    try: () => ctx.context.internalAdapter.deleteSession(token),
    catch: kept
  })
  yield* O.match(found, {
    onNone: () => Effect.void,
    onSome: (ended) =>
      record(
        {
          action: "EndedSession",
          memberId: ended.user.id,
          memberName: ended.user.name,
          operatorId: actor.user.id,
          operatorName: actor.user.name
        },
        ctx.context.adapter.create,
        createdAt
      )
  })
  return { success: true }
})

const signingInAs = Effect.fn("Operators.signInAs")(function* (
  call: OperatorCall<UserBody>
): Effect.fn.Return<{ readonly session: Session; readonly user: User }, APIError> {
  const { ctx, body } = call
  const actor = yield* requireOperator(call)
  const { createdAt, expiresAt } = yield* clock()
  if (body.userId === actor.user.id)
    return yield* Effect.fail(refused("OPERATOR_FORBIDDEN", "You cannot sign in as your own account."))
  const target = yield* targetOf(call)
  const created = yield* Effect.tryPromise({
    try: () =>
      ctx.context.internalAdapter.createSession(
        target.id,
        true,
        { impersonatedBy: actor.user.id, impersonatorName: actor.user.name, expiresAt },
        true
      ),
    catch: kept
  }).pipe(Effect.map(O.fromNullishOr))
  if (O.isNone(created)) return yield* Effect.fail(unavailable())
  const session = created.value
  deleteSessionCookie(ctx)
  const remembered = yield* Effect.tryPromise({
    try: () => ctx.getSignedCookie(ctx.context.authCookies.dontRememberToken.name, ctx.context.secret),
    catch: kept
  }).pipe(Effect.map(O.fromNullOr))
  const adminCookie = ctx.context.createAuthCookie("admin_session")
  yield* Effect.tryPromise({
    try: () =>
      ctx.setSignedCookie(
        adminCookie.name,
        O.match(remembered, {
          onNone: () => `${actor.session.token}:`,
          onSome: (value) => `${actor.session.token}:${value}`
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
  yield* record(
    {
      action: "SignedInAs",
      memberId: target.id,
      memberName: target.name,
      operatorId: actor.user.id,
      operatorName: actor.user.name
    },
    ctx.context.adapter.create,
    createdAt
  )
  return { session, user: target }
})

/** Refuses a password change while signed in as a person, and a membership change by or for an operator. */
const guardingOperator = Effect.fn("Operators.guard")(function* (input: {
  readonly ctx: GenericEndpointContext
  readonly operators: ReadonlyArray<string>
}): Effect.fn.Return<void, APIError> {
  const { ctx, operators } = input
  const found = yield* Effect.tryPromise({
    try: () => getAuthoritativeSessionFromCtx(ctx),
    catch: kept
  }).pipe(Effect.map(O.fromNullishOr))
  if (O.isNone(found)) return
  const session = found.value
  const impersonating = marked(session.session)
  const operator = namedOperator(session.user, operators)
  if (ctx.path === "/change-password" && impersonating)
    return yield* Effect.fail(
      refused("OPERATOR_CANNOT_SET_PASSWORD", "An operator cannot set a password while signed in as a person.")
    )
  if (A.contains(membershipPaths, ctx.path) && (operator || impersonating))
    return yield* Effect.fail(refused("OPERATOR_CANNOT_CHANGE_MEMBERSHIP", "An operator cannot change a membership."))
})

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
    (ctx) => hook(banning({ ctx, body: ctx.body, operators }))
  )
  const unbanUser = createAuthEndpoint(
    "/admin/unban-user",
    { method: "POST", body: userBody, requireHeaders: true },
    (ctx) => hook(unbanning({ ctx, body: ctx.body, operators }))
  )
  const revokeUserSessions = createAuthEndpoint(
    "/admin/revoke-user-sessions",
    { method: "POST", body: userBody, requireHeaders: true },
    (ctx) => hook(endingSessions({ ctx, body: ctx.body, operators }))
  )
  const revokeUserSession = createAuthEndpoint(
    "/admin/revoke-user-session",
    { method: "POST", body: sessionBody, requireHeaders: true },
    (ctx) => hook(endingSession({ ctx, body: ctx.body, operators }))
  )
  const impersonateUser = createAuthEndpoint(
    "/admin/impersonate-user",
    { method: "POST", body: userBody, requireHeaders: true },
    (ctx) => hook(signingInAs({ ctx, body: ctx.body, operators }))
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
          handler: createAuthMiddleware((ctx) => hook(guardingOperator({ ctx, operators })))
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
