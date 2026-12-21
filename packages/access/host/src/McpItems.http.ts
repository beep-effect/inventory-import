/**
 * The read-only MCP endpoint. A bearer token is verified against the JWT key set, then the consent row and
 * {@link MemberDirectory}. The directory is the membership check the People page writes: a removed member's account link is
 * gone, so the next call is refused, and another organization's grant is a different member.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth, McpBearerVerdict } from "@beep/better-auth/BetterAuth"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { UnknownValue } from "@beep/schema/Wire"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { McpCall } from "@inventory/kernel/McpCall"
import type { Member } from "@inventory/kernel/Member"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { itemsReadScope, mcpResourceOf } from "./McpIssuer.config.ts"
import { $I } from "./internal/identity.ts"

/**
 * An MCP call was refused after the token was read
 *
 * @see {@link McpRefused.Encoded} for the form it is read from.
 * @category errors
 */
export class McpRefused extends S.TaggedError<McpRefused, { readonly brand: unique symbol }>($I.id("McpRefused"))(
  "McpRefused",
  {
    reason: LiteralKit(["ConsentRevoked", "MemberRemoved", "UnreadableGrant"]).pipe(
      S.annotateKey({ description: "Which check refused the call" })
    )
  },
  { description: "An MCP call was refused after the token was read" }
) {
  static readonly is = S.is(this)
}

