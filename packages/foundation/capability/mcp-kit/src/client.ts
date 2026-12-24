/**
 * The kit-owned MCP `2026-07-28` client.
 *
 * **Details**
 *
 * Effect exposes no public typed client group for the stateless revision (its
 * `server/discover` group is internal), so the kit re-declares the request
 * RPCs a proof needs and owns the wire details the revision adds on top of
 * JSON-RPC: the `_meta` request keys
 * (`io.modelcontextprotocol/protocolVersion`, `.../clientCapabilities`,
 * `.../clientInfo`), the HTTP routing headers (`MCP-Protocol-Version`,
 * `Mcp-Method`, `Mcp-Name`), the `text/event-stream` unwrap, and the
 * newline-delimited JSON framing stdio hosts speak. Two `RpcClient.Protocol`
 * layers ({@link layerProtocolHttp}, {@link layerProtocolNdjson}) inject all
 * of that, so a caller drives `RpcClient.make(McpClientRpcs)` with plain
 * payloads; {@link connect} sends `server/discover` first, which is the
 * stateless replacement for `initialize`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as McpSchema from "effect/ai/McpSchema"
import * as Sse from "effect/encoding/Sse"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as Rpc from "effect/rpc/Rpc"
import * as RpcClient from "effect/rpc/RpcClient"
import type * as RpcClientError from "effect/rpc/RpcClientError"
import * as RpcGroup from "effect/rpc/RpcGroup"
import type * as RpcMessage from "effect/rpc/RpcMessage"
import * as RpcSerialization from "effect/rpc/RpcSerialization"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { MCP_PROTOCOL_VERSION, VERSION } from "./Version.data.ts"
import { $I } from "./internal/identity.ts"

/**
 * HTTP header carrying the protocol revision of a stateless request.
 *
 * **Example** (Name the version header)
 *
 * ```ts
 * import { MCP_PROTOCOL_VERSION_HEADER } from "@beep/mcp-kit/client"
 *
 * MCP_PROTOCOL_VERSION_HEADER // => "MCP-Protocol-Version"
 * ```
 *
 * @category constants
 */
export const MCP_PROTOCOL_VERSION_HEADER = "MCP-Protocol-Version"

/**
 * HTTP header mirroring the JSON-RPC method of a stateless request.
 *
 * **Example** (Name the method header)
 *
 * ```ts
 * import { MCP_METHOD_HEADER } from "@beep/mcp-kit/client"
 *
 * MCP_METHOD_HEADER // => "Mcp-Method"
 * ```
 *
 * @category constants
 */
export const MCP_METHOD_HEADER = "Mcp-Method"

/**
 * HTTP header mirroring the routing name of a stateless request: `params.name`
 * for `tools/call` and `prompts/get`, `params.uri` for `resources/read`.
 *
 * **Example** (Name the routing-name header)
 *
 * ```ts
 * import { MCP_NAME_HEADER } from "@beep/mcp-kit/client"
 *
 * MCP_NAME_HEADER // => "Mcp-Name"
 * ```
 *
 * @category constants
 */
export const MCP_NAME_HEADER = "Mcp-Name"

/**
 * Request `_meta` key carrying the protocol revision (must equal the header).
 *
 * **Example** (Name the version claim key)
 *
 * ```ts
 * import { PROTOCOL_VERSION_META_KEY } from "@beep/mcp-kit/client"
 *
 * PROTOCOL_VERSION_META_KEY // => "io.modelcontextprotocol/protocolVersion"
 * ```
 *
 * @category constants
 */
export const PROTOCOL_VERSION_META_KEY = "io.modelcontextprotocol/protocolVersion"

/**
 * Request `_meta` key carrying the client capabilities object.
 *
 * **Example** (Name the capabilities key)
 *
 * ```ts
 * import { CLIENT_CAPABILITIES_META_KEY } from "@beep/mcp-kit/client"
 *
 * CLIENT_CAPABILITIES_META_KEY // => "io.modelcontextprotocol/clientCapabilities"
 * ```
 *
 * @category constants
 */
export const CLIENT_CAPABILITIES_META_KEY = "io.modelcontextprotocol/clientCapabilities"

/**
 * Request `_meta` key carrying the client implementation info.
 *
 * **Example** (Name the client-info key)
 *
 * ```ts
 * import { CLIENT_INFO_META_KEY } from "@beep/mcp-kit/client"
 *
 * CLIENT_INFO_META_KEY // => "io.modelcontextprotocol/clientInfo"
 * ```
 *
 * @category constants
 */
export const CLIENT_INFO_META_KEY = "io.modelcontextprotocol/clientInfo"

/**
 * JSON-RPC error code a host answers when the claimed protocol revision is
 * not one it serves (`data.supported` lists the revisions it does).
 *
 * **Details**
 *
 * Effect keeps the constant private; the stdio path also answers it to a
 * legacy `initialize`.
 *
 * **Example** (Read the unsupported-version code)
 *
 * ```ts
 * import { UNSUPPORTED_PROTOCOL_VERSION_ERROR_CODE } from "@beep/mcp-kit/client"
 *
 * UNSUPPORTED_PROTOCOL_VERSION_ERROR_CODE // => -32022
 * ```
 *
 * @category constants
 */
export const UNSUPPORTED_PROTOCOL_VERSION_ERROR_CODE = -32022

/**
 * Result `_meta` key under which a stateless server reports its implementation info.
 *
 * **Example** (Name the server-info key)
 *
 * ```ts
 * import { SERVER_INFO_META_KEY } from "@beep/mcp-kit/client"
 *
 * SERVER_INFO_META_KEY // => "io.modelcontextprotocol/serverInfo"
 * ```
 *
 * @category constants
 */
export const SERVER_INFO_META_KEY = "io.modelcontextprotocol/serverInfo"

type JsonObject = R.ReadonlyRecord<string, unknown>
const isJsonRecord = (value: unknown): value is JsonObject => P.isObject(value) && !A.isArray(value)

type ImplementationInput = (typeof McpSchema.Implementation)["~type.make.in"]

const defaultClientInfo: ImplementationInput = { name: "@beep/mcp-kit/client", version: VERSION }

/**
 * Identity a kit MCP client presents on every stateless request.
 *
 * **Details**
 *
 * Protocol revision, implementation info and capabilities. Every field has a
 * default, so `McpClientOptions.make({})` is a complete client.
 *
 * **Example** (Make default client options)
 *
 * ```ts
 * import { McpClientOptions } from "@beep/mcp-kit/client"
 *
 * McpClientOptions.make({}).protocolVersion // => "2026-07-28"
 * ```
 *
 * @see {@link McpClientOptions.Encoded} for fields such as `protocolVersion` and `clientInfo`
 * @category models
 */
