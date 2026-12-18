/**
 * A member can carry a short-lived sign-in code to another browser at the issuing origin. Both stores listed by
 * {@link PluginStores} consume Better Auth's verification row before the receiving browser gets a cookie.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Base64Url from "effect/encoding/Base64Url"

import { APIError, createAuthEndpoint, isAPIError } from "better-auth/api"
import { setSessionCookie } from "better-auth/cookies"
import { oneTimeToken } from "better-auth/plugins/one-time-token"

import { hook } from "@beep/better-auth/Hooks"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { PluginStores } from "./AuthComposition.config.ts"
import { newHandoffToken, withHandoffExpiry } from "./internal/handoffSession.ts"
import { $I } from "./internal/identity.ts"

/** Bind both {@link browserHandoff} actions to the public origin Better Auth resolved for the request. */
const issuingRequest = ({
  request,
  publicUrl
}: {
  readonly request: Request | undefined
  readonly publicUrl: string
}) =>
  O.fromUndefinedOr(request).pipe(
    O.filter((source) => source.headers.get("origin") === new URL(publicUrl).origin),
    Effect.fromOption,
    Effect.mapError(() =>
      APIError.from("FORBIDDEN", { code: "HANDOFF_ORIGIN", message: "Open Inventory on the issuing site." })
    )
  )

/** The new session keeps the source's organization; the stored row says none as NULL. */
const StoredOrganization = S.OptionFromNullOr(S.String).pipe(
  $I.annotate("StoredOrganization", { description: "The handed-off session's organization as its stored row says it" }),
  withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
)

/** Include the issuing origin in the lookup even when two hostnames reach the same database. */
const tokensAt = (origin: string) =>
  oneTimeToken({
    disableClientRequest: true,
    disableSetSessionCookie: true,
    storeToken: {
      type: "custom-hasher",
      hash: (token) =>
        Effect.promise(() => crypto.subtle.digest("SHA-256", new TextEncoder().encode(origin + "\n" + token))).pipe(
          Effect.map((digest) => Base64Url.encode(new Uint8Array(digest))),
          hook
        )
    }
  }).endpoints

class HandoffOrganization extends S.Opaque<HandoffOrganization, { readonly brand: unique symbol }>()(
  S.Struct({ activeOrganizationId: S.String }).pipe(
    $I.annotate("HandoffOrganization", { description: "The active organization read from the handing-off session" })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}

const handoffRefused = (error: unknown) =>
  isAPIError(error) && error.statusCode === 400
    ? APIError.from("BAD_REQUEST", {
        code: "HANDOFF_REFUSED",
        message: "That handoff code cannot be used. Start a new handoff from the signed-in browser."
      })
    : APIError.from("SERVICE_UNAVAILABLE", {
        code: "HANDOFF_UNAVAILABLE",
        message: "Inventory could not check the handoff code."
      })

/**
 * Two deliberate browser actions using Better Auth's one-time token. The native verifier returns the session to
 * this handler so only a successful redemption can issue the receiving browser's session cookie.
 *
 * @category constants
 */
export const browserHandoff: AuthPluginDeclaration = {
  id: "one-time-token",
  stores: PluginStores.Enum.Both,
  disabledPaths: [],
  plugins: [
    {
      id: "one-time-token",
      init: (ctx) => ({ context: { adapter: withHandoffExpiry(ctx.adapter) } }),
      endpoints: {
        startBrowserHandoff: createAuthEndpoint(
          "/browser-handoff/start",
          { method: "POST", metadata: { noStore: true } },
          (ctx) =>
            issuingRequest({ request: ctx.request, publicUrl: ctx.context.baseURL }).pipe(
              Effect.flatMap((request) =>
                Effect.tryPromise({
                  try: () =>
                    tokensAt(new URL(ctx.context.baseURL).origin).generateOneTimeToken({
                      context: ctx.context,
                      headers: request.headers
                    }),
                  catch: (error) => (isAPIError(error) ? error : handoffRefused(error))
                })
              ),
              hook
            )
        ),
        redeemBrowserHandoff: createAuthEndpoint(
          "/browser-handoff/redeem",
          {
            method: "POST",
            metadata: { noStore: true },
            body: oneTimeToken().endpoints.verifyOneTimeToken.options.body
          },
          (ctx) => {
            const redemption = Effect.gen(function* () {
              yield* issuingRequest({ request: ctx.request, publicUrl: ctx.context.baseURL })
              const native = tokensAt(new URL(ctx.context.baseURL).origin)
              const session = yield* Effect.tryPromise({
                try: () => native.verifyOneTimeToken({ context: ctx.context, body: ctx.body }),
                catch: handoffRefused
              })
              const source = session.session
              const scope = HandoffOrganization.decodeUnknownOption(source)
              const organization = scope.pipe(O.map((value) => value.activeOrganizationId))
              const activeOrganizationId = yield* StoredOrganization.encodeEffect(organization).pipe(
                Effect.mapError(handoffRefused)
              )
              const independent = yield* Effect.tryPromise({
                try: () =>
                  ctx.context.internalAdapter.createSession(
                    source.userId,
                    true,
                    {
                      token: newHandoffToken(source.expiresAt),
                      expiresAt: source.expiresAt,
                      createdAt: source.createdAt,
                      activeOrganizationId
                    },
                    true
                  ),
                catch: handoffRefused
              })
              yield* Effect.promise(() => setSessionCookie(ctx, { session: independent, user: session.user }, true))
              return { status: true }
            })
            return redemption.pipe(hook)
          }
        )
      }
    }
  ]
}
