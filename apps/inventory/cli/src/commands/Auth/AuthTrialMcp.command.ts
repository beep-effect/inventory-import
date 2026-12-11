/**
 * On the deployed integration stage, verify step 15's OAuth and MCP flow: non-admin registration refusal, denied and
 * approved PKCE authorization, JWKS verification of the issued JWT, tampered-token refusal, `/mcp` listing, consent
 * revocation, and Prairie member removal ending Prairie MCP access while keeping Northline working.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import type * as Cookies from "effect/http/Cookies"
import * as FetchHttpClient from "effect/http/FetchHttpClient"
import type * as HttpClient from "effect/http/HttpClient"

import { itemsReadScope, mcpResourceOf } from "@inventory/access-host/McpIssuer"
import { registrationRefusal } from "@inventory/access-host/McpRegistration"

import { $I } from "../../../../src/internal/identity.ts"
import type { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import {
  IssuedToken,
  assertMcpListOk,
  assertMcpRefused,
  callMcp,
  registerOauthClient,
  revokeAllConsents,
  trialOauthRedirectUri
} from "./TrialOauth.task.ts"
import {
  decoded,
  failed,
  holds,
  impersonate,
  kept,
  northlineId,
  prairieId,
  reviewer,
  selectOrganization,
  send,
  signIn,
  stopImpersonating,
  trialOrigin
} from "./TrialSite.task.ts"

const pkceVerifier = Str.repeat(48)("a")

class Redirected extends S.Opaque<Redirected, { readonly brand: unique symbol }>()(
  S.Struct({ url: S.String }).pipe(
    $I.annotate("TrialOauthRedirected", { description: "Consent redirect URL returned by Better Auth" })
  )
) {}

class McpToolsList extends S.Opaque<McpToolsList, { readonly brand: unique symbol }>()(
  S.Struct({
    result: S.Struct({
      tools: S.Array(S.Struct({ name: S.String }))
    })
  }).pipe($I.annotate("TrialMcpToolsList", { description: "The tools/list answer from /mcp" }))
) {}

class TokenHeader extends S.Opaque<TokenHeader, { readonly brand: unique symbol }>()(
  S.Struct({ kid: S.String, alg: S.String }).pipe(
    $I.annotate("TrialMcpTokenHeader", { description: "The JWT header decoded from an issued MCP access token" })
  )
) {}

class TokenClaims extends S.Opaque<TokenClaims, { readonly brand: unique symbol }>()(
  S.Struct({
    iss: S.String,
    scope: S.String,
    organization_id: S.String
  }).pipe($I.annotate("TrialMcpTokenClaims", { description: "The JWT claims decoded from an issued MCP access token" }))
) {}

class JwksKeySet extends S.Opaque<JwksKeySet, { readonly brand: unique symbol }>()(
  S.Struct({
    keys: S.Array(S.Struct({ kid: S.String, kty: S.String }))
  }).pipe($I.annotate("TrialMcpJwksKeySet", { description: "The stage's published JWKS key entries" }))
) {}

const TokenHeaderJson = S.fromJsonString(TokenHeader)
const TokenClaimsJson = S.fromJsonString(TokenClaims)

const pkceChallenge = Effect.tryPromise({
  try: () => crypto.subtle.digest("SHA-256", new TextEncoder().encode(pkceVerifier)),
  catch: () => failed("Could not compute the PKCE code challenge.")
}).pipe(Effect.map((digest) => Buffer.from(digest).toString("base64url")))

/** Verify a non-admin cannot register an OAuth/MCP client. */
const verifyNonAdminRefusal = Effect.fn("AuthTrialMcp.verifyNonAdminRefusal")(function* (input: {
  readonly origin: string
  readonly operatorPassword: Redacted.Redacted<string>
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const asDana = yield* impersonate({
    origin: input.origin,
    operatorPassword: input.operatorPassword,
    userId: "usr_dana",
    what: "Opening Dana's impersonated session"
  })
  const danaOnNorthline = yield* selectOrganization({
    origin: input.origin,
    cookies: asDana,
    organizationId: northlineId,
    what: "Selecting Northline as Dana"
  })
  const refused = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/oauth2/create-client",
    status: 403,
    cookies: danaOnNorthline,
    body: {
      client_name: "Refused items reader",
      redirect_uris: [trialOauthRedirectUri],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code"],
      response_types: ["code"],
      application_type: "native",
      require_pkce: true,
      scope: itemsReadScope
    },
    what: "A non-admin OAuth client registration"
  })
  const body = yield* refused.text.pipe(Effect.orElseSucceed(() => ""))
  yield* holds({
    ok: Str.includes(registrationRefusal)(body),
    message: "Non-admin OAuth client registration did not return the expected refusal message."
  })
  yield* stopImpersonating({
    origin: input.origin,
    cookies: danaOnNorthline,
    what: "Stopping Dana's impersonation"
  })
})