export class McpClientOptions extends S.Opaque<McpClientOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    protocolVersion: S.String.pipe(
      S.annotateKey({ description: "Protocol revision claimed in the header and request metadata." }),
      S.withConstructorDefault(Effect.succeed<string>(MCP_PROTOCOL_VERSION))
    ),
    clientInfo: McpSchema.Implementation.pipe(
      S.annotateKey({ description: "Client implementation info sent in request metadata." }),
      S.withConstructorDefault(Effect.succeed<ImplementationInput>(defaultClientInfo))
    ),
    clientCapabilities: McpSchema.ClientCapabilities.pipe(
      S.annotateKey({ description: "Client capabilities sent in request metadata." }),
      S.withConstructorDefault(Effect.sync(() => McpSchema.ClientCapabilities.make({})))
    )
  }).pipe(
    $I.annotate("McpClientOptions", {
      description: "Identity a kit MCP client presents on every stateless request."
    })
  )
) {}

export declare namespace McpClientOptions {
  /**
   * Encoded representation of {@link McpClientOptions}.
   *
   * @see {@link McpClientOptions} for the schema that checks fields such as `protocolVersion` and `clientInfo`
   * @category models
   */
  export interface Encoded {
    readonly protocolVersion: string
    readonly clientInfo: (typeof McpSchema.Implementation)["Encoded"]
    readonly clientCapabilities: (typeof McpSchema.ClientCapabilities)["Encoded"]
  }
}

/**
 * JSON-RPC error object.
 *
 * **Example** (Make an error object)
 *
 * ```ts
 * import { JsonRpcError } from "@beep/mcp-kit/client"
 *
 * JsonRpcError.make({ code: -32601, message: "Method not found" }).code // => -32601
 * ```
 *
 * @see {@link JsonRpcError.Encoded} for fields such as `code` and `message`
 * @category models
 */
export class JsonRpcError extends S.Opaque<JsonRpcError, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.Int.pipe(S.annotateKey({ description: "JSON-RPC error code." })),
    message: S.String.pipe(S.annotateKey({ description: "Short description of the error." })),
    data: S.Unknown.pipe(S.annotateKey({ description: "Additional information about the error." }), S.optionalKey)
  }).pipe($I.annotate("JsonRpcError", { description: "JSON-RPC error object." }))
) {}

export declare namespace JsonRpcError {
  /**
   * Encoded representation of {@link JsonRpcError}.
   *
   * @see {@link JsonRpcError} for the schema that checks fields such as `code` and `message`
   * @category models
   */
  export interface Encoded {
    readonly code: number
    readonly message: string
    readonly data?: unknown
  }
}

/**
 * JSON-RPC request id: a string or a finite number.
 *
 * **Example** (Check a request id)
 *
 * ```ts
 * import { JsonRpcId } from "@beep/mcp-kit/client"
 *
 * JsonRpcId.is(7) // => true
 * ```
 *
 * @see {@link JsonRpcId.Encoded} for the input alternatives `string` and `number`
 * @category models
 */
export const JsonRpcId = S.Union([S.String, S.Finite]).pipe(
  $I.annotate("JsonRpcId", { description: "JSON-RPC request id: a string or a finite number." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

export type JsonRpcId = typeof JsonRpcId.Type

export declare namespace JsonRpcId {
  /**
   * Encoded representation of {@link JsonRpcId}.
   *
   * @see {@link JsonRpcId} for the schema that distinguishes the cases `string` and `number`
   * @category models
   */
  export type Encoded = string | number
}

/**
 * One JSON-RPC 2.0 message.
 *
 * **Details**
 *
 * A request, notification, result or error response. `jsonrpc` defaults to
 * `"2.0"`, so `JsonRpcMessage.make({ id, method, params })` frames a request
 * and `make({ method })` a notification.
 *
 * **Example** (Frame a request)
 *
 * ```ts
 * import { JsonRpcMessage } from "@beep/mcp-kit/client"
 *
 * JsonRpcMessage.make({ id: 1, method: "server/discover", params: {} }).jsonrpc // => "2.0"
 * ```
 *
 * @see {@link JsonRpcMessage.Encoded} for fields such as `jsonrpc` and `id`
 * @category models
 */
export class JsonRpcMessage extends S.Opaque<JsonRpcMessage, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: JSON-RPC's own version word.
    jsonrpc: S.tag("2.0"),
    id: JsonRpcId.pipe(
      S.NullOr,
      S.annotateKey({ description: "Request id; absent on a notification." }),
      S.optionalKey
    ),
    method: S.String.pipe(S.annotateKey({ description: "Method of a request or notification." }), S.optionalKey),
    params: S.Unknown.pipe(S.annotateKey({ description: "Parameters of a request or notification." }), S.optionalKey),
    result: S.Unknown.pipe(S.annotateKey({ description: "Result of a successful response." }), S.optionalKey),
    error: JsonRpcError.pipe(S.optionalKey, S.annotateKey({ description: "Error of a failed response." }))
  }).pipe($I.annotate("JsonRpcMessage", { description: "One JSON-RPC 2.0 message." }))
) {}

export declare namespace JsonRpcMessage {
  /**
   * Encoded representation of {@link JsonRpcMessage}.
   *
   * @see {@link JsonRpcMessage} for the schema that checks fields such as `jsonrpc` and `id`
   * @category models
   */
  export interface Encoded {
    readonly jsonrpc: "2.0"
    readonly id?: string | number | null
    readonly method?: string
    readonly params?: unknown
    readonly result?: unknown
    readonly error?: JsonRpcError.Encoded
  }
}

/**
 * Codec between one JSON-RPC message and its compact wire line.
 *
 * **Example** (Encode a request line)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { JsonRpcMessage, JsonRpcMessageFromLine } from "@beep/mcp-kit/client"
 *
 * Effect.runSync(JsonRpcMessageFromLine.encodeEffect(JsonRpcMessage.make({ method: "ping" })))
 * // => '{"jsonrpc":"2.0","method":"ping"}'
 * ```
 *
 * @see {@link JsonRpcMessageFromLine.Encoded} for the JSON text before decoding
 * @see {@link JsonRpcMessage} for the message decoded from the line
 * @category models
 */
