/**
 * Better Auth routes distinguish organization keys ({@link organizationKeyConfigId}) from personal keys
 * ({@link personalKeyConfigId}). An organization key stores the viewer or editor ceiling its admin picked.
 * A personal key names its member and stores that member's own {@link Role}, never a higher one.
 * Only an admin may revoke another member's personal key.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import type { GenericEndpointContext } from "@better-auth/core"
import type { BetterAuthPlugin } from "better-auth"
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api"

import { HookRefused, hook } from "@beep/better-auth/Hooks"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { Role, hasRole } from "@inventory/kernel/Role"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { organizationKeyConfigId, personalKeyConfigId } from "./OrganizationKeys.config.ts"

const pickCeiling = "Pick viewer or editor for this key."
const notAMember = "You are not a member of this organization."
const aboveRole = "A personal key cannot exceed your role."
const signInFirst = "Sign in to create a key."
const keyTable = "apikey"

/**
 * The ceiling an admin may store on an organization key: any {@link Role} but an admin's. Writes for an editor key
 * wait.
 */
const OrganizationCeiling = Role.omit([Role.Enum.admin]).pipe(
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/** A request body or a stored row as Better Auth hands it to a hook: named fields of any value. */
const Fields = S.Record(S.String, S.Unknown).pipe(
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/** A key's metadata as the adapter may hand it back: JSON text encoding its {@link Fields}. */
const StoredFields = S.fromJsonString(Fields).pipe(withStatics((schema) => ({ decodeOption: S.decodeOption(schema) })))

/** A field that holds text, at least one character of it. */
const Text = S.NonEmptyString.pipe(withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) })))

/** The changed body a `before` hook hands back to Better Auth. */
interface ChangedBody {
  readonly context: { readonly body: R.ReadonlyRecord<string, unknown> }
}

const refused = (message: string) => HookRefused.make({ message })

const roleOf = (row: unknown): O.Option<Role> =>
  Fields.decodeUnknownOption(row).pipe(
    O.flatMap((fields) => Text.decodeUnknownOption(fields["role"])),
    O.flatMap(Role.decodeUnknownOption)
  )

/** The ceiling asked for in a create body's metadata, as text. */
const askedCeiling = (body: R.ReadonlyRecord<string, unknown>): O.Option<string> =>
  Fields.decodeUnknownOption(body["metadata"]).pipe(
    O.flatMap((metadata) => Text.decodeUnknownOption(metadata["ceiling"]))
  )

const membership = (input: {
  readonly ctx: GenericEndpointContext
  readonly userId: string
  readonly organizationId: string
}) =>
  Effect.tryPromise({
    try: () =>
      input.ctx.context.adapter.findOne<unknown>({
        model: "member",
        where: [
          { field: "userId", value: input.userId },
          { field: "organizationId", value: input.organizationId }
        ]
      }),
    catch: () => refused(notAMember)
  })

/** The create body with its metadata replaced by what the rules decided. */
const withMetadata = (input: {
  readonly body: R.ReadonlyRecord<string, unknown>
  readonly metadata: R.ReadonlyRecord<string, string>
}): ChangedBody => ({
  context: { body: { ...input.body, metadata: input.metadata } }
})

const guardOrganization = (body: R.ReadonlyRecord<string, unknown>): Effect.Effect<ChangedBody, HookRefused> =>
  askedCeiling(body).pipe(
    O.flatMap(OrganizationCeiling.decodeUnknownOption),
    O.match({
      onNone: () => Effect.fail(refused(pickCeiling)),
      onSome: (ceiling) => Effect.succeed(withMetadata({ body, metadata: { ceiling } }))
    })
  )

/** True when `asked` is not a valid {@link Role} or exceeds `role` according to {@link hasRole}. */
const aboveMember = (input: { readonly asked: string; readonly role: Role }): boolean =>
  O.match(Role.decodeUnknownOption(input.asked), {
    onNone: () => true,
    onSome: (ceiling) => !hasRole(input.role, ceiling)
  })

const signedInSession = (ctx: GenericEndpointContext) =>
  Effect.tryPromise({ try: () => getSessionFromCtx(ctx), catch: () => refused(signInFirst) }).pipe(
    Effect.map(O.fromNullishOr)
  )