/** Start PKCE authorization and submit consent, returning the redirect URL. */
const authorizeAndConsent = Effect.fn("AuthTrialMcp.authorizeAndConsent")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly clientId: string
  readonly challenge: string
  readonly state: string
  readonly accept: boolean
  readonly what: string
}): Effect.fn.Return<string, CommandFailed, HttpClient.HttpClient> {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: input.clientId,
    redirect_uri: trialOauthRedirectUri,
    code_challenge: input.challenge,
    code_challenge_method: "S256",
    scope: itemsReadScope,
    resource: mcpResourceOf(input.origin),
    state: input.state
  })
  const started = yield* send({
    origin: input.origin,
    method: "GET",
    path: `/api/auth/oauth2/authorize?${params.toString()}`,
    status: 302,
    cookies: input.cookies,
    what: `${input.what} authorization`
  })
  const location = O.fromUndefinedOr(started.headers["location"])
  if (O.isNone(location)) return yield* failed(`${input.what} returned no redirect location.`)
  const query = new URL(location.value, input.origin).searchParams.toString()
  const consented = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/oauth2/consent",
    status: 200,
    cookies: kept({ held: input.cookies, response: started }),
    body: { accept: input.accept, oauth_query: query },
    what: `${input.what} consent`
  })
  const redirected = yield* decoded({ response: consented, schema: Redirected, what: `${input.what} consent` })
  return redirected.url
})

/** Obtain a PKCE access token for the caller's active organization. */
const obtainPkceToken = Effect.fn("AuthTrialMcp.obtainPkceToken")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly clientId: string
  readonly challenge: string
  readonly state: string
  readonly what: string
}): Effect.fn.Return<string, CommandFailed, HttpClient.HttpClient> {
  const url = yield* authorizeAndConsent({ ...input, accept: true })
  const code = O.fromNullishOr(new URL(url, input.origin).searchParams.get("code"))
  if (O.isNone(code)) return yield* failed(`${input.what} consent redirect carried no code.`)
  const traded = yield* send({
    origin: input.origin,
    method: "POST",
    path: "/api/auth/oauth2/token",
    status: 200,
    form: {
      grant_type: "authorization_code",
      code: code.value,
      redirect_uri: trialOauthRedirectUri,
      client_id: input.clientId,
      code_verifier: pkceVerifier,
      resource: mcpResourceOf(input.origin)
    },
    what: `${input.what} token exchange`
  })
  const token = yield* decoded({ response: traded, schema: IssuedToken, what: `${input.what} token exchange` })
  return token.access_token
})