export const JsonRpcMessageFromLine = S.fromJsonString(JsonRpcMessage).pipe(
  $I.annotate("JsonRpcMessageFromLine", {
    description: "Codec between one JSON-RPC message and its compact wire line."
  }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

export type JsonRpcMessageFromLine = typeof JsonRpcMessageFromLine.Type

export declare namespace JsonRpcMessageFromLine {
  /**
   * Encoded representation of {@link JsonRpcMessageFromLine}.
   *
   * @see {@link JsonRpcMessageFromLine} for how one line of JSON becomes a message
   * @category models
   */
  export type Encoded = string
}

const JsonRpcMessageList = S.Array(JsonRpcMessage).pipe(
  $I.annotate("JsonRpcMessageList", { description: "The JSON-RPC messages one HTTP body carries." }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

const isImplementation = S.is(McpSchema.Implementation)

/**
 * Result of the stateless server/discover request.
 *
 * **Example** (Read the advertised revisions)
 *
 * ```ts
 * import { McpDiscoverResult } from "@beep/mcp-kit/client"
 *
 * McpDiscoverResult.make({ supportedVersions: ["2026-07-28"], capabilities: {} }).supportedVersions
 * // => ["2026-07-28"]
 * ```
 *
 * @see {@link McpDiscoverResult.Encoded} for fields such as `supportedVersions` and `capabilities`
 * @category models
 */
export class McpDiscoverResult extends S.Class<McpDiscoverResult, { readonly brand: unique symbol }>(
  $I.id("McpDiscoverResult")
)(
  {
    supportedVersions: S.Array(S.String).pipe(S.annotateKey({ description: "Protocol revisions the server serves." })),
    capabilities: McpSchema.ServerCapabilities.pipe(S.annotateKey({ description: "What the server offers." })),
    instructions: S.String.pipe(S.annotateKey({ description: "Instructions for the client." }), S.optionalKey),
    _meta: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "Result metadata, including the server's implementation info." }),
      S.optionalKey
    )
  },
  { description: "Result of the stateless server/discover request." }
) {
  /**
   * Server implementation info, when the server reported it under
   * {@link SERVER_INFO_META_KEY}.
   */
  get serverInfo(): O.Option<McpSchema.Implementation> {
    return O.fromUndefinedOr(this._meta).pipe(
      O.flatMap((meta) => R.get(meta, SERVER_INFO_META_KEY)),
      O.filter(isImplementation)
    )
  }
}

export declare namespace McpDiscoverResult {
  /**
   * Encoded representation of {@link McpDiscoverResult}.
   *
   * @see {@link McpDiscoverResult} for the schema that checks fields such as `supportedVersions` and `capabilities`
   * @category models
   */
  export interface Encoded {
    readonly supportedVersions: ReadonlyArray<string>
    readonly capabilities: (typeof McpSchema.ServerCapabilities)["Encoded"]
    readonly instructions?: string
    readonly _meta?: { readonly [key: string]: unknown }
  }
}

/**
 * `server/discover` request.
 *
 * **Example** (Read the request tag)
 *
 * ```ts
 * import { ServerDiscover } from "@beep/mcp-kit/client"
 *
 * ServerDiscover._tag // => "server/discover"
 * ```
 *
 * @category models
 */
export class ServerDiscover extends Rpc.make("server/discover", {
  success: McpDiscoverResult,
  error: McpSchema.McpError
}) {}

/**
 * `tools/list` request.
 *
 * **Example** (Read the request tag)
 *
 * ```ts
 * import { ToolsList } from "@beep/mcp-kit/client"
 *
 * ToolsList._tag // => "tools/list"
 * ```
 *
 * @category models
 */
export class ToolsList extends Rpc.make("tools/list", {
  payload: { cursor: S.optionalKey(S.String) },
  success: McpSchema.ListToolsResult,
  error: McpSchema.McpError
}) {}

/**
 * `tools/call` request.
 *
 * **Example** (Read the request tag)
 *
 * ```ts
 * import { ToolsCall } from "@beep/mcp-kit/client"
 *
 * ToolsCall._tag // => "tools/call"
 * ```
 *
 * @category models
 */
export class ToolsCall extends Rpc.make("tools/call", {
  payload: { name: S.String, arguments: S.optionalKey(S.Record(S.String, S.Unknown)) },
  success: McpSchema.CallToolResult,
  error: McpSchema.McpError
}) {}

/**
 * `prompts/list` request.
 *
 * **Example** (Read the request tag)
 *
 * ```ts
 * import { PromptsList } from "@beep/mcp-kit/client"
 *
 * PromptsList._tag // => "prompts/list"
 * ```
 *
 * @category models
 */
export class PromptsList extends Rpc.make("prompts/list", {
  payload: { cursor: S.optionalKey(S.String) },
  success: McpSchema.ListPromptsResult,
  error: McpSchema.McpError
}) {}

/**
 * `prompts/get` request.
 *
 * **Example** (Read the request tag)
 *
 * ```ts
 * import { PromptsGet } from "@beep/mcp-kit/client"
 *
 * PromptsGet._tag // => "prompts/get"
 * ```
 *
 * @category models
 */
export class PromptsGet extends Rpc.make("prompts/get", {
  payload: { name: S.String, arguments: S.optionalKey(S.Record(S.String, S.String)) },
  success: McpSchema.GetPromptResult,
  error: McpSchema.McpError
}) {}

/**
 * `resources/read` request.
 *
 * **Example** (Read the request tag)
 *
 * ```ts
 * import { ResourcesRead } from "@beep/mcp-kit/client"
 *
 * ResourcesRead._tag // => "resources/read"
 * ```
 *
 * @category models
 */
export class ResourcesRead extends Rpc.make("resources/read", {
  payload: { uri: S.String },
  success: McpSchema.ReadResourceResult,
  error: McpSchema.McpError
}) {}

/**
 * The kit-owned `2026-07-28` client request group: discover, list and call
 * tools, list and get prompts, read resources.
 *
 * **Details**
 *
 * Drive it with `RpcClient.make(McpClientRpcs)` under one of the protocol
 * layers below.
 *
 * **Example** (List the group's requests)
 *
 * ```ts
 * import { McpClientRpcs } from "@beep/mcp-kit/client"
 *
 * McpClientRpcs.requests.size // => 6
 * ```
 *
 * @category models
 */
export class McpClientRpcs extends RpcGroup.make(
  ServerDiscover,
  ToolsList,
  ToolsCall,
  PromptsList,
  PromptsGet,
  ResourcesRead
) {}

/**
 * The `_meta` object a request must carry for `options`.
 *
 * **Details**
 *
 * Both identity fields are encoded through their schemas, so the metadata is
 * produced in `Effect` and an encoding failure surfaces as a typed
 * `S.SchemaError` instead of a thrown exception.
 *
 * **Example** (Build request metadata)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { McpClientOptions, PROTOCOL_VERSION_META_KEY, requestMetadata } from "@beep/mcp-kit/client"
 *
 * Effect.runSync(requestMetadata(McpClientOptions.make({})))[PROTOCOL_VERSION_META_KEY] // => "2026-07-28"
 * ```
 *
 * @category programs
 */
export const requestMetadata = (options: McpClientOptions): Effect.Effect<JsonObject, S.SchemaError> =>
  Effect.all(
    [
      S.encodeEffect(McpSchema.ClientCapabilities)(options.clientCapabilities),
      S.encodeEffect(McpSchema.Implementation)(options.clientInfo)
    ],
    { concurrency: 1 }
  ).pipe(
    Effect.map(([clientCapabilities, clientInfo]) => ({
      [PROTOCOL_VERSION_META_KEY]: options.protocolVersion,
      [CLIENT_CAPABILITIES_META_KEY]: clientCapabilities,
      [CLIENT_INFO_META_KEY]: clientInfo
    }))
  )

const objectOrEmpty = (value: unknown): JsonObject => (isJsonRecord(value) ? value : {})

/**
 * Merges request metadata under `params._meta`; keys the caller already set
 * win, so a test can deliberately override or drop one.
 *
 * @category combinators
 */
export const withRequestMetadata: {
  /**
   * Data-last: the metadata first, giving a function over the parameters.
   *
   * **Example** (Attach metadata in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { withRequestMetadata } from "@beep/mcp-kit/client"
   *
   * pipe({ name: "echo" }, withRequestMetadata({ lang: "en" })) // => { name: "echo", _meta: { lang: "en" } }
   * ```
   */
  (metadata: JsonObject): (params: unknown) => JsonObject
  /**
   * Data-first: the parameters and the metadata in one call.
   *
   * **Example** (Attach metadata to call parameters)
   *
   * ```ts
   * import { withRequestMetadata } from "@beep/mcp-kit/client"
   *
   * withRequestMetadata({ name: "echo" }, { lang: "en" }) // => { name: "echo", _meta: { lang: "en" } }
   * ```
   */
  (params: unknown, metadata: JsonObject): JsonObject
} = dual(2, (params: unknown, metadata: JsonObject): JsonObject => {
  const base = objectOrEmpty(params)
  return { ...base, _meta: { ...metadata, ...objectOrEmpty(base._meta) } }
})

// literal-case: MCP's own method names.
const NameRoutedMethod = LiteralKit(["tools/call", "prompts/get"])

// literal-case: MCP's own method names.
const UriRoutedMethod = LiteralKit(["resources/read"])

const routingKey = (method: string | undefined): O.Option<string> => {
  if (NameRoutedMethod.is(method)) {
    return O.some("name")
  }
  return UriRoutedMethod.is(method) ? O.some("uri") : O.none()
}

/**
 * The routing name a stateless request mirrors into `Mcp-Name`.
 *
 * **Details**
 *
 * `params.name` for `tools/call` and `prompts/get`, `params.uri` for
 * `resources/read`, `None` for every other method.
 *
 * **Example** (Read the routing name of a tool call)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { JsonRpcMessage, routingName } from "@beep/mcp-kit/client"
 *
 * routingName(JsonRpcMessage.make({ id: 1, method: "tools/call", params: { name: "echo" } })) // => O.some("echo")
 * ```
 *
 * @category getters
 */
export const routingName = (message: JsonRpcMessage): O.Option<string> =>
  routingKey(message.method).pipe(
    O.flatMap((key) => R.get(objectOrEmpty(message.params), key)),
    O.filter(P.isString)
  )

const claimedProtocolVersion = (message: JsonRpcMessage): O.Option<string> =>
  R.get(objectOrEmpty(message.params), "_meta").pipe(
    O.flatMap((meta) => R.get(objectOrEmpty(meta), PROTOCOL_VERSION_META_KEY)),
    O.filter(P.isString)
  )

const headerEntry = (header: { readonly name: string; readonly value: O.Option<string> }): Record<string, string> =>
  O.match(header.value, {
    onNone: (): Record<string, string> => R.empty(),
    onSome: (value) => R.singleton(header.name, value)
  })

/**
 * The HTTP headers a stateless request carries besides content negotiation.
 *
 * **Details**
 *
 * The protocol version (taken from the frame's `_meta` claim, or the kit's
 * revision when the frame claims none, so header and metadata always agree),
 * the method mirror, and the routing name when the method has one.
 *
 * **Example** (Headers for a tool call)
 *
 * ```ts
 * import { JsonRpcMessage, routingHeaders } from "@beep/mcp-kit/client"
 *
 * routingHeaders(JsonRpcMessage.make({ id: 1, method: "tools/call", params: { name: "echo" } }))
 * // => { "MCP-Protocol-Version": "2026-07-28", "Mcp-Method": "tools/call", "Mcp-Name": "echo" }
 * ```
 *
 * @category getters
 */
export const routingHeaders = (message: JsonRpcMessage): R.ReadonlyRecord<string, string> => ({
  [MCP_PROTOCOL_VERSION_HEADER]: O.match(claimedProtocolVersion(message), {
    onNone: () => MCP_PROTOCOL_VERSION,
    onSome: (claimed) => `${claimed}`
  }),
  ...headerEntry({ name: MCP_METHOD_HEADER, value: O.fromUndefinedOr(message.method) }),
  ...headerEntry({ name: MCP_NAME_HEADER, value: routingName(message) })
})

/**
 * Splits a `text/event-stream` body into its `data:` payloads.
 *
 * **Details**
 *
 * Events are delimited by a blank line and may spread one payload over
 * several `data:` fields, which join with a newline; CRLF and CR endings are
 * normalised and at most one leading space is dropped from each field.
 *
 * **Example** (Parse two events)
 *
 * ```ts
 * import { parseServerSentEvents } from "@beep/mcp-kit/client"
 *
 * parseServerSentEvents('data: {"a":1}\n\ndata: {"b":2}\n\n') // => ['{"a":1}', '{"b":2}']
 * ```
 *
 * @category converting
 */
export const parseServerSentEvents = (text: string): ReadonlyArray<string> => {
  const payloads: Array<string> = []
  const parser = Sse.makeParser(
    (event) => {
      if (!Sse.Retry.is(event) && Str.isNonEmpty(event.data)) {
        payloads.push(event.data)
      }
    },
    { maxEventSize: Number.POSITIVE_INFINITY }
  )
  parser.feed(text)
  parser.feed("\n\n")
  return payloads
}

const blankText = /^\s*$/u

const parsedMessages = (http: { readonly body: string; readonly contentType: string }) =>
  Str.startsWith("text/event-stream")(http.contentType)
    ? Effect.forEach(parseServerSentEvents(http.body), (payload) => UnknownValue.FromJson.decodeEffect(payload), {
        concurrency: 1
      })
    : UnknownValue.FromJson.decodeEffect(http.body).pipe(
        Effect.map((parsed): ReadonlyArray<unknown> => (A.isArray(parsed) ? parsed : [parsed]))
      )

/**
 * Decodes the JSON-RPC messages of an HTTP body: a JSON object or array, or
 * the `data:` payloads of an event stream.
 *
 * **Details**
 *
 * An empty body (a `202` for a notification) decodes to no messages.
 *
 * @category converting
 */
export const decodeHttpMessages: {
  /**
   * Data-last: the content type first, giving a decoder over a body.
   *
   * **Example** (Decode a JSON body in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { decodeHttpMessages } from "@beep/mcp-kit/client"
   *
   * Effect.runSync(pipe('{"jsonrpc":"2.0","id":1,"result":{}}', decodeHttpMessages("application/json"))).length
   * // => 1
   * ```
   */
  (contentType: string): (body: string) => Effect.Effect<ReadonlyArray<JsonRpcMessage>, S.SchemaError>
  /**
   * Data-first: the body and its content type in one call.
   *
   * **Example** (Decode a JSON body)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { decodeHttpMessages } from "@beep/mcp-kit/client"
   *
   * Effect.runSync(decodeHttpMessages('{"jsonrpc":"2.0","id":1,"result":{}}', "application/json")).length // => 1
   * ```
   */
  (body: string, contentType: string): Effect.Effect<ReadonlyArray<JsonRpcMessage>, S.SchemaError>
} = dual(2, (body: string, contentType: string): Effect.Effect<ReadonlyArray<JsonRpcMessage>, S.SchemaError> =>
  blankText.test(body)
    ? Effect.succeed([])
    : parsedMessages({ body, contentType }).pipe(Effect.flatMap(JsonRpcMessageList.decodeUnknownEffect))
)

/**
 * Status and decoded messages of one MCP HTTP exchange.
 *
 * **Details**
 *
 * One HTTP exchange with a stateless host: the status and every JSON-RPC
 * message the body carried (after the event-stream unwrap).
 *
 * **Example** (Build an exchange record)
 *
 * ```ts
 * import { McpHttpExchange } from "@beep/mcp-kit/client"
 *
 * McpHttpExchange.make({ status: 202, messages: [] }).messages // => []
 * ```
 *
 * @see {@link McpHttpExchange.Encoded} for the `status` and `messages` fields
 * @see {@link JsonRpcMessage} for the shape of each response message
 * @category models
 */
export class McpHttpExchange extends S.Opaque<McpHttpExchange, { readonly brand: unique symbol }>()(
  S.Struct({
    status: S.Int.pipe(S.annotateKey({ description: "HTTP status of the response." })),
    messages: S.Array(JsonRpcMessage).pipe(S.annotateKey({ description: "JSON-RPC messages the body carried." }))
  }).pipe($I.annotate("McpHttpExchange", { description: "Status and decoded messages of one MCP HTTP exchange." }))
) {}

export declare namespace McpHttpExchange {
  /**
   * Encoded representation of {@link McpHttpExchange}.
   *
   * @see {@link McpHttpExchange} for the schema that checks the `status` and `messages` fields
   * @category models
   */
  export interface Encoded {
    readonly status: number
    readonly messages: ReadonlyArray<JsonRpcMessage.Encoded>
  }
}

/**
 * An MCP HTTP response body that is not JSON-RPC.
 *
 * **Details**
 *
 * A defect of the transport.
 *
 * @see {@link McpHttpBodyUnreadable.Encoded} for fields such as `_tag` and `status`
 * @category errors
 */
export class McpHttpBodyUnreadable extends S.TaggedError<McpHttpBodyUnreadable, { readonly brand: unique symbol }>(
  $I.id("McpHttpBodyUnreadable")
)(
  "McpHttpBodyUnreadable",
  {
    status: S.Int,
    body: S.String
  },
  {
    description: "An MCP HTTP response body that is not JSON-RPC."
  }
) {}

export declare namespace McpHttpBodyUnreadable {
  /**
   * Encoded representation of {@link McpHttpBodyUnreadable}.
   *
   * @see {@link McpHttpBodyUnreadable} for the schema that checks fields such as `_tag` and `status`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "McpHttpBodyUnreadable"
    readonly status: number
    readonly body: string
  }
}

const readExchange = Effect.fnUntraced(function* (
  response: HttpClientResponse.HttpClientResponse
): Effect.fn.Return<McpHttpExchange, HttpClientError.HttpClientError> {
  const body = yield* response.text
  const contentType = O.match(Headers.get(response.headers, "content-type"), {
    onNone: () => "",
    onSome: (value) => `${value}`
  })
  const messages = yield* decodeHttpMessages(body, contentType).pipe(
    Effect.catch(() => Effect.die(McpHttpBodyUnreadable.make({ status: response.status, body })))
  )
  return McpHttpExchange.make({ status: response.status, messages })
})

/**
 * POSTs one JSON-RPC frame to `url` with the given extra headers, accepting
 * both `application/json` and `text/event-stream`, and decodes whatever the
 * host answered regardless of status.
 *
 * **Details**
 *
 * This is the raw primitive the conformance runner and the `_meta` guard
 * tests drive; the RPC protocol layer builds on it.
 *
 * **Gotchas**
 *
 * `accept` and `content-type` are fixed and win over the given headers: the
 * streamable HTTP transport answers 406 unless the client accepts both media
 * types (any response may upgrade to an event stream), and 415 without JSON.
 *
 * @category programs
 */
export const postJsonRpc: {
  /**
   * Data-last: the frame and the headers first, giving a program over a URL.
   *
   * **Example** (Post a hand-built frame in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { pipe } from "effect/Function"
   *
   * import { JsonRpcMessage, postJsonRpc, routingHeaders } from "@beep/mcp-kit/client"
   *
   * const frame = JsonRpcMessage.make({ id: 1, method: "server/discover", params: {} })
   * const program = pipe("http://localhost/mcp", postJsonRpc(frame, routingHeaders(frame)))
   * Effect.isEffect(program) // => true
   * ```
   */
  (
    body: unknown,
    headers: R.ReadonlyRecord<string, string>
  ): (url: string) => Effect.Effect<McpHttpExchange, HttpClientError.HttpClientError, HttpClient.HttpClient>
  /**
   * Data-first: the URL, the frame and the headers in one call.
   *
   * **Example** (Post a hand-built frame)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import { JsonRpcMessage, postJsonRpc, routingHeaders } from "@beep/mcp-kit/client"
   *
   * const frame = JsonRpcMessage.make({ id: 1, method: "server/discover", params: {} })
   * const program = postJsonRpc("http://localhost/mcp", frame, routingHeaders(frame)).pipe(
   *   Effect.map((exchange) => exchange.status)
   * )
   * Effect.isEffect(program) // => true
   * ```
   */
  (
    url: string,
    body: unknown,
    headers: R.ReadonlyRecord<string, string>
  ): Effect.Effect<McpHttpExchange, HttpClientError.HttpClientError, HttpClient.HttpClient>
} = dual(
  3,
  Effect.fn("McpKit.client.postJsonRpc")(function* (
    url: string,
    body: unknown,
    headers: R.ReadonlyRecord<string, string>
  ): Effect.fn.Return<McpHttpExchange, HttpClientError.HttpClientError, HttpClient.HttpClient> {
    const client = yield* HttpClient.HttpClient
    const response = yield* client.execute(
      HttpClientRequest.post(url).pipe(
        HttpClientRequest.setHeaders({
          ...headers,
          accept: "application/json, text/event-stream",
          "content-type": "application/json"
        }),
        HttpClientRequest.bodyJsonUnsafe(body)
      )
    )
    return yield* readExchange(response)
  })
)

const requestKey = (id: string | number): string => `${typeof id}:${id}`

const isResponse = (message: JsonRpcMessage): message is JsonRpcMessage & { readonly id: string | number } =>
  P.isUndefined(message.method) && (P.isString(message.id) || P.isNumber(message.id))

const ResponseReason = S.TaggedUnion({
  Fail: { error: S.Unknown },
  Die: { defect: S.Unknown }
})

const ResponseExitWire = S.TaggedUnion({
  Success: { value: S.Unknown },
  Failure: { cause: S.Array(ResponseReason) }
})

type ResponseExitWire = typeof ResponseExitWire.Type

const ResponseWire = S.TaggedUnion({
  Exit: { requestId: S.Union([S.String, S.Finite]), exit: ResponseExitWire }
})

const messageExit = (message: JsonRpcMessage): Effect.Effect<ResponseExitWire, S.SchemaError> =>
  O.match(O.fromUndefinedOr(message.error), {
    onNone: (): Effect.Effect<ResponseExitWire, S.SchemaError> =>
      Effect.succeed(ResponseExitWire.cases.Success.make({ value: message.result })),
    onSome: (error) =>
      S.encodeEffect(JsonRpcError)(error).pipe(
        Effect.map((encoded) =>
          ResponseExitWire.cases.Failure.make({ cause: [ResponseReason.cases.Fail.make({ error: encoded })] })
        )
      )
  })

const responseExit = (answer: {
  readonly requestId: string | number
  readonly response: O.Option<JsonRpcMessage>
  readonly missing: string
}): Effect.Effect<RpcMessage.ResponseExitEncoded, S.SchemaError> =>
  O.match(answer.response, {
    onNone: (): Effect.Effect<ResponseExitWire, S.SchemaError> =>
      Effect.succeed(
        ResponseExitWire.cases.Failure.make({ cause: [ResponseReason.cases.Die.make({ defect: answer.missing })] })
      ),
    onSome: messageExit
  }).pipe(Effect.map((exit) => ResponseWire.cases.Exit.make({ requestId: answer.requestId, exit })))

const codecFor = RpcSerialization.json.codecFor

/**
 * Options of the streamable HTTP client protocol layer.
 *
 * **Details**
 *
 * The endpoint URL, the client identity (defaults to
 * `McpClientOptions.make({})`), and extra headers sent on every POST (for
 * example `origin` or `authorization`).
 *
 * **Example** (Options for a local endpoint)
 *
 * ```ts
 * import { McpHttpProtocolOptions } from "@beep/mcp-kit/client"
 *
 * McpHttpProtocolOptions.make({ url: "http://localhost/mcp" }).url // => "http://localhost/mcp"
 * ```
 *
 * @see {@link McpHttpProtocolOptions.Encoded} for fields such as `url` and `client`
 * @see {@link McpClientOptions} for the options shared with other transports
 * @category models
 */
export class McpHttpProtocolOptions extends S.Opaque<McpHttpProtocolOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    url: S.String.pipe(S.annotateKey({ description: "Streamable HTTP endpoint the requests are posted to." })),
    client: McpClientOptions.pipe(
      S.withConstructorDefault(Effect.sync(() => McpClientOptions.make({}))),
      S.annotateKey({
        description: "Identity presented on every request; defaults to McpClientOptions.make({})."
      })
    ),
    headers: S.Record(S.String, S.String).pipe(
      S.annotateKey({
        description: "Extra headers on every POST, for example origin or authorization."
      }),
      S.optionalKey
    )
  }).pipe(
    $I.annotate("McpHttpProtocolOptions", { description: "Options of the streamable HTTP client protocol layer." })
  )
) {}