const guardPersonal = Effect.fnUntraced(function* (input: {
  readonly ctx: GenericEndpointContext
  readonly body: R.ReadonlyRecord<string, unknown>
}): Effect.fn.Return<ChangedBody, HookRefused> {
  const signedIn = yield* signedInSession(input.ctx)
  if (O.isNone(signedIn)) return yield* refused(signInFirst)
  const organizationId = Text.decodeUnknownOption(input.body["organizationId"])
  if (O.isNone(organizationId)) return yield* refused(notAMember)
  const member = yield* membership({
    ctx: input.ctx,
    userId: signedIn.value.user.id,
    organizationId: organizationId.value
  })
  const role = roleOf(member)
  if (O.isNone(role)) return yield* refused(notAMember)
  const asked = askedCeiling(input.body)
  if (O.isSome(asked) && aboveMember({ asked: asked.value, role: role.value })) return yield* refused(aboveRole)
  const actorName = P.isString(signedIn.value.user.name) ? signedIn.value.user.name : ""
  return withMetadata({
    body: input.body,
    metadata: { ceiling: role.value, organizationId: organizationId.value, actorName }
  })
})

const guardCreate = Effect.fnUntraced(function* (
  ctx: GenericEndpointContext
): Effect.fn.Return<ChangedBody | undefined, HookRefused> {
  const body = Fields.decodeUnknownOption(ctx.body)
  if (O.isNone(body)) return
  const configId = Text.decodeUnknownOption(body.value["configId"])
  if (O.isNone(configId)) return
  if (configId.value === organizationKeyConfigId) return yield* guardOrganization(body.value)
  if (configId.value === personalKeyConfigId) return yield* guardPersonal({ ctx, body: body.value })
  return
})

interface StoredKey {
  readonly id: string
  readonly referenceId: string
  readonly configId: string
  readonly metadata: unknown
}

const organizationOfKey = (metadata: unknown): O.Option<string> => {
  const fields = P.isString(metadata) ? StoredFields.decodeOption(metadata) : Fields.decodeUnknownOption(metadata)
  return fields.pipe(O.flatMap((row) => Text.decodeUnknownOption(row["organizationId"])))
}

const findKey = (input: { readonly ctx: GenericEndpointContext; readonly id: string }) =>
  Effect.tryPromise({
    try: () =>
      input.ctx.context.adapter.findOne<StoredKey>({
        model: keyTable,
        where: [{ field: "id", value: input.id }]
      }),
    catch: () => refused("That key could not be read.")
  }).pipe(Effect.map(O.fromNullishOr))

const removeKey = (input: { readonly ctx: GenericEndpointContext; readonly id: string }) =>
  Effect.tryPromise({
    try: () =>
      input.ctx.context.adapter.delete({
        model: keyTable,
        where: [{ field: "id", value: input.id }]
      }),
    catch: () => refused("That key could not be revoked.")
  })

/** The key ID from a revocation request that names the personal key configuration {@link personalKeyConfigId}. */
const personalKeyNamed = (body: unknown): O.Option<string> =>
  O.flatMap(Fields.decodeUnknownOption(body), (fields) =>
    O.contains(Text.decodeUnknownOption(fields["configId"]), personalKeyConfigId)
      ? Text.decodeUnknownOption(fields["keyId"])
      : O.none()
  )

/** The organization of a colleague's personal key: none for the person's own key, another kind, or no organization. */
const colleagueKeyOrganization = ({ key, userId }: { readonly key: StoredKey; readonly userId: string }) =>
  key.referenceId === userId || key.configId !== personalKeyConfigId
    ? O.none<string>()
    : organizationOfKey(key.metadata)

const adminRevoke = Effect.fnUntraced(function* (
  ctx: GenericEndpointContext
): Effect.fn.Return<{ readonly success: true } | undefined, HookRefused> {
  const keyId = personalKeyNamed(ctx.body)
  if (O.isNone(keyId)) return
  const session = yield* signedInSession(ctx)
  if (O.isNone(session)) return
  const userId = session.value.user.id
  const key = yield* findKey({ ctx, id: keyId.value })
  const organizationId = O.flatMap(key, (stored) => colleagueKeyOrganization({ key: stored, userId }))
  if (O.isNone(organizationId)) return
  const member = yield* membership({ ctx, userId, organizationId: organizationId.value })
  if (!O.contains(roleOf(member), Role.Enum.admin)) return
  yield* removeKey({ ctx, id: keyId.value })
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
 * The {@link AuthPluginDeclaration} enforcing ceiling and revocation rules on both stores in {@link PluginStores}.
 *
 * @category constants
 */
export const keyRuleDeclaration: AuthPluginDeclaration = {
  id: "organization-key-rules",
  stores: PluginStores.Enum.Both,
  plugins: [keyRules],
  disabledPaths: []
}
