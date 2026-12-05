/**
 * Holds admin-defined roles to the decision: a role names admin, editor or viewer as its base and can only keep
 * plugin permissions that base already has. Team create, update and delete then follow the defined role when a
 * member holds one, and the stored role otherwise.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { BetterAuthPlugin } from "better-auth"
import { APIError, createAuthMiddleware, sessionMiddleware } from "better-auth/api"

import { hook } from "@beep/better-auth/Hooks"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { PluginPermissions } from "@inventory/access-contract/People/values/PluginPermissions.value"
import { permissionsFitBase, teamActionAllowed } from "@inventory/access-domain/People/PluginPermission.rules"
import { Role } from "@inventory/kernel/Role"

const beyondBase = APIError.from("BAD_REQUEST", {
  code: "DEFINED_ROLE_BEYOND_BASE",
  message: "A defined role can only keep permissions its base role already has."
})

const teamRefused = APIError.from("FORBIDDEN", {
  code: "DEFINED_ROLE_TEAM",
  message: "That defined role does not include this team change."
})

const CreateRoleBody = S.Struct({
  role: S.String,
  permission: S.Record(S.String, S.Array(S.String)),
  additionalFields: S.Struct({
    base: Role
  })
}).pipe(withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) })))

const asPermissions = (value: unknown): O.Option<PluginPermissions> => {
  const record = S.decodeUnknownOption(S.Record(S.String, S.Array(S.String)))(value)
  if (O.isNone(record)) return O.none()
  const read = (key: string): ReadonlyArray<string> => A.flatten(O.toArray(R.get(record.value, key)))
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
  readonly definedRole?: string | null
}

interface RoleRow {
  readonly permission: unknown
}

interface AuthSession {
  readonly user: { readonly id: string }
  readonly session: { readonly activeOrganizationId?: string | null }
}

interface TeamChangeContext {
  readonly body: unknown
  readonly context: {
    readonly session?: AuthSession | null
    readonly adapter: {
      findOne: <A>(query: {
        readonly model: string
        readonly where: ReadonlyArray<{ readonly field: string; readonly value: string }>
      }) => Promise<A | null>
    }
  }
}

type TeamAction = "create" | "update" | "delete"

const teamActionOf = (path: string): TeamAction => {
  if (Str.endsWith("create-team")(path)) return "create"
  if (Str.endsWith("update-team")(path)) return "update"
  return "delete"
}

const OrganizationBody = S.Struct({ organizationId: S.String }).pipe(
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

interface TeamScope {
  readonly organizationId: string
  readonly userId: string
}

/** The organization named in the request body, or else the session's active one. */
const organizationIdOf = (body: unknown, active: string | null | undefined): O.Option<string> =>
  OrganizationBody.decodeUnknownOption(body).pipe(
    O.map((decoded) => decoded.organizationId),
    O.orElse(() => O.fromNullishOr(active))
  )

const scopeOf = (ctx: TeamChangeContext): O.Option<TeamScope> =>
  O.all({
    userId: O.fromNullishOr(ctx.context.session?.user.id),
    organizationId: organizationIdOf(ctx.body, ctx.context.session?.session.activeOrganizationId)
  })

const definedRoleName = (member: MemberRow | null): O.Option<string> =>
  O.fromNullishOr(member?.definedRole).pipe(O.filter(Str.isNonEmpty))

const permissionsOfStored = (permission: unknown): O.Option<PluginPermissions> =>
  O.flatMap(UnknownValue.FromJson.decodeUnknownOption(permission), asPermissions)

const findMember = (ctx: TeamChangeContext, scope: TeamScope) =>
  Effect.tryPromise({
    try: () =>
      ctx.context.adapter.findOne<MemberRow>({
        model: "member",
        where: [
          { field: "userId", value: scope.userId },
          { field: "organizationId", value: scope.organizationId }
        ]
      }),
    catch: () => teamRefused
  })

const findDefinedRole = (ctx: TeamChangeContext, organizationId: string, role: string) =>
  Effect.tryPromise({
    try: () =>
      ctx.context.adapter.findOne<RoleRow>({
        model: "organizationRole",
        where: [
          { field: "organizationId", value: organizationId },
          { field: "role", value: role }
        ]
      }),
    catch: () => teamRefused
  })

const allowsTeamChange = (role: Role, permission: unknown, action: TeamAction): boolean => {
  const permissions = permissionsOfStored(permission)
  if (O.isNone(permissions)) return false
  return teamActionAllowed({ role, defined: permissions, action })
}

const guardTeamChange = Effect.fnUntraced(function* (ctx: TeamChangeContext, path: string) {
  const scope = scopeOf(ctx)
  if (O.isNone(scope)) return
  const member = yield* findMember(ctx, scope.value)
  const definedRole = definedRoleName(member)
  if (O.isNone(definedRole)) return
  const role = Role.decodeUnknownOption(member?.role)
  if (O.isNone(role)) return yield* Effect.fail(teamRefused)
  const stored = yield* findDefinedRole(ctx, scope.value.organizationId, definedRole.value)
  if (!allowsTeamChange(role.value, stored?.permission, teamActionOf(path))) {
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
      middleware: createAuthMiddleware({ use: [sessionMiddleware] }, (ctx) => hook(guardTeamChange(ctx, path)))
    }))
  ]
} satisfies BetterAuthPlugin
