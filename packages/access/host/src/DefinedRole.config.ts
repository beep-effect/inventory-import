/**
 * {@link definedRoleLimits} holds admin-defined roles to the decision: a role names admin, editor or viewer as its base
 * {@link Role} and can only keep plugin permissions that base already has ({@link permissionsFitBase}). Team create,
 * update and delete are checked by {@link teamActionAllowed} and follow the defined role when a member holds one, and
 * the stored role otherwise.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { GenericEndpointContext, HookEndpointContext } from "@better-auth/core"
import type { BetterAuthPlugin } from "better-auth"
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api"

import { hook } from "@beep/better-auth/Hooks"
import { UnknownValue } from "@beep/schema/Wire"

import { PluginPermissions, TeamActionName } from "@inventory/access-contract/People/values/PluginPermissions.value"
import { permissionsFitBase, teamActionAllowed } from "@inventory/access-domain/People/PluginPermission.rules"
import { Role } from "@inventory/kernel/Role"

import { $I } from "./internal/identity.ts"

const beyondBase = APIError.from("BAD_REQUEST", {
  code: "DEFINED_ROLE_BEYOND_BASE",
  message: "A defined role can only keep permissions its base role already has."
})

const teamRefused = APIError.from("FORBIDDEN", {
  code: "DEFINED_ROLE_TEAM",
  message: "That defined role does not include this team change."
})

class CreateRoleBody extends S.Opaque<CreateRoleBody, { readonly brand: unique symbol }>()(
  S.Struct({
    role: S.String.pipe(S.annotateKey({ description: "The defined role's name" })),
    permission: S.Record(S.String, S.Array(S.String)).pipe(
      S.annotateKey({ description: "The actions the role keeps, by resource" })
    ),
    additionalFields: S.Struct({
      base: Role.pipe(S.annotateKey({ description: "The built-in role it narrows" }))
    }).pipe(S.annotateKey({ description: "The fields this app adds to a defined role" }))
  }).pipe($I.annotate("CreateRoleBody", { description: "A request to create a defined role" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

const asPermissions = (value: unknown): O.Option<PluginPermissions> => {
  const record = S.decodeUnknownOption(S.Record(S.String, S.Array(S.String)))(value)
  if (O.isNone(record)) return O.none()
  const read = (key: string): ReadonlyArray<string> => R.get(record.value, key).pipe(O.toArray, A.flatten)
  return PluginPermissions.decodeUnknownOption({
    organization: read("organization"),
    member: read("member"),
    invitation: read("invitation"),
    team: read("team"),
    ac: read("ac")
  })
}

/** A built-in role's name, in any case and with any surrounding spaces. */
const reservedName = /^\s*(?:admin|editor|viewer|owner|member)\s*$/i

const reserved = (name: string): boolean => reservedName.test(name)

/** Refuses a role when {@link permissionsFitBase} finds permissions beyond its base role. */
const guardCreateRole = (body: unknown): Effect.Effect<void, APIError> => {
  const decoded = CreateRoleBody.decodeUnknownOption(body)
  if (O.isNone(decoded) || reserved(decoded.value.role)) return Effect.fail(beyondBase)
  const permissions = asPermissions(decoded.value.permission)
  if (
    O.isNone(permissions) ||
    !permissionsFitBase({ base: decoded.value.additionalFields.base, permissions: permissions.value })
  ) {
    return Effect.fail(beyondBase)
  }
  return Effect.void
}

interface MemberRow {
  readonly role: string
  readonly definedRole?: string | null | undefined
}