/** Verify denied consent yields access_denied and no authorization code. */
const verifyDeniedConsent = Effect.fn("AuthTrialMcp.verifyDeniedConsent")(function* (input: {
  readonly origin: string
  readonly cookies: Cookies.Cookies
  readonly clientId: string
  readonly challenge: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const url = yield* authorizeAndConsent({
    ...input,
    state: "trial-denied",
    accept: false,
    what: "Denied PKCE grant"
  })
  yield* holds({
    ok: Str.includes("access_denied")(url) && !Str.includes("code=")(url),
    message: "Denying OAuth consent did not return access_denied without a code."
  })
})

/** Decode the issued JWT's header and claims and verify its signing key against `/api/auth/jwks`. */
const verifyTokenAgainstJwks = Effect.fn("AuthTrialMcp.verifyTokenAgainstJwks")(function* (input: {
  readonly origin: string
  readonly token: string
  readonly organizationId: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const [rawHeader, rawPayload, rawSignature] = Str.split(".")(input.token)
  if (!P.isString(rawHeader) || !P.isString(rawPayload) || !P.isString(rawSignature)) {
    return yield* failed("The issued MCP token was not a signed three-part JWT.")
  }
  const header = yield* S.decodeUnknownEffect(TokenHeaderJson)(
    Buffer.from(rawHeader, "base64url").toString("utf8")
  ).pipe(Effect.mapError(() => failed("Could not decode the issued JWT header.")))
  const claims = yield* S.decodeUnknownEffect(TokenClaimsJson)(
    Buffer.from(rawPayload, "base64url").toString("utf8")
  ).pipe(Effect.mapError(() => failed("Could not decode the issued JWT claims.")))
  const jwksResponse = yield* send({
    origin: input.origin,
    method: "GET",
    path: "/api/auth/jwks",
    status: 200,
    what: "Reading the JWKS key set"
  })
  const jwks = yield* decoded({ response: jwksResponse, schema: JwksKeySet, what: "Reading the JWKS key set" })
  yield* holds({
    ok:
      A.some(jwks.keys, (entry) => entry.kid === header.kid) &&
      claims.iss === input.origin &&
      Str.includes(itemsReadScope)(claims.scope) &&
      claims.organization_id === input.organizationId,
    message: "The issued MCP access token's kid, issuer, scope or organization did not match."
  })
})

/** Verify tampered token refusal, `/mcp` listing, consent revocation and Prairie member removal. */
const verifyMemberRemoval = Effect.fn("AuthTrialMcp.verifyMemberRemoval")(function* (input: {
  readonly origin: string
  readonly reviewerPrairie: Cookies.Cookies
  readonly operatorPassword: Redacted.Redacted<string>
  readonly clientId: string
  readonly challenge: string
}): Effect.fn.Return<void, CommandFailed, HttpClient.HttpClient> {
  const asMcpMember = yield* impersonate({
    origin: input.origin,
    operatorPassword: input.operatorPassword,
    userId: "usr_mcp_member",
    what: "Opening MCP member's impersonated session"
  })
  const onPrairie = yield* selectOrganization({
    origin: input.origin,
    cookies: asMcpMember,
    organizationId: prairieId,
    what: "Selecting Prairie as MCP member"
  })
  const prairieToken = yield* obtainPkceToken({
    origin: input.origin,
    cookies: onPrairie,
    clientId: input.clientId,
    challenge: input.challenge,
    state: "member-prairie",
    what: "MCP member Prairie grant"
  })
  yield* assertMcpListOk({
    origin: input.origin,
    token: prairieToken,
    id: "member-prairie-ok",
    what: "Listing Prairie items as MCP member"
  })
  const onNorthline = yield* selectOrganization({
    origin: input.origin,
    cookies: onPrairie,
    organizationId: northlineId,
    what: "Selecting Northline as MCP member"
  })
  const northlineToken = yield* obtainPkceToken({
    origin: input.origin,
    cookies: onNorthline,
    clientId: input.clientId,
    challenge: input.challenge,
    state: "member-northline",
    what: "MCP member Northline grant"
  })
  yield* assertMcpListOk({
    origin: input.origin,
    token: northlineToken,
    id: "member-northline-ok",
    what: "Listing Northline items as MCP member"
  })
  yield* stopImpersonating({
    origin: input.origin,
    cookies: onNorthline,
    what: "Stopping MCP member impersonation"
  })
  yield* send({
    origin: input.origin,
    method: "DELETE",
    path: "/api/v1/people/mem_mcp_prairie",
    status: 204,
    cookies: input.reviewerPrairie,
    what: "Removing MCP member from Prairie"
  })
  yield* assertMcpRefused({
    origin: input.origin,
    token: prairieToken,
    id: "member-prairie-removed",
    expectedMessage: "You are no longer a member of this organization.",
    what: "Calling Prairie MCP after member removal"
  })
  yield* assertMcpListOk({
    origin: input.origin,
    token: northlineToken,
    id: "member-northline-kept",
    what: "Calling Northline MCP after Prairie removal"
  })
})

const verify = Effect.gen(function* () {
  const origin = yield* trialOrigin
  const reviewerPassword = yield* Config.Redacted("AUTH_INTEGRATION_REVIEWER_PASSWORD")
  const operatorPassword = yield* Config.Redacted("AUTH_INTEGRATION_OPERATOR_PASSWORD")
  const challenge = yield* pkceChallenge

  yield* verifyNonAdminRefusal({ origin, operatorPassword })
  yield* Console.log("Refused a non-admin OAuth client registration (HTTP 403).")

  const signedIn = yield* signIn({ origin, email: reviewer, password: reviewerPassword, what: "Reviewer sign-in" })
  const reviewerPrairie = yield* selectOrganization({
    origin,
    cookies: signedIn,
    organizationId: prairieId,
    what: "Selecting Prairie as reviewer"
  })
  const clientId = yield* registerOauthClient({
    origin,
    cookies: reviewerPrairie,
    name: "Trial items reader",
    grantTypes: ["authorization_code"],
    what: "Registering the PKCE OAuth client"
  })
  yield* verifyDeniedConsent({ origin, cookies: reviewerPrairie, clientId, challenge })
  yield* Console.log("Denied OAuth consent returned access_denied without a code.")

  const token = yield* obtainPkceToken({
    origin,
    cookies: reviewerPrairie,
    clientId,
    challenge,
    state: "trial-approved",
    what: "Reviewer PKCE grant"
  })
  yield* verifyTokenAgainstJwks({ origin, token, organizationId: prairieId })
  yield* Console.log("Exchanged PKCE code for JWT and matched its signing key against /api/auth/jwks.")

  yield* callMcp({
    origin,
    token: `${token}x`,
    id: "tampered",
    method: "tools/list",
    params: O.none(),
    status: 401,
    what: "Calling /mcp with a tampered token"
  })
  const tools = yield* callMcp({
    origin,
    token,
    id: "tools",
    method: "tools/list",
    params: O.none(),
    status: 200,
    what: "Listing MCP tools"
  }).pipe(Effect.flatMap((response) => decoded({ response, schema: McpToolsList, what: "Listing MCP tools" })))
  yield* holds({
    ok: A.some(tools.result.tools, (entry) => entry.name === "list_items"),
    message: "The /mcp tools/list answer did not advertise list_items."
  })
  yield* assertMcpListOk({ origin, token, id: "reviewer-items", what: "Listing Prairie items via /mcp" })
  yield* revokeAllConsents({ origin, cookies: reviewerPrairie, what: "Revoking reviewer OAuth consent" })
  yield* assertMcpRefused({
    origin,
    token,
    id: "revoked",
    expectedMessage: "This client's access was revoked.",
    what: "Calling /mcp after consent revocation"
  })
  yield* Console.log("Verified /mcp list_items, tampered-token refusal (401) and consent revocation (403).")

  yield* verifyMemberRemoval({ origin, reviewerPrairie, operatorPassword, clientId, challenge })
  yield* Console.log("Verified removing Prairie member ends Prairie MCP access (403) while Northline stays open (200).")
}).pipe(Effect.provideService(FetchHttpClient.RequestInit, { redirect: "manual" }))

/**
 * Exercise step 15's OAuth PKCE, JWT/JWKS, `/mcp`, consent revocation and member-removal lifecycle on the stage.
 *
 * @category commands
 */
export const authTrialMcpCommand = Command.make("trial-mcp", {}, () => verify).pipe(
  Command.provide(FetchHttpClient.layer),
  Command.withDescription(
    "Check step 15's OAuth PKCE consent, JWKS verification, /mcp reads, revocation and member removal on the integration stage"
  ),
  example({ does: "Verifies PKCE OAuth, JWKS, /mcp reads, revocation and member removal" })
)
