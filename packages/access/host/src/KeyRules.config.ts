/**
 * The rules around Better Auth's API key routes. An organization key stores the ceiling its admin picked, viewer or
 * editor. A personal key stores its member's own role, never a higher one, and names that member. An admin may
 * revoke a personal key; another member may not.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type { GenericEndpointContext } from "@better-auth/core"
import type { BetterAuthPlugin } from "better-auth"
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api"

import { HookRefused, hook } from "@beep/better-auth/Hooks"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { Role, hasRole } from "@inventory/kernel/Role"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { organizationKeyConfigId, personalKeyConfigId } from "./OrganizationKeys.config.ts"

const pickCeiling = "Pick viewer or editor for this key."
const notAMember = "You are not a member of this organization."
const aboveRole = "A personal key cannot exceed your role."
const signInFirst = "Sign in to create a key."
const keyTable = "apikey"

/** The ceiling an admin may store on an organization key. Writes for an editor key wait. */
const OrganizationCeiling = LiteralKit(["viewer", "editor"])

const refused = (message: string) => HookRefused.make({ message })

const record = (value: unknown): O.Option<Record<string, unknown>> => (P.isRecord(value) ? O.some(value) : O.none())

const text = (row: Record<string, unknown>, key: string): O.Option<string> => {
  const value = row[key]
  return typeof value === "string" && value.length > 0 ? O.some(value) : O.none()
}

const bodyOf = (value: unknown): O.Option<Record<string, unknown>> => record(value)

const roleOf = (row: unknown): O.Option<Role> =>
  O.flatMap(record(row), (fields) => O.flatMap(text(fields, "role"), S.decodeUnknownOption(Role)))

const membership = (ctx: GenericEndpointContext, userId: string, organizationId: string) =>
  Effect.tryPromise({
    try: () =>
      ctx.context.adapter.findOne<unknown>({
        model: "member",
        where: [
          { field: "userId", value: userId },
          { field: "organizationId", value: organizationId }
        ]
      }),
    catch: () => refused(notAMember)
  })

const withMetadata = (body: Record<string, unknown>, metadata: Record<string, string>) => ({
  context: { body: { ...body, metadata } }
})

const guardOrganization = (body: Record<string, unknown>) => {
  const ceiling = O.flatMap(
    O.flatMap(record(body["metadata"]), (row) => text(row, "ceiling")),
    (value) => S.decodeUnknownOption(OrganizationCeiling)(value)
  )
  if (O.isNone(ceiling)) return Effect.fail(refused(pickCeiling))
  return Effect.succeed(withMetadata(body, { ceiling: ceiling.value }))
}

const aboveMember = (asked: string, role: Role): boolean =>
  O.match(S.decodeUnknownOption(Role)(asked), {
    onNone: () => true,
    onSome: (ceiling) => !hasRole(role, ceiling)
  })

const guardPersonal = Effect.fnUntraced(function* (
  ctx: GenericEndpointContext,
  body: Record<string, unknown>
): Effect.fn.Return<{ readonly context: { readonly body: Record<string, unknown> } }, HookRefused> {
  const session = yield* Effect.tryPromise({
    try: () => getSessionFromCtx(ctx),
    catch: () => refused(signInFirst)
  })
  const signedIn = O.fromNullishOr(session)
  if (O.isNone(signedIn)) return yield* Effect.fail(refused(signInFirst))
  const organizationId = text(body, "organizationId")
  if (O.isNone(organizationId)) return yield* Effect.fail(refused(notAMember))
  const member = yield* membership(ctx, signedIn.value.user.id, organizationId.value)
  const role = roleOf(member)
  if (O.isNone(role)) return yield* Effect.fail(refused(notAMember))
  const asked = O.flatMap(record(body["metadata"]), (row) => text(row, "ceiling"))
  if (O.isSome(asked) && aboveMember(asked.value, role.value)) return yield* Effect.fail(refused(aboveRole))
  const actorName = typeof signedIn.value.user.name === "string" ? signedIn.value.user.name : ""
  return withMetadata(body, {
    ceiling: role.value,
    organizationId: organizationId.value,
    actorName
  })
})

