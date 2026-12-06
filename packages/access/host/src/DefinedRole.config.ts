/**
 * Holds admin-defined roles to the decision: a role names admin, editor or viewer as its base and can only keep
 * plugin permissions that base already has. Team create, update and delete then follow the defined role when a
 * member holds one, and the stored role otherwise.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { BetterAuthPlugin } from "better-auth"
import { APIError, createAuthMiddleware, sessionMiddleware } from "better-auth/api"

import { hook } from "@beep/better-auth/Hooks"
import { UnknownValue } from "@beep/schema/Wire"

import type { TeamActionName } from "@inventory/access-contract/People/values/PluginPermissions.value"
import { PluginPermissions } from "@inventory/access-contract/People/values/PluginPermissions.value"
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
    role: S.String,
    permission: S.Record(S.String, S.Array(S.String)),
    additionalFields: S.Struct({
      base: Role
    })
  }).pipe(
    $I.annotate("CreateRoleBody", { description: "A defined role's create request: its name, permissions and base" })
  )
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

/** Refuses a defined role that would grant more than its base. */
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
      activeOrganizationId: S.String.pipe(
        S.annotateKey({ description: "The organization the session acts in, when one is chosen" }),
        S.NullOr,
        S.optional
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
  if (Str.endsWith("create-team")(path)) return "create"
  if (Str.endsWith("update-team")(path)) return "update"
  return "delete"
}

class OrganizationBody extends S.Opaque<OrganizationBody, { readonly brand: unique symbol }>()(
  S.Struct({ organizationId: S.String }).pipe(
    $I.annotate("OrganizationBody", { description: "A team request body that names its organization" })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

interface TeamScope {
  readonly organizationId: string
  readonly userId: string
}

/** The organization named in the request body, or else the session's active one. */
const organizationIdOf: {
  (active: O.Option<string>): (body: unknown) => O.Option<string>
  (body: unknown, active: O.Option<string>): O.Option<string>
} = dual(2, (body: unknown, active: O.Option<string>): O.Option<string> =>
  OrganizationBody.decodeUnknownOption(body).pipe(
    O.map((decoded) => decoded.organizationId),
    O.orElse(() => active)
  )
)

const scopeOf = (change: TeamChange): O.Option<TeamScope> => {
  const session = AuthSession.decodeUnknownOption(change.session)
  return O.all({
    userId: O.flatMap(session, (signedIn) => O.some(signedIn.user.id)),
    organizationId: organizationIdOf(
      change.body,
      O.flatMap(session, (signedIn) => O.fromNullishOr(signedIn.session.activeOrganizationId))
    )
  })
}

const definedRoleName = (member: MemberRow | null): O.Option<string> =>
  O.fromNullishOr(member?.definedRole).pipe(O.filter(Str.isNonEmpty))

const permissionsOfStored = (permission: unknown): O.Option<PluginPermissions> =>
  O.flatMap(UnknownValue.FromJson.decodeUnknownOption(permission), asPermissions)

/** The organization's defined role of that name, as the store holds it. */
const findDefinedRole: {
  (organizationId: string, role: string): (change: TeamChange) => Effect.Effect<unknown, APIError>
  (change: TeamChange, organizationId: string, role: string): Effect.Effect<unknown, APIError>
} = dual(3, (change: TeamChange, organizationId: string, role: string): Effect.Effect<unknown, APIError> =>
  change.findOne({
    model: "organizationRole",
    where: [
      { field: "organizationId", value: organizationId },
      { field: "role", value: role }
    ]
  })
)

/** Whether a stored defined role's permissions allow this team action for the member's role. */
const allowsTeamChange: {
  (permission: unknown, action: TeamActionName): (role: Role) => boolean
  (role: Role, permission: unknown, action: TeamActionName): boolean
} = dual(3, (role: Role, permission: unknown, action: TeamActionName): boolean => {
  const permissions = permissionsOfStored(permission)
  if (O.isNone(permissions)) return false
  return teamActionAllowed({ role, defined: permissions, action })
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
  const stored = yield* findDefinedRole(change, scope.value.organizationId, definedRole.value)
  const permission = S.decodeUnknownOption(S.Struct({ permission: S.Unknown }))(stored)
  if (O.isNone(permission) || !allowsTeamChange(role.value, permission.value.permission, teamActionOf(change.path))) {
    return yield* Effect.fail(teamRefused)
  }
})

/**
 * Before-middleware for defined roles and the team changes they can take away.
 *
 * @category constants
 */
export const definedRoleLimits = {
  id: "defined-role-limits",
  middlewares: [
    {
      path: "/organization/create-role",
      middleware: createAuthMiddleware({ use: [sessionMiddleware] }, (ctx) => hook(guardCreateRole(ctx.body)))
    },
    ...A.map(["/organization/create-team", "/organization/update-team", "/organization/remove-team"], (path) => ({
      path,
      middleware: createAuthMiddleware({ use: [sessionMiddleware] }, (ctx) =>
        hook(
          guardTeamChange({
            body: ctx.body,
            session: ctx.context.session,
            path,
            findOne: (query) =>
              Effect.tryPromise({
                try: () => ctx.context.adapter.findOne({ model: query.model, where: A.copy(query.where) }),
                catch: () => teamRefused
              })
          })
        )
      )
    }))
  ]
} satisfies BetterAuthPlugin
