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
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { BetterAuthPlugin } from "better-auth"
import { APIError, createAuthMiddleware, sessionMiddleware } from "better-auth/api"

import { hook } from "@beep/better-auth/Hooks"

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
})

const asPermissions = (value: unknown): O.Option<PluginPermissions> => {
  const record = S.decodeUnknownOption(S.Record(S.String, S.Array(S.String)))(value)
  if (O.isNone(record)) return O.none()
  const read = (key: string): ReadonlyArray<string> => record.value[key] ?? []
  return S.decodeUnknownOption(PluginPermissions)({
    organization: read("organization"),
    member: read("member"),
    invitation: read("invitation"),
    team: read("team"),
    ac: read("ac")
  })
}

const reserved = (name: string): boolean =>
  A.contains(["admin", "editor", "viewer", "owner", "member"], Str.toLowerCase(Str.trim(name)))

/** Refuses a defined role that would grant more than its base. */
const guardCreateRole = (body: unknown): Effect.Effect<void, APIError> => {
  const decoded = S.decodeUnknownOption(CreateRoleBody)(body)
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

const bodyOrganizationId = (body: unknown): string | undefined => {
  if (typeof body !== "object" || body === null) return undefined
  if (!("organizationId" in body) || typeof body.organizationId !== "string") return undefined
  return body.organizationId
}

const organizationIdOf = (body: unknown, active: string | null | undefined): string | undefined => {
  const fromBody = bodyOrganizationId(body)
  if (fromBody !== undefined) return fromBody
  return typeof active === "string" ? active : undefined
}

const scopeOf = (ctx: TeamChangeContext): { readonly organizationId: string; readonly userId: string } | undefined => {
  const userId = ctx.context.session?.user.id
  if (userId === undefined) return undefined
  const organizationId = organizationIdOf(ctx.body, ctx.context.session?.session.activeOrganizationId)
  if (organizationId === undefined) return undefined
  return { organizationId, userId }
}

const definedRoleName = (member: MemberRow | null): string | undefined => {
  const name = member?.definedRole
  if (name == null || name === "") return undefined
  return name
}

const permissionsOfStored = (permission: unknown): O.Option<PluginPermissions> => {
  if (typeof permission !== "string") return O.none()
  return O.flatMap(S.decodeOption(S.fromJsonString(S.Unknown))(permission), asPermissions)
}

const findMember = (ctx: TeamChangeContext, scope: { readonly organizationId: string; readonly userId: string }) =>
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

const guardTeamChange = (ctx: TeamChangeContext, path: string) =>
  Effect.gen(function guardTeamSteps() {
    const scope = scopeOf(ctx)
    if (scope === undefined) return
    const member = yield * findMember(ctx, scope)
    const definedRole = definedRoleName(member)
    if (definedRole === undefined) return
    const role = S.decodeUnknownOption(Role)(member?.role)
    if (O.isNone(role)) return yield * Effect.fail(teamRefused)
    const stored = yield * findDefinedRole(ctx, scope.organizationId, definedRole)
    if (!allowsTeamChange(role.value, stored?.permission, teamActionOf(path))) {
      return yield * Effect.fail(teamRefused)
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