class AuthSession extends S.Opaque<AuthSession, { readonly brand: unique symbol }>()(
  S.Struct({
    user: S.Struct({ id: S.String.pipe(S.annotateKey({ description: "The signed-in account" })) }),
    session: S.Struct({
      activeOrganizationId: S.OptionFromOptionalNullOr(S.String).pipe(
        S.annotateKey({ description: "The organization the session acts in, when one is chosen" })
      )
    })
  }).pipe($I.annotate("AuthSession", { description: "The session a team change is made in" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

interface MembershipQuery {
  readonly model: string
  readonly where: ReadonlyArray<{ readonly field: string; readonly value: string }>
}

interface TeamChange {
  readonly body: unknown
  readonly session: unknown
  readonly findOne: (query: MembershipQuery) => Effect.Effect<unknown, APIError>
  readonly path: string
}

const teamActionOf = (path: string): TeamActionName => {
  if (Str.endsWith("create-team")(path)) return TeamActionName.Enum.create
  if (Str.endsWith("update-team")(path)) return TeamActionName.Enum.update
  return TeamActionName.Enum.delete
}

class OrganizationBody extends S.Opaque<OrganizationBody, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String }).pipe(
    $I.annotate("OrganizationBody", { description: "A team request body that names its organization" })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

class UpdateOrganizationBody extends S.Opaque<UpdateOrganizationBody, { readonly brand: unique symbol }>()(
  S.Struct({ data: S.Struct({ organizationId: S.String }) }).pipe(
    $I.annotate("UpdateOrganizationBody", { description: "A team update body that names its organization" })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

interface TeamScope {
  readonly organizationId: string
  readonly userId: string
}

/** The organization named in the request body or update payload, or else the session's active one. */
const organizationIdOf: {
  (active: O.Option<string>): (body: unknown) => O.Option<string>
  (body: unknown, active: O.Option<string>): O.Option<string>
} = dual(2, (body: unknown, active: O.Option<string>): O.Option<string> =>
  OrganizationBody.decodeUnknownOption(body).pipe(
    O.map((decoded) => decoded.organizationId),
    O.orElse(() =>
      UpdateOrganizationBody.decodeUnknownOption(body).pipe(O.map((decoded) => decoded.data.organizationId))
    ),
    O.orElse(() => active)
  )
)

const scopeOf = (change: TeamChange): O.Option<TeamScope> => {
  const session = AuthSession.decodeUnknownOption(change.session)
  return O.all({
    userId: O.flatMap(session, (signedIn) => O.some(signedIn.user.id)),
    organizationId: organizationIdOf(
      change.body,
      O.flatMap(session, (signedIn) => signedIn.session.activeOrganizationId)
    )
  })
}

const definedRoleName = (member: MemberRow | null): O.Option<string> =>
  O.fromNullishOr(member?.definedRole).pipe(O.filter(Str.isNonEmpty))

const permissionsOfStored = (permission: unknown): O.Option<PluginPermissions> =>
  O.flatMap(UnknownValue.FromJson.decodeUnknownOption(permission), asPermissions)

/** A defined role, named in one organization. */
interface DefinedRoleOf {
  readonly organizationId: string
  readonly role: string
}

const findDefinedRole: {
  (of: DefinedRoleOf): (change: TeamChange) => Effect.Effect<unknown, APIError>
  (change: TeamChange, of: DefinedRoleOf): Effect.Effect<unknown, APIError>
} = dual(2, (change: TeamChange, of: DefinedRoleOf): Effect.Effect<unknown, APIError> =>
  change.findOne({
    model: "organizationRole",
    where: [
      { field: "organizationId", value: of.organizationId },
      { field: "role", value: of.role }
    ]
  })
)

/** What a stored defined role is asked to allow. */
interface TeamChangeAsked {
  readonly permission: unknown
  readonly action: TeamActionName
}

const allowsTeamChange: {
  (asked: TeamChangeAsked): (role: Role) => boolean
  (role: Role, asked: TeamChangeAsked): boolean
} = dual(2, (role: Role, asked: TeamChangeAsked): boolean => {
  const defined = permissionsOfStored(asked.permission)
  return O.isSome(defined) && teamActionAllowed({ role, defined, action: asked.action })
})

const guardTeamChange = Effect.fnUntraced(function* (change: TeamChange): Effect.fn.Return<void, APIError> {
  const scope = scopeOf(change)
  if (O.isNone(scope)) return
  const found = yield* change.findOne({
    model: "member",
    where: [
      { field: "userId", value: scope.value.userId },
      { field: "organizationId", value: scope.value.organizationId }
    ]
  })
  const member = S.decodeUnknownOption(S.Struct({ role: S.String, definedRole: S.optional(S.String) }))(found)
  if (O.isNone(member)) return
  const definedRole = definedRoleName(member.value)
  if (O.isNone(definedRole)) return
  const role = Role.decodeUnknownOption(member.value.role)
  if (O.isNone(role)) return yield* Effect.fail(teamRefused)
  const stored = yield* findDefinedRole(change, { organizationId: scope.value.organizationId, role: definedRole.value })
  const permission = S.decodeUnknownOption(S.Struct({ permission: S.Unknown }))(stored)
  if (
    O.isNone(permission) ||
    !allowsTeamChange(role.value, { permission: permission.value.permission, action: teamActionOf(change.path) })
  ) {
    return yield* Effect.fail(teamRefused)
  }
})

const guardCreateRoleRequest = Effect.fnUntraced(function* (
  ctx: GenericEndpointContext
): Effect.fn.Return<void, APIError> {
  const session = yield* Effect.tryPromise({
    try: () => getSessionFromCtx(ctx),
    catch: () => beyondBase
  })
  if (P.isNullish(session) && (P.isNotUndefined(ctx.request) || P.isNotUndefined(ctx.headers))) return
  yield* guardCreateRole(ctx.body)
})

const guardTeamRequest = Effect.fnUntraced(function* (input: {
  readonly ctx: GenericEndpointContext
  readonly path: string
}): Effect.fn.Return<void, APIError> {
  const session = yield* Effect.tryPromise({
    try: () => getSessionFromCtx(input.ctx),
    catch: () => teamRefused
  })
  yield* guardTeamChange({
    body: input.ctx.body,
    session,
    path: input.path,
    findOne: (query) =>
      Effect.tryPromise({
        try: () => input.ctx.context.adapter.findOne({ ...query, where: [...query.where] }),
        catch: () => teamRefused
      })
  })
})

/**
 * Before-hooks for checking defined roles with {@link permissionsFitBase} and team changes with
 * {@link teamActionAllowed}.
 *
 * @category constants
 */
export const definedRoleLimits = {
  id: "defined-role-limits",
  hooks: {
    before: [
      {
        matcher: (context: HookEndpointContext) => context.path === "/organization/create-role",
        handler: createAuthMiddleware((ctx) => hook(guardCreateRoleRequest(ctx)))
      },
      ...A.map(["/organization/create-team", "/organization/update-team", "/organization/remove-team"], (path) => ({
        matcher: (context: HookEndpointContext) => context.path === path,
        handler: createAuthMiddleware((ctx) => hook(guardTeamRequest({ ctx, path })))
      }))
    ]
  }
} satisfies BetterAuthPlugin
