/**
 * Account settings and password sign-in over the private username model through {@link UsernameClient}. Better Auth
 * verifies the existing credential and creates the session for the stable account returned by the registry.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as HttpClientError from "effect/http/HttpClientError"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import type { BetterAuthPlugin, DBAdapter } from "better-auth"
import { APIError, createAuthEndpoint, createAuthMiddleware, sessionMiddleware } from "better-auth/api"
import { username } from "better-auth/plugins/username"

import { hook } from "@beep/better-auth/Hooks"

import { TypedUsername } from "@inventory/access-contract/Session/values/Username.value"
import { UsernameChanged } from "@inventory/access-domain/Username/UsernameChanged.rejection"
import type { UsernameClient } from "@inventory/access-domain/Username/UsernameDirectory.port"
import { UsernameTaken } from "@inventory/access-domain/Username/UsernameTaken.rejection"
import { UserId } from "@inventory/kernel/Ids"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { freshAccount, freshAccountChanged } from "./internal/freshAccount.ts"

const failed = () =>
  APIError.from("SERVICE_UNAVAILABLE", {
    code: "USERNAME_SERVICE_UNAVAILABLE",
    message: "Could not reach the username service."
  })
const refused = (error: unknown) => {
  if (UsernameTaken.is(error))
    return APIError.from("CONFLICT", { code: "USERNAME_UNAVAILABLE", message: "That username is unavailable." })
  if (UsernameChanged.is(error))
    return APIError.from("PRECONDITION_FAILED", {
      code: "USERNAME_CHANGED",
      message: "Your username has changed. Open the setting again."
    })
  return failed()
}

const usernameLookup =
  ({
    adapter,
    client,
    expected
  }: {
    readonly adapter: DBAdapter
    readonly client: UsernameClient
    readonly expected: O.Option<string>
  }): DBAdapter["findOne"] =>
  <T>(query: Parameters<DBAdapter["findOne"]>[0]) => {
    const lookup = Effect.fnUntraced(function* (): Effect.fn.Return<T | null, APIError, Scope.Scope> {
      const [condition] = query.where
      if (query.model !== "user" || query.where.length !== 1 || condition?.field !== "username")
        return yield* Effect.fail(failed())
      const canonical = yield* TypedUsername.decodeUnknownEffect(condition.value).pipe(Effect.mapError(failed))
      const registry = yield* client
      const id = yield* registry
        .UsernameOwner({ username: canonical })
        .pipe(Effect.mapBoth({ onFailure: failed, onSuccess: O.fromNullOr }))
      if (O.exists(expected, (userId) => !O.contains(id, userId))) return yield* Effect.fail(freshAccountChanged())
      if (O.isNone(id)) return null
      return yield* Effect.tryPromise({
        try: () => adapter.findOne<T>({ ...query, where: [{ field: "id", value: id.value }] }),
        catch: failed
      })
    })
    return lookup().pipe(Effect.scoped, hook)
  }

/**
 * Compose Better Auth's password endpoint with private, session-authorized account settings. The resulting
 * {@link AuthPluginDeclaration} uses {@link UsernameClient} to resolve usernames.
 *
 * @category constructors
 */
export const memberUsernames = (client: UsernameClient): AuthPluginDeclaration => {
  const native = username({ displayUsername: false })
  const current = Effect.fn("Username.current")(function* (
    subject: string
  ): Effect.fn.Return<{ readonly username: TypedUsername | null }, S.SchemaError | RpcClientError.RpcClientError> {
    const userId = yield* UserId.decodeEffect(subject)
    // Concurrent first requests can lose the Worker binding transport. Reopen the scoped client
    // for this read only, keeping the authenticated subject fixed across attempts.
    const username = yield* client.pipe(
      Effect.flatMap((registry) => registry.CurrentUsername({ userId })),
      Effect.scoped,
      Effect.retry({
        schedule: Schedule.exponential("250 millis"),
        times: 2,
        while: ({ reason }) => S.is(HttpClientError.HttpClientErrorSchema)(reason) && reason.kind === "TransportError"
      })
    )
    return { username }
  }, Effect.mapError(failed))
  const save = Effect.fn("Username.save")(function* (input: {
    readonly subject: string
    readonly username: TypedUsername
    readonly previous: O.Option<TypedUsername>
  }): Effect.fn.Return<{ readonly status: true }, APIError, Scope.Scope> {
    const userId = yield* UserId.decodeEffect(input.subject).pipe(Effect.mapError(failed))
    const registry = yield* client
    const replacement = input.username
    yield* O.match(input.previous, {
      onNone: () => registry.ClaimUsername({ userId, username: replacement }),
      onSome: (previous) => registry.ReplaceUsername({ userId, previous, replacement })
    }).pipe(Effect.mapError(refused))
    return { status: true }
  })
  const plugin = {
    id: "member-username",
    endpoints: {
      signInUsername: native.endpoints.signInUsername,
      currentUsername: createAuthEndpoint("/username/current", { method: "GET", use: [sessionMiddleware] }, (ctx) => {
        ctx.setHeader("Cache-Control", "private, no-store")
        return current(ctx.context.session.user.id).pipe(hook)
      }),
      saveUsername: createAuthEndpoint(
        "/username/claim",
        {
          method: "POST",
          body: S.toStandardSchemaV1(
            S.Struct({ username: TypedUsername, previous: S.OptionFromNullOr(TypedUsername) })
          ),
          use: [sessionMiddleware]
        },
        (ctx) => save({ subject: ctx.context.session.user.id, ...ctx.body }).pipe(Effect.scoped, hook)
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
            const findOne = usernameLookup({ adapter, client, expected: freshAccount(ctx) })
            return Effect.succeed({
              context: { context: { adapter: { ...adapter, findOne } } }
            }).pipe(hook)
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