export declare namespace McpHttpProtocolOptions {
  /**
   * Encoded representation of {@link McpHttpProtocolOptions}.
   *
   * @see {@link McpHttpProtocolOptions} for the schema that checks fields such as `url` and `client`
   * @category models
   */
  export interface Encoded {
    readonly url: string
    readonly client: McpClientOptions.Encoded
    readonly headers?: { readonly [key: string]: string }
  }
}

/**
 * Client metadata its schemas cannot encode.
 *
 * **Details**
 *
 * A defect of the protocol layer.
 *
 * @see {@link McpClientMetadataUnencodable.Encoded} for the `_tag` field
 * @category errors
 */
export class McpClientMetadataUnencodable extends S.TaggedError<
  McpClientMetadataUnencodable,
  { readonly brand: unique symbol }
>($I.id("McpClientMetadataUnencodable"))(
  "McpClientMetadataUnencodable",
  {},
  {
    description: "Client metadata its schemas cannot encode."
  }
) {}

export declare namespace McpClientMetadataUnencodable {
  /**
   * Encoded representation of {@link McpClientMetadataUnencodable}.
   *
   * @see {@link McpClientMetadataUnencodable} for the schema that checks the `_tag` field
   * @category models
   */
  export interface Encoded {
    readonly _tag: "McpClientMetadataUnencodable"
  }
}

