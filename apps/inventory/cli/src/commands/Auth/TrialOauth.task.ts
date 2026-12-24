/**
 * Shared OAuth client registration, consent revocation and `/mcp` helpers for the hosted integration checks.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import type * as Cookies from "effect/http/Cookies"
import type * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { itemsReadScope } from "@inventory/access-host/McpIssuer"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { decoded, holds, send, signInReviewerPrairie } from "./TrialSite.task.ts"

/**
 * The loopback callback URI registered for the trial's public native OAuth clients.
 *
 * @category constants
 */
export const trialOauthRedirectUri = "http://127.0.0.1/callback"

/**
 * A token response from /api/auth/oauth2/token
 *
 * @see {@link IssuedToken.Encoded} for the `access_token` field
 * @category models
 */
export class IssuedToken extends S.Opaque<IssuedToken, { readonly brand: unique symbol }>()(
  S.Struct({
    access_token: S.String.pipe(S.annotateKey({ description: "The issued JWT access token" }))
  }).pipe($I.annotate("IssuedToken", { description: "A token response from /api/auth/oauth2/token" }))
) {}

export declare namespace IssuedToken {
  /**
   * The token response as served.
   *
   * @see {@link IssuedToken} for the schema that checks the `access_token` field
   * @category models
   */
  export interface Encoded {
    readonly access_token: string
  }
}

class RegisteredClient extends S.Opaque<RegisteredClient, { readonly brand: unique symbol }>()(
  S.Struct({ client_id: S.String }).pipe(
    $I.annotate("RegisteredClient", { description: "A registered OAuth client identifier" })
  )
) {}

class StoredConsent extends S.Opaque<StoredConsent, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String }).pipe(
    $I.annotate("StoredConsent", { description: "A stored OAuth consent row for deletion" })
  )
) {}

const StoredConsents = S.Array(StoredConsent)

class McpListResult extends S.Opaque<McpListResult, { readonly brand: unique symbol }>()(
  S.Struct({
    result: S.Struct({
      content: S.Array(
        S.Struct({
          // literal-case: MCP content block type is lowercase "text"
          type: S.Literal("text"),
          text: S.String
        })
      )
    })
  }).pipe($I.annotate("McpListResult", { description: "An MCP tools/call result payload" }))
) {}

class McpErrorResponse extends S.Opaque<McpErrorResponse, { readonly brand: unique symbol }>()(
  S.Struct({
    error: S.Struct({
      code: S.Finite,
      message: S.String
    })
  }).pipe($I.annotate("McpErrorResponse", { description: "An MCP error payload returned on refusal" }))
) {}

const JsonArray = S.Unknown.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

/** Register a public native PKCE client with read-only items scope for the admin's active organization. */
const registerOauthClient = Effect.fn("TrialOauth.registerOauthClient")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly name: string
  readonly grantTypes: ReadonlyArray<string>
  readonly what: string
}): Effect.fn.Return<string, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/oauth2/create-client",
    status: 201,
    cookies: input.cookies,
    body: {
      client_name: input.name,
      redirect_uris: [trialOauthRedirectUri],
      token_endpoint_auth_method: "none",
      grant_types: input.grantTypes,
      response_types: ["code"],
      application_type: "native",
      require_pkce: true,
      scope: itemsReadScope
    },
    what: input.what
  })
  const client = yield* decoded({ response, schema: RegisteredClient, what: input.what })
  return client.client_id
})

/**
 * Sign in as the Prairie reviewer, open Prairie and register a public native OAuth client.
 *
 * @category programs
 */
export const openOauthTrialClient = Effect.fn("TrialOauth.openOauthTrialClient")(function* (input: {
  readonly origin: string
  readonly reviewerPassword: Redacted.Redacted<string>
  readonly name: string
  readonly grantTypes: ReadonlyArray<string>
  readonly what: string
}): Effect.fn.Return<
  { readonly cookies: Cookies.Cookies; readonly clientId: string },
  CommandFailed,
  HttpClient.HttpClient
> {
  const cookies = yield* signInReviewerPrairie({ origin: input.origin, password: input.reviewerPassword })
  const clientId = yield* registerOauthClient({
    origin: input.origin,
    cookies,
    name: input.name,
    grantTypes: input.grantTypes,
    what: input.what
  })
  return { cookies, clientId }
})

/**
 * Send one JSON-RPC request to `/mcp` with an OAuth bearer access token.
 *
 * @category programs
 */
export const callMcp = Effect.fn("TrialOauth.callMcp")(function* (input: {
  readonly origin: string
  readonly token: string
  readonly id: string
  readonly method: string
  readonly params: O.Option<unknown>
  readonly status: number
  readonly what: string
}): Effect.fn.Return<HttpClientResponse.HttpClientResponse, CommandFailed, HttpClient.HttpClient> {
  return yield* send({
    origin: input.origin,
    method: "POST",
    path: "/mcp",
    status: input.status,
    headers: R.singleton("authorization", `Bearer ${input.token}`),
    body: {
      jsonrpc: "2.0",
      id: input.id,
      method: input.method,
      ...(O.isSome(input.params) ? { params: input.params.value } : {})
    },
    what: input.what
  })
})

/**
 * Call `list_items` on `/mcp` and verify HTTP 200 with a JSON array text item.
 *
 * @category programs
 */
export const assertMcpListOk = Effect.fn("TrialOauth.assertMcpListOk")(function* (input: {
  readonly origin: string
  readonly token: string
  readonly id: string
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const response = yield* callMcp({
    origin: input.origin,
    token: input.token,
    id: input.id,
    method: "tools/call",
    params: O.some({ name: "list_items" }),
    status: 200,
    what: input.what
  })
  const listed = yield* decoded({ response, schema: McpListResult, what: input.what })
  const first = A.head(listed.result.content)
  yield* holds({
    ok: O.exists(first, (entry) => O.isSome(JsonArray.decodeOption(entry.text))),
    message: `${input.what} did not return a JSON array of items.`
  })
})

/**
 * Call `list_items` on `/mcp` and verify HTTP 403 with the expected refusal sentence.
 *
 * @category programs
 */
export const assertMcpRefused = Effect.fn("TrialOauth.assertMcpRefused")(function* (input: {
  readonly origin: string
  readonly token: string
  readonly id: string
  readonly expectedMessage: string
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const response = yield* callMcp({
    origin: input.origin,
    token: input.token,
    id: input.id,
    method: "tools/call",
    params: O.some({ name: "list_items" }),
    status: 403,
    what: input.what
  })
  const refused = yield* decoded({ response, schema: McpErrorResponse, what: input.what })
  yield* holds({
    ok: refused.error.message === input.expectedMessage,
    message: `${input.what} returned an unexpected refusal message.`
  })
})

/**
 * Delete every OAuth consent currently held by the signed-in member.
 *
 * @category programs
 */
export const revokeAllConsents = Effect.fn("TrialOauth.revokeAllConsents")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly what: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const response = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/oauth2/get-consents",
    status: 200,
    cookies: input.cookies,
    what: input.what
  })
  const consents = yield* decoded({ response, schema: StoredConsents, what: input.what })
  yield* holds({
    ok: A.isReadonlyArrayNonEmpty(consents),
    message: `${input.what} found no stored OAuth consent to revoke.`
  })
  yield* Effect.forEach(
    consents,
    (consent) =>
      send({
        origin: input.origin,
        method: "POST",
        path: "/api/auth/oauth2/delete-consent",
        status: 200,
        cookies: input.cookies,
        body: { id: consent.id },
        what: `Revoking OAuth consent ${consent.id}`
      }),
    { concurrency: 1, discard: true }
  )
})
