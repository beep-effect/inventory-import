/**
 * Account settings and password sign-in over the private username model. Better Auth verifies the existing credential
 * and creates the session for the stable account returned by the registry.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import type { BetterAuthPlugin, DBAdapter } from "better-auth"
import { APIError, createAuthEndpoint, createAuthMiddleware, sessionMiddleware } from "better-auth/api"
import { username } from "better-auth/plugins/username"

import { hook } from "@beep/better-auth/Hooks"

import { TypedUsername } from "@inventory/access-contract/Session/values/Username.value"
import type { UsernameClient } from "@inventory/access-domain/Username/UsernameDirectory.port"
import { UserId } from "@inventory/kernel/Ids"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"

const save = S.Struct({ username: TypedUsername, previous: S.NullOr(TypedUsername) })
const owned = S.Struct({ userId: UserId })
const failed = () =>
  APIError.from("SERVICE_UNAVAILABLE", {
    code: "USERNAME_SERVICE_UNAVAILABLE",
    message: "Could not reach the username service."
  })
const refused = (error: unknown) => {
  if (P.isTagged(error, "UsernameTaken"))
    return APIError.from("CONFLICT", { code: "USERNAME_UNAVAILABLE", message: "That username is unavailable." })
  if (P.isTagged(error, "UsernameChanged"))
    return APIError.from("PRECONDITION_FAILED", {
      code: "USERNAME_CHANGED",
      message: "Your username has changed. Open the setting again."
    })
  return failed()
}

const usernameLookup =
  ({ adapter, client }: { readonly adapter: DBAdapter; readonly client: UsernameClient }): DBAdapter["findOne"] =>
  <T>(query: Parameters<DBAdapter["findOne"]>[0]) =>
    hook(
      Effect.scoped(
        Effect.gen(function* () {
          const [condition] = query.where
          if (query.model !== "user" || query.where.length !== 1 || condition?.field !== "username")
            return yield* Effect.fail(failed())
          const canonical = yield* S.decodeUnknownEffect(TypedUsername)(condition.value).pipe(Effect.mapError(failed))
          const registry = yield* client
          const id = yield* registry.UsernameOwner({ username: canonical }).pipe(Effect.mapError(failed))
          if (id === null) return null
          return yield* Effect.tryPromise({
            try: () => adapter.findOne<T>({ ...query, where: [{ field: "id", value: id }] }),
            catch: failed
          })
        })
      )
    )

/** Compose Better Auth's password endpoint with private, session-authorized account settings. */
export const memberUsernames = (client: UsernameClient): AuthPluginDeclaration => {
  const native = username({ displayUsername: false })
  const plugin = {
    id: "member-username",
    endpoints: {
      signInUsername: native.endpoints.signInUsername,
      currentUsername: createAuthEndpoint("/username/current", { method: "GET", use: [sessionMiddleware] }, (ctx) =>
        hook(
          Effect.scoped(
            Effect.gen(function* () {
              const input = yield* S.decodeUnknownEffect(owned)({ userId: ctx.context.session.user.id })
              const registry = yield* client
              const current = yield* registry.CurrentUsername(input)
              ctx.setHeader("Cache-Control", "private, no-store")
              return { username: current }
            }).pipe(Effect.mapError(failed))
          )
        )
      ),
      saveUsername: createAuthEndpoint(
        "/username/claim",
        {
          method: "POST",
          body: S.toStandardSchemaV1(save),
          use: [sessionMiddleware]
        },
        (ctx) =>
          hook(
            Effect.scoped(
              Effect.gen(function* () {
                const { userId } = yield* S.decodeUnknownEffect(owned)({ userId: ctx.context.session.user.id })
                const registry = yield* client
                const { previous, username: replacement } = ctx.body
                if (previous === null) yield* registry.ClaimUsername({ userId, username: replacement })
                else yield* registry.ReplaceUsername({ userId, previous, replacement })
                return { status: true }
              }).pipe(Effect.mapError(refused))
            )
          )
      )
    },
    hooks: {
      before: [
        {
          matcher: (ctx) => ctx.path === "/sign-up/email" && P.hasProperty(ctx.body, "username"),
          handler: createAuthMiddleware(() =>
            hook(
              Effect.fail(
                APIError.from("BAD_REQUEST", {
                  code: "USERNAME_REQUIRES_SESSION",
                  message: "Sign in to claim a username."
                })
              )
            )
          )
        },
        {
          matcher: (ctx) => ctx.path === "/sign-in/username",
          handler: createAuthMiddleware((ctx) => {
            const adapter = ctx.context.adapter
            return { context: { context: { adapter: { ...adapter, findOne: usernameLookup({ adapter, client }) } } } }
          })
        }
      ]
    }
  } satisfies BetterAuthPlugin
  return {
    id: "username",
    stores: PluginStores.Enum.Both,
    plugins: [plugin],
    disabledPaths: ["/is-username-available"]
  }
}
