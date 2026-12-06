/**
 * The read-only MCP endpoint. A bearer token is verified against the JWT key set, then the consent row and the
 * member directory. The directory is the membership check the People page writes: a removed member's account link is
 * gone, so the next call is refused, and another organization's grant is a different member.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { BetterAuthShape, McpBearer } from "@beep/better-auth/BetterAuth"
import { BetterAuth, McpBearerVerdict } from "@beep/better-auth/BetterAuth"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { OrganizationId, UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { itemsReadScope, mcpIssuer, mcpResourceOf } from "./McpIssuer.config.ts"
import { $I } from "./internal/identity.ts"

/**
 * An MCP call was refused after the token was read
 *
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
   * @category models
   */
  export interface Encoded {
    readonly _tag: "McpRefused"
    readonly reason: "ConsentRevoked" | "MemberRemoved" | "UnreadableGrant"
  }
}

/**
 * The organization's items, encoded as JSON, as the MCP route reads them.
 *
 * @category services
 */
export interface McpItemSourceShape {
  /** The organization's stored items, each encoded as JSON. */
  readonly list: (organizationId: OrganizationId) => Effect.Effect<ReadonlyArray<S.Json>, StorageUnavailable>
}

/**
 * The organization's items, encoded as JSON. The app supplies the catalog's item read.
 *
 * @category services
 */
export class McpItemSource extends Context.Service<McpItemSource, McpItemSourceShape>()($I.id("McpItemSource")) {}

const tool = {
  name: "list_items",
  description: "List the items of this organization",
  inputSchema: { type: "object", properties: {} }
}

