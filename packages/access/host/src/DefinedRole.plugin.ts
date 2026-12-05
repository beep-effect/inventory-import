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
          Effect.gen(function* () {
            const action = Str.endsWith("create-team")(path)
              ? "create"
              : Str.endsWith("update-team")(path)
                ? "update"
                : "delete"
            const organizationId =
              typeof ctx.body === "object" &&
              ctx.body !== null &&
              "organizationId" in ctx.body &&
              typeof ctx.body.organizationId === "string"
                ? ctx.body.organizationId
                : ctx.context.session?.session.activeOrganizationId
            if (typeof organizationId !== "string") return
            const member = yield* Effect.tryPromise({
              try: () =>
                ctx.context.adapter.findOne<MemberRow>({
                  model: "member",
                  where: [
                    { field: "userId", value: ctx.context.session.user.id },
                    { field: "organizationId", value: organizationId }
                  ]
                }),
              catch: () => teamRefused
            })
            const definedRole = member?.definedRole
            if (definedRole == null || definedRole === "") return
            const role = S.decodeUnknownOption(Role)(member?.role)
            if (O.isNone(role)) return yield* Effect.fail(teamRefused)
            const stored = yield* Effect.tryPromise({
              try: () =>
                ctx.context.adapter.findOne<RoleRow>({
                  model: "organizationRole",
                  where: [
                    { field: "organizationId", value: organizationId },
                    { field: "role", value: definedRole }
                  ]
                }),
              catch: () => teamRefused
            })
            const parsed =
              typeof stored?.permission === "string"
                ? S.decodeOption(S.fromJsonString(S.Unknown))(stored.permission)
                : O.none()
            const permissions = O.flatMap(parsed, asPermissions)
            if (O.isNone(permissions) || !teamActionAllowed({ role: role.value, defined: permissions, action })) {
              return yield* Effect.fail(teamRefused)
            }
          })
        )
      )
    }))
  ]
} satisfies BetterAuthPlugin