export declare namespace McpRefused {
  /**
   * The refusal on the wire.
   *
   * @see {@link McpRefused} for how the schema reads it.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "McpRefused"
    readonly reason: "ConsentRevoked" | "MemberRemoved" | "UnreadableGrant"
  }
}

/**
 * The read operation that {@link McpItemSource} supplies to the MCP endpoint.
 *
 * @category services
 */
export interface McpItemSourceShape {
  /** The organization's items, encoded as JSON. */
  readonly list: (organizationId: OrganizationId) => Effect.Effect<ReadonlyArray<S.Json>, StorageUnavailable>
}

/**
 * The app implements {@link McpItemSourceShape} with the catalog's read of the organization's items as JSON.
 *
 * @category services
 */
export class McpItemSource extends Context.Service<McpItemSource, McpItemSourceShape>()($I.id("McpItemSource")) {}

/**
 * The claims an MCP access token carries for one organization
 *
 * **Details**
 *
 * Whose grant it is, for which client and organization, and the person's sign-in email.
 *
 * @see {@link GrantClaims.Encoded} for the claims on the wire.
 * @category models
 */
export class GrantClaims extends S.Opaque<GrantClaims, { readonly brand: unique symbol }>()(
  S.Struct({
    sub: S.String.pipe(S.annotateKey({ description: "The consenting person's user id" })),
    client_id: S.String.pipe(S.annotateKey({ description: "The registered client" })),
    organization_id: S.String.pipe(S.annotateKey({ description: "The organization the grant names" })),
    email: S.RedactedFromValue(S.String).pipe(S.annotateKey({ description: "The person's sign-in email" }))
  }).pipe($I.annotate("GrantClaims", { description: "The claims an MCP access token carries for one organization" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace GrantClaims {
  /**
   * The claims as the token carries them.
   *
   * @see {@link GrantClaims} for how the schema reads it.
   * @category models
   */
  export interface Encoded {
    readonly sub: string
    readonly client_id: string
    readonly organization_id: string
    readonly email: string
  }
}

const tool = {
  name: "list_items",
  description: "List the items of this organization",
  inputSchema: { type: "object", properties: {} }
}

const sentence: Record<McpRefused["reason"], string> = {
  ConsentRevoked: "This client's access was revoked.",
  MemberRemoved: "You are no longer a member of this organization.",
  UnreadableGrant: "This token does not name an organization."
}

const json: {
  (status: number): (body: unknown) => HttpServerResponse.HttpServerResponse
  (body: unknown, status: number): HttpServerResponse.HttpServerResponse
} = dual(2, (body: unknown, status: number): HttpServerResponse.HttpServerResponse =>
  HttpServerResponse.jsonUnsafe(body, { status })
)

const refusalReason = (error: unknown): McpRefused["reason"] =>
  McpRefused.is(error) ? error.reason : "UnreadableGrant"

const refusedCall: {
  (id: McpCall["id"]): (error: unknown) => HttpServerResponse.HttpServerResponse
  (error: unknown, id: McpCall["id"]): HttpServerResponse.HttpServerResponse
} = dual(2, (error: unknown, id: McpCall["id"]): HttpServerResponse.HttpServerResponse =>
  json({ jsonrpc: "2.0", id, error: { code: -32001, message: sentence[refusalReason(error)] } }, 403)
)

const discoveryAnswer = (call: {
  readonly method: string
  readonly id: McpCall["id"]
}): O.Option<HttpServerResponse.HttpServerResponse> => {
  if (call.method === "initialize") {
    return O.some(
      json({ jsonrpc: "2.0", id: call.id, result: { protocolVersion: "2025-06-18", capabilities: { tools: {} } } }, 200)
    )
  }
  if (call.method === "tools/list") return O.some(json({ jsonrpc: "2.0", id: call.id, result: { tools: [tool] } }, 200))
  return O.none()
}

const readRpc = (web: Request) =>
  Effect.tryPromise({ try: () => web.text(), catch: () => "" }).pipe(
    Effect.flatMap((text) => McpCall.decodeJsonEffect(text)),
    Effect.option
  )

const listedAnswer = Effect.fn("mcp.listed")(function* (input: {
  readonly bearer: NonNullable<BetterAuthShape["mcpBearer"]>
  readonly claims: GrantClaims
  readonly id: McpCall["id"]
}): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, MemberDirectory | McpItemSource> {
  const consent = yield* input.bearer
    .consentStands({
      userId: input.claims.sub,
      clientId: input.claims.client_id,
      referenceId: input.claims.organization_id
    })
    .pipe(Effect.orElseSucceed(() => false))
  const listed = yield* Effect.result(
    listGrantedItems({
      consent,
      userId: input.claims.sub,
      email: Redacted.value(input.claims.email),
      organizationId: input.claims.organization_id
    })
  )
  if (Result.isFailure(listed)) return refusedCall(listed.failure, input.id)
  return O.match(UnknownValue.FromJson.encodeOption(listed.success), {
    onNone: () =>
      json({ jsonrpc: "2.0", id: input.id, error: { code: -32603, message: "The items could not be written." } }, 500),
    onSome: (text) => json({ jsonrpc: "2.0", id: input.id, result: { content: [{ type: "text", text }] } }, 200)
  })
})

/**
 * The member a grant acts for, provided consent still exists and {@link MemberDirectory} confirms membership.
 *
 * **When to use**
 *
 * Use this check after token verification in {@link listGrantedItems} and the knowledge routes.
 *
 * **Details**
 *
 * {@link McpRefused} distinguishes revoked consent (`ConsentRevoked`), invalid identifiers (`UnreadableGrant`)
 * and membership lost since the grant (`MemberRemoved`).
 *
 * @category programs
 */
export const grantedMember = Effect.fn("mcp.grantedMember")(function* (grant: {
  readonly consent: boolean
  readonly userId: string
  readonly email: string
  readonly organizationId: string
}): Effect.fn.Return<Member, McpRefused | StorageUnavailable, MemberDirectory> {
  if (!grant.consent) return yield* McpRefused.make({ reason: "ConsentRevoked" })
  const userId = yield* UserId.decodeEffect(grant.userId).pipe(
    Effect.mapError(() => McpRefused.make({ reason: "UnreadableGrant" }))
  )
  const email = yield* AccountEmail.decodeEffect(grant.email).pipe(
    Effect.mapError(() => McpRefused.make({ reason: "UnreadableGrant" }))
  )
  const organizationId = yield* OrganizationId.decodeEffect(grant.organizationId).pipe(
    Effect.mapError(() => McpRefused.make({ reason: "UnreadableGrant" }))
  )
  const directory = yield* MemberDirectory
  const member = yield* directory.actorFor(SignedInUser.make({ userId, email, active: O.some(organizationId) }))
  if (O.isNone(member)) return yield* McpRefused.make({ reason: "MemberRemoved" })
  return member.value
})

/**
 * Checks consent for the user, client and organization in {@link GrantClaims}. {@link grantedMember} then
 * resolves the current member or refuses the grant. A failed consent lookup counts as revoked consent.
 *
 * @category programs
 */
export const memberOfGrant = Effect.fn("mcp.memberOfGrant")(function* ({
  bearer,
  grant
}: {
  readonly bearer: NonNullable<BetterAuthShape["mcpBearer"]>
  readonly grant: GrantClaims
}): Effect.fn.Return<Member, McpRefused | StorageUnavailable, MemberDirectory> {
  const consent = yield* bearer
    .consentStands({ userId: grant.sub, clientId: grant.client_id, referenceId: grant.organization_id })
    .pipe(Effect.orElseSucceed(() => false))
  return yield* grantedMember({
    consent,
    userId: grant.sub,
    email: Redacted.value(grant.email),
    organizationId: grant.organization_id
  })
})

/**
 * Reads the organization's items from {@link McpItemSource} after {@link grantedMember} checks consent and membership.
 *
 * @category programs
 */
export const listGrantedItems = Effect.fn("mcp.listGrantedItems")(function* (grant: {
  readonly consent: boolean
  readonly userId: string
  readonly email: string
  readonly organizationId: string
}): Effect.fn.Return<ReadonlyArray<S.Json>, McpRefused | StorageUnavailable, MemberDirectory | McpItemSource> {
  const member = yield* grantedMember(grant)
  const source = yield* McpItemSource
  return yield* source.list(member.organizationId)
})

const dispatch = Effect.fn("mcp.dispatch")(function* (input: {
  readonly call: McpCall
  readonly bearer: NonNullable<BetterAuthShape["mcpBearer"]>
  readonly claims: GrantClaims
}): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, MemberDirectory | McpItemSource> {
  const discovered = discoveryAnswer(input.call)
  if (O.isSome(discovered)) return discovered.value
  const named = O.flatMap(input.call.params, (params) => params.name)
  if (input.call.method !== "tools/call" || !O.contains(named, tool.name)) {
    return json(
      {
        jsonrpc: "2.0",
        id: input.call.id,
        error: { code: -32601, message: "That tool is not available." }
      },
      200
    )
  }
  return yield* listedAnswer({ bearer: input.bearer, claims: input.claims, id: input.call.id })
})

/**
 * The site forwards a stateless request with the member confirmed for this grant.
 *
 * @category models
 */
export type CatalogRead = (call: {
  readonly web: Request
  readonly member: Member
}) => Effect.Effect<HttpServerResponse.HttpServerResponse>

const answerVerified = Effect.fn("mcp.verified")(function* ({
  web,
  catalog,
  bearer,
  claims
}: {
  readonly web: Request
  readonly catalog: O.Option<CatalogRead>
  readonly bearer: NonNullable<BetterAuthShape["mcpBearer"]>
  readonly claims: R.ReadonlyRecord<string, unknown>
}): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, MemberDirectory | McpItemSource> {
  const decoded = yield* GrantClaims.decodeUnknownEffect(claims).pipe(Effect.option)
  if (O.isNone(decoded)) return json({ error: "invalid_token" }, 401)
  if (web.headers.get("MCP-Protocol-Version") === "2026-07-28" && O.isSome(catalog)) {
    const member = yield* memberOfGrant({ bearer, grant: decoded.value }).pipe(Effect.result)
    if (Result.isFailure(member)) return json({ error: sentence[refusalReason(member.failure)] }, 403)
    return yield* catalog.value({ web, member: member.success })
  }
  const call = yield* readRpc(web)
  if (O.isNone(call)) {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "The call could not be read." } }, 400)
  }
  return yield* dispatch({ call: call.value, bearer, claims: decoded.value })
})

const webOf = (request: HttpServerRequest.HttpServerRequest) =>
  HttpServerRequest.toWeb(request).pipe(
    Effect.catch(() => Effect.die(Invariant.make({ message: "An MCP request was not a web request" })))
  )

const metadataPaths = [
  "/.well-known/oauth-authorization-server",
  "/.well-known/oauth-protected-resource",
  "/.well-known/oauth-protected-resource/mcp"
] as const

const answerMetadata = (auth: BetterAuthShape) =>
  Effect.fn("Mcp.metadata")(function* (
    request: HttpServerRequest.HttpServerRequest
  ): Effect.fn.Return<HttpServerResponse.HttpServerResponse> {
    const web = yield* webOf(request)
    return yield* auth.handle(web).pipe(
      Effect.map(HttpServerResponse.fromWeb),
      Effect.catchTag("BetterAuthError", () => Effect.succeed(HttpServerResponse.empty({ status: 503 })))
    )
  })

const answerMcp = ({ auth, catalog }: { readonly auth: BetterAuthShape; readonly catalog: O.Option<CatalogRead> }) =>
  Effect.fn("Mcp.call")(function* (
    request: HttpServerRequest.HttpServerRequest
  ): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, MemberDirectory | McpItemSource> {
    const served = O.fromUndefinedOr(auth.mcpBearer)
    if (O.isNone(served)) return json({ error: "not_found" }, 404)
    const bearer = served.value
    const web = yield* webOf(request)
    const issuer = bearer.issuer
    const verdict = yield* bearer
      .verify(web, { issuer, audience: mcpResourceOf(issuer), scope: itemsReadScope })
      .pipe(Effect.orElseSucceed(() => McpBearerVerdict.Rejected({ response: new Response(null, { status: 401 }) })))
    if (McpBearerVerdict.$is("Rejected")(verdict)) return HttpServerResponse.fromWeb(verdict.response)
    return yield* answerVerified({ web, catalog, bearer, claims: verdict.claims })
  })

/**
 * `POST /mcp` and the OAuth/MCP `/.well-known/*` discovery documents.
 * Legacy callers keep {@link listItemsTool}. Stateless clients use the supplied catalog reads after the same grant check.
 *
 * @category layers
 */
export const mcpRouteWith = (catalog: O.Option<CatalogRead>) =>
  HttpRouter.use(
    Effect.fn("Mcp.mount")(function* (
      router: HttpRouter.HttpRouter
    ): Effect.fn.Return<void, never, BetterAuth | MemberDirectory | McpItemSource> {
      const auth = yield* BetterAuth
      const directory = yield* MemberDirectory
      const items = yield* McpItemSource
      const handle = answerMcp({ auth, catalog })
      const metadata = answerMetadata(auth)
      yield* router.add("POST", "/mcp", (request) =>
        handle(request).pipe(
          Effect.provideService(MemberDirectory, directory),
          Effect.provideService(McpItemSource, items)
        )
      )
      yield* Effect.forEach(metadataPaths, (path) => router.add("GET", path, metadata), {
        concurrency: 1,
        discard: true
      })
    })
  )

/**
 * Legacy route for hosts that only serve the original item list.
 *
 * @category layers
 */
export const McpRoute = mcpRouteWith(O.none())

/**
 * The name of the one tool {@link McpRoute} serves, for tests that call it.
 *
 * @category constants
 */
export const listItemsTool = tool.name