const guardCreate = Effect.fnUntraced(function* (
  ctx: GenericEndpointContext
): Effect.fn.Return<{ readonly context: { readonly body: Record<string, unknown> } } | undefined, HookRefused> {
  const body = bodyOf(ctx.body)
  if (O.isNone(body)) return
  const configId = text(body.value, "configId")
  if (O.isNone(configId)) return
  if (configId.value === organizationKeyConfigId) return yield* guardOrganization(body.value)
  if (configId.value === personalKeyConfigId) return yield* guardPersonal(ctx, body.value)
  return
})

interface StoredKey {
  readonly id: string
  readonly referenceId: string
  readonly configId: string
  readonly metadata: unknown
}

const organizationOfKey = (metadata: unknown): O.Option<string> => {
  const row =
    typeof metadata === "string"
      ? O.flatMap(S.decodeUnknownOption(S.fromJsonString(S.Record(S.String, S.Unknown)))(metadata), record)
      : record(metadata)
  return O.flatMap(row, (fields) => text(fields, "organizationId"))
}

const findKey = (ctx: GenericEndpointContext, id: string) =>
  Effect.tryPromise({
    try: () =>
      ctx.context.adapter.findOne<StoredKey>({
        model: keyTable,
        where: [{ field: "id", value: id }]
      }),
    catch: () => refused("That key could not be read.")
  })

const removeKey = (ctx: GenericEndpointContext, id: string) =>
  Effect.tryPromise({
    try: () =>
      ctx.context.adapter.delete({
        model: keyTable,
        where: [{ field: "id", value: id }]
      }),
    catch: () => refused("That key could not be revoked.")
  })

const adminRevoke = Effect.fnUntraced(function* (
  ctx: GenericEndpointContext
): Effect.fn.Return<{ readonly success: true } | undefined, HookRefused> {
  const body = bodyOf(ctx.body)
  if (O.isNone(body)) return
  const configId = text(body.value, "configId")
  const keyId = text(body.value, "keyId")
  if (O.isNone(configId) || O.isNone(keyId) || configId.value !== personalKeyConfigId) return
  const session = O.fromNullishOr(
    yield* Effect.tryPromise({ try: () => getSessionFromCtx(ctx), catch: () => refused(signInFirst) })
  )
  if (O.isNone(session)) return
  const key = O.fromNullishOr(yield* findKey(ctx, keyId.value))
  if (O.isNone(key) || key.value.referenceId === session.value.user.id) return
  if (key.value.configId !== personalKeyConfigId) return
  const organizationId = organizationOfKey(key.value.metadata)
  if (O.isNone(organizationId)) return
  const member = yield* membership(ctx, session.value.user.id, organizationId.value)
  const role = roleOf(member)
  if (O.isNone(role) || role.value !== "admin") return
  yield* removeKey(ctx, keyId.value)
  return { success: true }
})

const keyRules: BetterAuthPlugin = {
  id: "organization-key-rules",
  hooks: {
    before: [
      {
        matcher: (context: { readonly path?: string }) => context.path === "/api-key/create",
        handler: createAuthMiddleware((ctx) => hook(guardCreate(ctx)))
      },
      {
        matcher: (context: { readonly path?: string }) => context.path === "/api-key/delete",
        handler: createAuthMiddleware((ctx) => hook(adminRevoke(ctx)))
      }
    ]
  }
}

/**
 * The ceiling and revocation rules, on both stores.
 *
 * @category constants
 */
export const keyRuleDeclaration: AuthPluginDeclaration = {
  id: "organization-key-rules",
  stores: PluginStores.Enum.Both,
  plugins: [keyRules],
  disabledPaths: []
}