/**
 * A request the transport could not deliver or answer.
 *
 * **Details**
 *
 * A defect of the protocol layer.
 *
 * @see {@link McpTransportFailed.Encoded} for fields such as `_tag` and `requestId`
 * @category errors
 */
export class McpTransportFailed extends S.TaggedError<McpTransportFailed, { readonly brand: unique symbol }>(
  $I.id("McpTransportFailed")
)(
  "McpTransportFailed",
  {
    requestId: S.Union([S.String, S.Finite]),
    cause: S.Unknown
  },
  {
    description: "A request the transport could not deliver or answer."
  }
) {}

export declare namespace McpTransportFailed {
  /**
   * Encoded representation of {@link McpTransportFailed}.
   *
   * @see {@link McpTransportFailed} for the schema that checks fields such as `_tag` and `requestId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "McpTransportFailed"
    readonly requestId: string | number
    readonly cause: unknown
  }
}

const metadataFor = (client: McpClientOptions): Effect.Effect<JsonObject> =>
  requestMetadata(client).pipe(Effect.catch(() => Effect.die(McpClientMetadataUnencodable.make({}))))

const cancelledFrame = (cancel: {
  readonly requestId: string | number
  readonly metadata: JsonObject
}): JsonRpcMessage =>
  JsonRpcMessage.make({
    method: "notifications/cancelled",
    params: withRequestMetadata({ requestId: cancel.requestId }, cancel.metadata)
  })

const requestFrame = (frame: {
  readonly request: RpcMessage.RequestEncoded
  readonly metadata: JsonObject
}): JsonRpcMessage =>
  JsonRpcMessage.make({
    id: frame.request.id,
    method: frame.request.tag,
    params: withRequestMetadata(frame.request.payload, frame.metadata)
  })

const makeHttpProtocol = Effect.fnUntraced(function* (
  options: McpHttpProtocolOptions
): Effect.fn.Return<RpcClient.Protocol["Service"], never, HttpClient.HttpClient> {
  const httpClient = yield* HttpClient.HttpClient
  const metadata = yield* metadataFor(options.client)
  const post = (message: JsonRpcMessage) =>
    postJsonRpc(options.url, message, { ...options.headers, ...routingHeaders(message) }).pipe(
      Effect.provideService(HttpClient.HttpClient, httpClient)
    )
  return yield* RpcClient.Protocol.make((writeResponse) => {
    const answer = ({
      clientId,
      request
    }: {
      readonly clientId: number
      readonly request: RpcMessage.RequestEncoded
    }): Effect.Effect<void> =>
      post(requestFrame({ request, metadata })).pipe(
        Effect.flatMap((exchange) =>
          responseExit({
            requestId: request.id,
            response: A.findFirst(
              exchange.messages,
              (candidate) => isResponse(candidate) && candidate.id === request.id
            ),
            missing: `MCP HTTP ${exchange.status}: no response for request ${String(request.id)}`
          })
        ),
        Effect.flatMap((exit) => writeResponse(clientId, exit)),
        Effect.catch((cause) => Effect.die(McpTransportFailed.make({ requestId: request.id, cause })))
      )
    const send: RpcClient.Protocol["Service"]["send"] = (clientId, message) =>
      Match.value(message).pipe(
        Match.tag("Request", (request) => answer({ clientId, request })),
        Match.tag("Interrupt", (interrupt) =>
          post(cancelledFrame({ requestId: interrupt.requestId, metadata })).pipe(
            Effect.ignore({
              log: "Debug",
              message: "The host did not take the cancellation of an interrupted request."
            })
          )
        ),
        Match.orElse(() => Effect.void)
      )
    return Effect.succeed({ send, supportsAck: false, supportsTransferables: false, codecFor })
  })
})

/**
 * `RpcClient.Protocol` over streamable HTTP for a stateless host: every
 * request is one POST carrying the `_meta` keys and routing headers, and the
 * response body (JSON or event stream) is decoded to the request's exit.
 *
 * **Gotchas**
 *
 * The routing headers always describe the frame being sent: they are applied
 * after `options.headers`, so a caller header can never shadow them.
 *
 * **Example** (Build an HTTP client layer)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 *
 * import { layerProtocolHttp, McpHttpProtocolOptions } from "@beep/mcp-kit/client"
 *
 * Layer.isLayer(layerProtocolHttp(McpHttpProtocolOptions.make({ url: "http://localhost/mcp" }))) // => true
 * ```
 *
 * @category layers
 */
export const layerProtocolHttp = (
  options: McpHttpProtocolOptions
): Layer.Layer<RpcClient.Protocol, never, HttpClient.HttpClient> =>
  Layer.effect(RpcClient.Protocol)(makeHttpProtocol(options))

/**
 * Newline-delimited JSON transport: one JSON-RPC message per line in each
 * direction, which is what a stdio host speaks.
 *
 * **Example** (Describe an in-memory transport)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Stream from "effect/Stream"
 *
 * import type { McpNdjsonTransport } from "@beep/mcp-kit/client"
 *
 * const transport: McpNdjsonTransport = { write: () => Effect.void, lines: Stream.empty }
 * typeof transport.write // => "function"
 * ```
 *
 * @category models
 */
export interface McpNdjsonTransport {
  /**
   * Identity presented on every request; defaults to `McpClientOptions.make({})`.
   */
  readonly client?: McpClientOptions | undefined
  /**
   * Lines the host emits, already split and without newlines.
   */
  readonly lines: Stream.Stream<string>
  /**
   * Writes one line (without its trailing newline) toward the host.
   */
  readonly write: (line: string) => Effect.Effect<void>
}

/**
 * Splits a byte stream into UTF-8 lines, the inverse of the host's compact
 * one-message-per-line framing; bytes of one message may arrive in several
 * chunks.
 *
 * **Example** (Split chunked bytes)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Stream from "effect/Stream"
 *
 * import { decodeLines } from "@beep/mcp-kit/client"
 *
 * const encoder = new TextEncoder()
 * const lines = decodeLines(Stream.make(encoder.encode('{"a":'), encoder.encode("1}\n")))
 * Effect.runSync(lines.pipe(Stream.runCollect)) // => ['{"a":1}']
 * ```
 *
 * @category converting
 */
export const decodeLines = <E, R>(bytes: Stream.Stream<Uint8Array, E, R>): Stream.Stream<string, E, R> =>
  bytes.pipe(Stream.decodeText(), Stream.splitLines)

type PendingResponses = MutableHashMap.MutableHashMap<string, Deferred.Deferred<JsonRpcMessage>>

const settlePending = Effect.fnUntraced(function* (settle: {
  readonly pending: PendingResponses
  readonly message: JsonRpcMessage & { readonly id: string | number }
}): Effect.fn.Return<void> {
  const key = requestKey(settle.message.id)
  const waiter = MutableHashMap.get(settle.pending, key)
  MutableHashMap.remove(settle.pending, key)
  yield* O.match(waiter, {
    onNone: () => Effect.void,
    onSome: (deferred) => Deferred.succeed(deferred, settle.message).pipe(Effect.asVoid)
  })
})

const routeLine = (pending: PendingResponses) =>
  Effect.fnUntraced(function* (line: string): Effect.fn.Return<void> {
    if (blankText.test(line)) {
      return
    }
    const message = yield* Effect.option(JsonRpcMessageFromLine.decodeEffect(line))
    yield* message.pipe(
      O.filter(isResponse),
      O.match({
        onNone: () => Effect.void,
        onSome: (response) => settlePending({ pending, message: response })
      })
    )
  })

const clientOf = (transport: McpNdjsonTransport): McpClientOptions =>
  P.isUndefined(transport.client) ? McpClientOptions.make({}) : transport.client

const makeNdjsonProtocol = Effect.fnUntraced(function* (
  transport: McpNdjsonTransport
): Effect.fn.Return<RpcClient.Protocol["Service"], never, Scope.Scope> {
  const metadata = yield* metadataFor(clientOf(transport))
  const pending: PendingResponses = MutableHashMap.empty()
  yield* transport.lines.pipe(Stream.runForEach(routeLine(pending)), Effect.forkScoped)
  const writeMessage = (message: JsonRpcMessage): Effect.Effect<void> =>
    JsonRpcMessageFromLine.encodeEffect(message).pipe(
      Effect.catch(() => Effect.die(McpClientMetadataUnencodable.make({}))),
      Effect.flatMap(transport.write)
    )
  return yield* RpcClient.Protocol.make((writeResponse) => {
    const exchange = Effect.fnUntraced(function* ({
      clientId,
      request
    }: {
      readonly clientId: number
      readonly request: RpcMessage.RequestEncoded
    }): Effect.fn.Return<void> {
      const waiter = yield* Deferred.make<JsonRpcMessage>()
      MutableHashMap.set(pending, requestKey(request.id), waiter)
      yield* writeMessage(requestFrame({ request, metadata }))
      const response = yield* Deferred.await(waiter)
      const exit = yield* responseExit({ requestId: request.id, response: O.some(response), missing: "" }).pipe(
        Effect.catch((cause) => Effect.die(McpTransportFailed.make({ requestId: request.id, cause })))
      )
      yield* writeResponse(clientId, exit)
    })
    const cancel = (requestId: string | number): Effect.Effect<void> => {
      const key = requestKey(requestId)
      const waiter = MutableHashMap.get(pending, key)
      MutableHashMap.remove(pending, key)
      return O.match(waiter, { onNone: () => Effect.void, onSome: Deferred.interrupt }).pipe(
        Effect.andThen(writeMessage(cancelledFrame({ requestId, metadata })))
      )
    }
    const send: RpcClient.Protocol["Service"]["send"] = (clientId, message) =>
      Match.value(message).pipe(
        Match.tag("Request", (request) =>
          exchange({ clientId, request }).pipe(
            Effect.ensuring(Effect.sync(() => MutableHashMap.remove(pending, requestKey(request.id))))
          )
        ),
        Match.tag("Interrupt", (interrupt) => cancel(interrupt.requestId)),
        Match.orElse(() => Effect.void)
      )
    return Effect.succeed({ send, supportsAck: false, supportsTransferables: false, codecFor })
  })
})

/**
 * `RpcClient.Protocol` over newline-delimited JSON: each request is written
 * as one line carrying the `_meta` keys, and responses are matched back by
 * id from the host's lines. Server notifications on the stream are dropped.
 *
 * **Details**
 *
 * An interrupted call releases its pending entry before the cancellation is
 * written, so it settles even when the host never acknowledges the
 * cancellation.
 *
 * **Example** (Build an NDJSON client layer)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import * as Stream from "effect/Stream"
 *
 * import { layerProtocolNdjson } from "@beep/mcp-kit/client"
 *
 * Layer.isLayer(layerProtocolNdjson({ write: () => Effect.void, lines: Stream.empty })) // => true
 * ```
 *
 * @category layers
 */
export const layerProtocolNdjson = (transport: McpNdjsonTransport): Layer.Layer<RpcClient.Protocol> =>
  Layer.effect(RpcClient.Protocol)(makeNdjsonProtocol(transport))

/**
 * Typed request client over {@link McpClientRpcs}.
 *
 * **Example** (Type a connection's client)
 *
 * ```ts
 * import type { McpRpcClient } from "@beep/mcp-kit/client"
 *
 * const callOf = (client: McpRpcClient) => client["tools/call"]
 * typeof callOf // => "function"
 * ```
 *
 * @category models
 */
export type McpRpcClient = RpcClient.RpcClient<RpcGroup.Rpcs<typeof McpClientRpcs>, RpcClientError.RpcClientError>

/**
 * A connected kit client: the typed RPC client plus the `server/discover`
 * result that opened the conversation.
 *
 * **Example** (Type a connection)
 *
 * ```ts
 * import type { McpClientConnection } from "@beep/mcp-kit/client"
 *
 * const versions = (connection: McpClientConnection) => connection.discovery.supportedVersions
 * typeof versions // => "function"
 * ```
 *
 * @category models
 */
export interface McpClientConnection {
  /**
   * What the host advertised in reply to `server/discover`.
   */
  readonly discovery: McpDiscoverResult
  /**
   * Typed request client over {@link McpClientRpcs}.
   */
  readonly rpc: McpRpcClient
}

/**
 * Builds the typed client under the ambient `RpcClient.Protocol` and sends
 * `server/discover` first — the stateless revision's opening message, in
 * place of `initialize`.
 *
 * **Gotchas**
 *
 * The returned `rpc` client is only as alive as the `RpcClient.Protocol` it
 * was built under. Keep the protocol layer's scope open for as long as you
 * hold the connection (`Layer.build` in a scope you control), as below: the
 * layer owns the response router, so a scope that closes with `connect`
 * would drop every later call's response.
 *
 * **Example** (Connect over HTTP and call a tool)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as FetchHttpClient from "effect/http/FetchHttpClient"
 * import * as Layer from "effect/Layer"
 *
 * import { connect, layerProtocolHttp, McpHttpProtocolOptions } from "@beep/mcp-kit/client"
 *
 * const protocolLayer = layerProtocolHttp(McpHttpProtocolOptions.make({ url: "http://localhost/mcp" })).pipe(
 *   Layer.provide(FetchHttpClient.layer)
 * )
 * const program = Layer.build(protocolLayer).pipe(
 *   Effect.flatMap((protocol) => connect.pipe(Effect.provideContext(protocol))),
 *   Effect.flatMap(({ rpc }) => rpc["tools/call"]({ name: "echo", arguments: { text: "hi" } })),
 *   Effect.scoped
 * )
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category constructors
 */
export const connect: Effect.Effect<
  McpClientConnection,
  McpSchema.McpError | RpcClientError.RpcClientError,
  RpcClient.Protocol | Scope.Scope
> = RpcClient.make(McpClientRpcs).pipe(
  Effect.flatMap((rpc) => rpc["server/discover"]().pipe(Effect.map((discovery) => ({ rpc, discovery }))))
)

/**
 * Error type of the HTTP primitive, re-exported for callers that map it.
 *
 * **Example** (Type an HTTP failure handler)
 *
 * ```ts
 * import type { McpHttpError } from "@beep/mcp-kit/client"
 *
 * const reasonOf = (error: McpHttpError) => error.reason
 * typeof reasonOf // => "function"
 * ```
 *
 * @category models
 */
export type McpHttpError = HttpClientError.HttpClientError