/** The claims an MCP access token carries for one organization. */
class GrantClaims extends S.Opaque<GrantClaims, { readonly brand: unique symbol }>()(
  S.Struct({
    sub: S.String.pipe(S.annotateKey({ description: "The consenting person's user id" })),
    client_id: S.String.pipe(S.annotateKey({ description: "The registered client" })),
    organization_id: S.String.pipe(S.annotateKey({ description: "The organization the grant names" })),
    email: S.RedactedFromValue(S.String).pipe(S.annotateKey({ description: "The person's sign-in email" }))
  }).pipe($I.annotate("GrantClaims", { description: "The claims an MCP access token carries for one organization" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

/** The arguments of one JSON-RPC call. */
class RpcParams extends S.Opaque<RpcParams, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The tool name" }), S.OptionFromOptionalKey)
  }).pipe($I.annotate("RpcParams", { description: "The arguments of one JSON-RPC call" }))
) {}

/** One JSON-RPC call to the MCP endpoint. */
class RpcCall extends S.Opaque<RpcCall, { readonly brand: unique symbol }>()(
  S.Struct({
    jsonrpc:
      // literal-case: JSON-RPC writes the version as 2.0
      S.Literal("2.0").pipe(S.annotateKey({ description: "JSON-RPC version" })),
    id: S.Union([S.String, S.Finite, S.Null]).pipe(S.annotateKey({ description: "The caller's request id" })),
    method: S.String.pipe(S.annotateKey({ description: "The MCP method" })),
    params: RpcParams.pipe(S.annotateKey({ description: "The method's arguments" }), S.OptionFromOptionalKey)
  }).pipe($I.annotate("RpcCall", { description: "One JSON-RPC call to the MCP endpoint" }))
) {
  static readonly FromJson = S.fromJsonString(this).pipe(
    withStatics((wire) => ({ decodeEffect: S.decodeEffect(wire) }))
  )

  /** Whether the call asks for this tool by name. */
  static readonly callsTool = (call: RpcCall): boolean =>
    call.method === "tools/call" &&
    call.params.pipe(
      O.flatMap(({ name }) => name),
      O.exists((name) => name === tool.name)
    )
}

const sentence: Record<McpRefused["reason"], string> = {
  ConsentRevoked: "This client's access was revoked.",
  MemberRemoved: "You are no longer a member of this organization.",
  UnreadableGrant: "This token does not name an organization."
}

/** A JSON answer with this status. */
const json: {
  (status: number): (body: unknown) => HttpServerResponse.HttpServerResponse
  (body: unknown, status: number): HttpServerResponse.HttpServerResponse
} = dual(2, (body: unknown, status: number): HttpServerResponse.HttpServerResponse =>
  HttpServerResponse.fromWeb(Response.json(body, { status }))
)

const refusalReason = (error: unknown): McpRefused["reason"] =>
  McpRefused.is(error) ? error.reason : "UnreadableGrant"

/** The JSON-RPC error that answers a refused call with this id. */
const refusedCall: {
  (id: RpcCall["id"]): (error: unknown) => HttpServerResponse.HttpServerResponse
  (error: unknown, id: RpcCall["id"]): HttpServerResponse.HttpServerResponse
} = dual(2, (error: unknown, id: RpcCall["id"]): HttpServerResponse.HttpServerResponse =>
  json({ jsonrpc: "2.0", id, error: { code: -32001, message: sentence[refusalReason(error)] } }, 403)
)

const discoveryAnswer = (call: RpcCall): O.Option<HttpServerResponse.HttpServerResponse> => {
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
    Effect.flatMap((text) => RpcCall.FromJson.decodeEffect(text)),
    Effect.option
  )

const listedAnswer = Effect.fn("mcp.listed")(function* (input: {
  readonly bearer: McpBearer
  readonly claims: GrantClaims
  readonly id: RpcCall["id"]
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
  const text = yield* UnknownValue.FromJson.encodeEffect(listed.success).pipe(Effect.orElseSucceed(() => "{}"))
  return json({ jsonrpc: "2.0", id: input.id, result: { content: [{ type: "text", text }] } }, 200)
})

/**
 * The items of the organization the grant names, after the consent row and the current membership are both still there.
 *
 * @category programs
 */
export const listGrantedItems = Effect.fn("mcp.listGrantedItems")(function* (grant: {
  readonly consent: boolean
  readonly userId: string
  readonly email: string
  readonly organizationId: string
}): Effect.fn.Return<ReadonlyArray<S.Json>, McpRefused | StorageUnavailable, MemberDirectory | McpItemSource> {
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
  const source = yield* McpItemSource
  return yield* source.list(member.value.organizationId)
})

const dispatch = Effect.fn("mcp.dispatch")(function* (input: {
  readonly call: RpcCall
  readonly bearer: McpBearer
  readonly claims: GrantClaims
}): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, MemberDirectory | McpItemSource> {
  const discovered = discoveryAnswer(input.call)
  if (O.isSome(discovered)) return discovered.value
  if (!RpcCall.callsTool(input.call)) {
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

const answerVerified = Effect.fn("mcp.verified")(function* (input: {
  readonly web: Request
  readonly bearer: McpBearer
  readonly claims: Readonly<Record<string, unknown>>
}): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, MemberDirectory | McpItemSource> {
  const decoded = yield* GrantClaims.decodeUnknownEffect(input.claims).pipe(Effect.option)
  if (O.isNone(decoded)) return json({ error: "invalid_token" }, 401)
  const call = yield* readRpc(input.web)
  if (O.isNone(call)) {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "The call could not be read." } }, 400)
  }
  return yield* dispatch({ call: call.value, bearer: input.bearer, claims: decoded.value })
})

const answerMcp = (auth: BetterAuthShape) =>
  Effect.fn("Mcp.call")(function* (
    request: HttpServerRequest.HttpServerRequest
  ): Effect.fn.Return<HttpServerResponse.HttpServerResponse, never, MemberDirectory | McpItemSource> {
    const bearer = O.fromUndefinedOr(auth.mcpBearer)
    if (O.isNone(bearer)) return json({ error: "not_found" }, 404)
    const web = yield* HttpServerRequest.toWeb(request).pipe(
      Effect.catch(() => Effect.die(Invariant.make({ message: "An MCP request was not a web request" })))
    )
    const issuer = mcpIssuer(auth.publicOrigin)
    const verdict = yield* bearer.value
      .verify(web, { issuer, audience: mcpResourceOf(issuer), scope: itemsReadScope })
      .pipe(Effect.orElseSucceed(() => McpBearerVerdict.Rejected({ response: new Response(null, { status: 401 }) })))
    if (McpBearerVerdict.$is("Rejected")(verdict)) return HttpServerResponse.fromWeb(verdict.response)
    return yield* answerVerified({ web, bearer: bearer.value, claims: verdict.claims })
  })

/**
 * `POST /mcp`. One tool, `list_items`, for the organization named on the token.
 *
 * @category layers
 */
export const McpRoute = HttpRouter.use(
  Effect.fn("Mcp.mount")(function* (router): Effect.fn.Return<
    void,
    never,
    BetterAuth | MemberDirectory | McpItemSource
  > {
    const auth = yield* BetterAuth
    const services = yield* Effect.context<MemberDirectory | McpItemSource>()
    const answer = answerMcp(auth)
    yield* router.add("POST", "/mcp", (request) => answer(request).pipe(Effect.provideContext(services)))
  })
)

/**
 * The tool's name, for the tests that call it.
 *
 * @category constants
 */
export const listItemsTool = tool.name
