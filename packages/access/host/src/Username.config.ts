/**
 * Claim a sign-in username for the authenticated account while keeping its attribution name fixed.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { BetterAuthPlugin, DBAdapter } from "better-auth"
import { APIError, createAuthEndpoint, createAuthMiddleware, sessionMiddleware } from "better-auth/api"
import { username } from "better-auth/plugins/username"

import { hook } from "@beep/better-auth/Hooks"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"

const Claim = S.Struct({ username: S.String.check(S.isPattern(/^[A-Za-z0-9_.]{3,30}$/)) })
const unavailable = () =>
  APIError.from("CONFLICT", { code: "USERNAME_UNAVAILABLE", message: "That username is unavailable." })
const failed = () =>
  APIError.from("INTERNAL_SERVER_ERROR", { code: "USERNAME_CLAIM_FAILED", message: "Could not save the username." })

const claim = Effect.fn("Username.claim")(function* ({
  adapter,
  id,
  typed
}: {
  readonly adapter: DBAdapter
  readonly id: string
  readonly typed: string
}): Effect.fn.Return<void, APIError> {
  const normalized = Str.toLowerCase(typed)
  const now = DateTime.toDateUtc(yield* DateTime.now)
  const update = Effect.tryPromise({
    try: () =>
      adapter.updateMany({
        model: "user",
        where: [
          { field: "id", value: id },
          { field: "username", value: null }
        ],
        update: { username: normalized, updatedAt: now }
      }),
    catch: failed
  })
  const written = yield* Effect.result(update)
  if (Result.isSuccess(written) && written.success === 1) return
  // A concurrent writer may have won the unique index, or this account may be retrying its own successful claim.
  const owner = yield* Effect.tryPromise({
    try: () =>
      adapter.findOne<{ id: string }>({
        model: "user",
        where: [{ field: "username", value: normalized }],
        select: ["id"]
      }),
    catch: failed
  })
  if (owner?.id === id) return
  if (P.isNotNullish(owner) || Result.isSuccess(written)) return yield* Effect.fail(unavailable())
  return yield* Effect.fail(written.failure)
})

const memberClaim = {
  id: "member-username",
  endpoints: {
    claimUsername: createAuthEndpoint(
      "/username/claim",
      {
        method: "POST",
        body: S.toStandardSchemaV1(Claim),
        use: [sessionMiddleware]
      },
      (ctx) =>
        hook(
          claim({
            adapter: ctx.context.adapter,
            id: ctx.context.session.user.id,
            typed: ctx.body.username
          }).pipe(Effect.as({ status: true }))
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
      }
    ]
  }
} satisfies BetterAuthPlugin

/**
 * Password sign-in by a member's optional username on both authentication stores.
 *
 * @category constants
 */
export const memberUsernames: AuthPluginDeclaration = {
  id: "username",
  stores: PluginStores.Enum.Both,
  plugins: [username({ displayUsername: false, immutableUsername: true }), memberClaim],
  disabledPaths: ["/is-username-available"]
}
