/**
 * On the deployed integration stage, as far as it can be checked without a registered client's grant: the
 * JWT key set is published, the session token route is closed by the composition, and the MCP authorization server
 * describes its token endpoint on the stage's own origin.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import { $I } from "../../../../src/internal/identity.ts"
import { example } from "../../Door.data.ts"
import { decoded, failed, holds, reviewer, send, signIn, trialOrigin } from "./TrialSite.task.ts"

/** A JSON Web Key Set, as far as this check reads it. */
class KeySet extends S.Opaque<KeySet, { readonly brand: unique symbol }>()(
  S.Struct({
    keys: S.Array(S.Struct({ kid: S.String, kty: S.String })).pipe(
      S.annotateKey({ description: "The public keys tokens are verified with" })
    )
  }).pipe($I.annotate("KeySet", { description: "The stage's published JWT key set" }))
) {}

export declare namespace KeySet {
  /**
   * The key set as served.
   *
   * @category models
   */
  export interface Encoded {
    readonly keys: ReadonlyArray<{ readonly kid: string; readonly kty: string }>
  }
}

/** The authorization server's metadata, as far as this check reads it. */
class ServerMetadata extends S.Opaque<ServerMetadata, { readonly brand: unique symbol }>()(
  S.Struct({
    issuer: S.String.pipe(S.annotateKey({ description: "Who signs the tokens" })),
    token_endpoint: S.String.pipe(S.annotateKey({ description: "Where a client exchanges its grant" }))
  }).pipe($I.annotate("ServerMetadata", { description: "The stage's MCP authorization server metadata" }))
) {}

export declare namespace ServerMetadata {
  /**
   * The metadata as served.
   *
   * @category models
   */
  export interface Encoded {
    readonly issuer: string
    readonly token_endpoint: string
  }
}

const verify = Effect.gen(function* () {
  const origin = yield* trialOrigin
  const password = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const keys = yield* send({
    origin,
    method: "GET",
    path: "/api/auth/jwks",
    status: 200,
    what: "The JWT key set"
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: KeySet, what: "The JWT key set" })))
  yield* holds({ ok: A.isReadonlyArrayNonEmpty(keys.keys), message: "The JWT key set holds no key." })
  yield* Console.log(`Published ${keys.keys.length} JWT key(s) at /api/auth/jwks (HTTP 200).`)
  const cookies = yield* signIn({ origin, email: reviewer, password, what: "The reviewer's sign-in" })
  yield* send({
    origin,
    method: "GET",
    path: "/api/auth/token",
    status: 404,
    cookies,
    what: "The session token route for a signed-in member"
  })
  yield* Console.log("The session token route answered 404 to a signed-in member: tokens go to OAuth and MCP only.")
  const metadata = yield* send({
    origin,
    method: "GET",
    path: "/api/auth/.well-known/oauth-authorization-server",
    status: 200,
    what: "The MCP authorization server's metadata"
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: ServerMetadata, what: "The server metadata" })))
  if (!URL.canParse(metadata.token_endpoint)) return yield* failed("The MCP token endpoint is not a URL.")
  yield* holds({
    ok: new URL(metadata.token_endpoint).origin === new URL(origin).origin,
    message: "The MCP token endpoint is not on the stage's own origin."
  })
  yield* Console.log(`The MCP authorization server names its token endpoint on ${origin}.`)
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Read the JWT key set, the closed session token route and the MCP server metadata on the deployed stage.
 *
 * @category commands
 */
export const authTrialTokensCommand = Command.make("trial-tokens", {}, () => verify).pipe(
  Command.provide(FetchHttpClient.layer),
  Command.withDescription("Check step 15's JWT and MCP rows that need no client grant on the integration stage"),
  example({ does: "Reads the key set, the closed token route and the MCP server metadata" })
)
