/**
 * Conformance runner for MCP `2026-07-28` hosts built on the kit, a test-only
 * surface.
 *
 * **Details**
 *
 * It covers the host-relevant arms of Effect's own McpServer conformance
 * suite (base protocol, transports, tools, prompts), driven through
 * `@beep/mcp-kit/client` over streamable HTTP and over newline-delimited
 * stdio. It takes a host's registration layer and proves the host answers the
 * revision's lifecycle, framing, routing and tool semantics.
 *
 * **Gotchas**
 *
 * On stdio a legacy `initialize` is answered with `-32022` but without
 * `data.supported`; the runner asserts the code only.
 *
 * @packageDocumentation
 */

import type { Vitest } from "@effect/vitest"
import { assert, it as defaultIt, describe } from "@effect/vitest"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Context from "effect/Context"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Queue from "effect/Queue"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Sink from "effect/Sink"
import * as Stdio from "effect/Stdio"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as McpSchema from "effect/ai/McpSchema"
import * as McpServer from "effect/ai/McpServer"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as HttpRouter from "effect/http/HttpRouter"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import { MCP_PROTOCOL_VERSION, statelessMcpProtocols } from "../Version.data.ts"
import type { McpClientConnection, McpHttpExchange } from "../client.ts"
import {
  CLIENT_CAPABILITIES_META_KEY,
  CLIENT_INFO_META_KEY,
  JsonRpcMessage,
  JsonRpcMessageFromLine,
  MCP_PROTOCOL_VERSION_HEADER,
  McpClientOptions,
  McpHttpProtocolOptions,
  PROTOCOL_VERSION_META_KEY,
  UNSUPPORTED_PROTOCOL_VERSION_ERROR_CODE,
  connect,
  decodeLines,
  layerProtocolHttp,
  layerProtocolNdjson,
  postJsonRpc,
  requestMetadata,
  routingHeaders,
  withRequestMetadata
} from "../client.ts"
import { $I } from "../internal/identity.ts"

/**
 * A step of the conformance harness that failed.
 *
 * **Details**
 *
 * A defect of the harness, not of the host under test.
 *
 * @see {@link ConformanceHarnessFailed.Encoded} for fields such as `_tag` and `step`
 * @category errors
 */
export class ConformanceHarnessFailed extends S.TaggedError<
  ConformanceHarnessFailed,
  { readonly brand: unique symbol }
>($I.id("ConformanceHarnessFailed"))(
  "ConformanceHarnessFailed",
  {
    step: S.String,
    cause: S.Unknown
  },
  {
    description: "A step of the conformance harness that failed."
  }
) {}

export declare namespace ConformanceHarnessFailed {
  /**
   * Encoded representation of {@link ConformanceHarnessFailed}.
   *
   * @see {@link ConformanceHarnessFailed} for the schema that checks fields such as `_tag` and `step`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ConformanceHarnessFailed"
    readonly step: string
    readonly cause: unknown
  }
}

const dieAs =
  (step: string) =>
  (cause: unknown): Effect.Effect<never> =>
    Effect.die(ConformanceHarnessFailed.make({ step, cause }))

/**
 * What the runner needs to know about a host.
 *
 * **Details**
 *
 * Its identity, its registration layer (toolkits, prompts, resources:
 * everything but the transport), one tool it can call with valid and with
 * invalid arguments, and optionally one prompt whose title it advertises.
 *
 * **Example** (Describe a host)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 *
 * import type { ConformanceHost } from "@beep/mcp-kit/test/ConformanceTestKit"
 *
 * const host: ConformanceHost<never> = {
 *   name: "fixture",
 *   version: "0.0.0",
 *   registrations: Layer.empty,
 *   tool: { name: "echo", arguments: { text: "hi" }, invalidArguments: { text: 1 } }
 * }
 * host.tool.name // => "echo"
 * ```
 *
 * @category models
 */
export interface ConformanceHost<E> {
  /**
   * Instructions the host advertises on discovery.
   */
  readonly instructions?: string | undefined
  /**
   * Implementation name the host reports.
   */
  readonly name: string
  /**
   * One prompt whose title the host advertises, when it serves prompts.
   */
  readonly prompt?:
    | {
        readonly name: string
        readonly title: string
        readonly arguments?: R.ReadonlyRecord<string, string> | undefined
      }
    | undefined
  /**
   * Everything the host registers on the server, without the transport.
   */
  readonly registrations: Layer.Layer<never, E, McpServer.McpServer>
  /**
   * The tester of an enclosing layer, so both arms acquire its fixture.
   */
  readonly tester?: Vitest.MethodsNonLive | undefined
  /**
   * One tool with valid and invalid arguments.
   */
  readonly tool: {
    readonly name: string
    readonly arguments: R.ReadonlyRecord<string, unknown>
    readonly invalidArguments: R.ReadonlyRecord<string, unknown>
  }
  /**
   * Implementation version the host reports.
   */
  readonly version: string
}

const MCP_URL = "http://localhost/mcp"

/**
 * The HTTP harness's members.
 *
 * **Example** (Read the harness URL)
 *
 * ```ts
 * import type { ConformanceHttpShape } from "@beep/mcp-kit/test/ConformanceTestKit"
 *
 * const urlOf = (http: ConformanceHttpShape) => http.url
 * typeof urlOf // => "function"
 * ```
 *
 * @category services
 */
export interface ConformanceHttpShape {
  /**
   * Client that calls the host in-process.
   */
  readonly httpClient: HttpClient.HttpClient
  /**
   * Posts a hand-built frame with the given headers.
   */
  readonly post: {
    /**
     * Data-last: fix the headers, then post a frame.
     *
     * **Example** (Post frames with one set of headers)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import type { JsonRpcMessage } from "@beep/mcp-kit/client"
     * import type { ConformanceHttpShape } from "@beep/mcp-kit/test/ConformanceTestKit"
     *
     * const send = (http: ConformanceHttpShape, frame: JsonRpcMessage) =>
     *   Effect.succeed(frame).pipe(Effect.flatMap(http.post({ accept: "application/json" })))
     * typeof send // => "function"
     * ```
     */
    (headers: R.ReadonlyRecord<string, string>): (self: JsonRpcMessage) => Effect.Effect<McpHttpExchange>
    /**
     * Data-first: the frame and its headers.
     *
     * **Example** (Post one frame)
     *
     * ```ts
     * import type { JsonRpcMessage } from "@beep/mcp-kit/client"
     * import type { ConformanceHttpShape } from "@beep/mcp-kit/test/ConformanceTestKit"
     *
     * const send = (http: ConformanceHttpShape, frame: JsonRpcMessage) =>
     *   http.post(frame, { accept: "application/json" })
     * typeof send // => "function"
     * ```
     */
    (self: JsonRpcMessage, headers: R.ReadonlyRecord<string, string>): Effect.Effect<McpHttpExchange>
  }
  /**
   * Endpoint the host answers on.
   */
  readonly url: string
}

/**
 * Streamable HTTP harness around a host.
 *
 * **Details**
 *
 * A web handler built from `McpServer.layerHttp`, an `HttpClient` that calls
 * it in-process, and the raw `post` primitive for hand-built frames.
 *
 * @category services
 */
export class ConformanceHttp extends Context.Service<ConformanceHttp, ConformanceHttpShape>()(
  $I.id("ConformanceHttp")
) {}

const makeConformanceHttp = Effect.fnUntraced(function* <E>(
  host: ConformanceHost<E>
): Effect.fn.Return<ConformanceHttpShape, never, Scope.Scope> {
  const app = host.registrations.pipe(
    Layer.provideMerge(
      McpServer.layerHttp({
        name: host.name,
        version: host.version,
        instructions: host.instructions,
        path: "/mcp",
        protocols: statelessMcpProtocols
      })
    )
  )
  const { dispose, handler } = HttpRouter.toWebHandler(app, { disableLogger: true })
  yield* Effect.addFinalizer(() => Effect.promise(() => dispose()))
  const httpClient = HttpClient.make((request) =>
    HttpClientRequest.toWeb(request).pipe(
      Effect.catch(dieAs("convert the request")),
      Effect.flatMap((web) => Effect.promise(() => handler(web))),
      Effect.map((response) => HttpClientResponse.fromWeb(request, response))
    )
  )
  const post: ConformanceHttpShape["post"] = dual(
    2,
    (message: JsonRpcMessage, headers: R.ReadonlyRecord<string, string>): Effect.Effect<McpHttpExchange> =>
      postJsonRpc(MCP_URL, message, headers).pipe(
        Effect.catch(dieAs("post a frame")),
        Effect.provideService(HttpClient.HttpClient, httpClient)
      )
  )
  return { url: MCP_URL, httpClient, post }
})

/**
 * Builds the HTTP harness for a host.
 *
 * **Example** (Build the harness layer)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 *
 * import { layerConformanceHttp } from "@beep/mcp-kit/test/ConformanceTestKit"
 *
 * const harness = layerConformanceHttp({
 *   name: "fixture",
 *   version: "0.0.0",
 *   registrations: Layer.empty,
 *   tool: { name: "echo", arguments: {}, invalidArguments: {} }
 * })
 * Layer.isLayer(harness) // => true
 * ```
 *
 * @category layers
 */
export const layerConformanceHttp = <E>(host: ConformanceHost<E>): Layer.Layer<ConformanceHttp> =>
  Layer.effect(ConformanceHttp)(makeConformanceHttp(host))

const defaultRequestMetadata = requestMetadata(McpClientOptions.make({})).pipe(
  Effect.catch(dieAs("encode the request metadata"))
)

const encodeLineOrDie = (message: JsonRpcMessage): Effect.Effect<string> =>
  JsonRpcMessageFromLine.encodeEffect(message).pipe(Effect.catch(dieAs("encode a line")))

const decodeLineOrDie = (line: string): Effect.Effect<JsonRpcMessage> =>
  JsonRpcMessageFromLine.decodeEffect(line).pipe(Effect.catch(dieAs("decode a line")))

const protocolOptionsFor = (http: {
  readonly url: string
  readonly client: O.Option<McpClientOptions>
}): McpHttpProtocolOptions =>
  O.match(http.client, {
    onNone: () => McpHttpProtocolOptions.make({ url: http.url }),
    onSome: (client) => McpHttpProtocolOptions.make({ url: http.url, client })
  })

/**
 * Connects the kit client to the harness host over HTTP (sends
 * `server/discover` first).
 *
 * **Details**
 *
 * The protocol layer is built into the caller's scope rather than provided,
 * so it outlives `connect` and later calls on the returned client still route.
 *
 * **Example** (Connect inside a harness test)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 *
 * import { connectHttp } from "@beep/mcp-kit/test/ConformanceTestKit"
 *
 * const versions = connectHttp().pipe(Effect.map(({ discovery }) => discovery.supportedVersions))
 * Effect.isEffect(versions) // => true
 * ```
 *
 * @category constructors
 */
export const connectHttp = Effect.fnUntraced(function* (
  options?: McpClientOptions
): Effect.fn.Return<McpClientConnection, never, ConformanceHttp | Scope.Scope> {
  const http = yield* ConformanceHttp
  const protocol = yield* Layer.build(
    layerProtocolHttp(protocolOptionsFor({ url: http.url, client: O.fromUndefinedOr(options) })).pipe(
      Layer.provide(Layer.succeed(HttpClient.HttpClient, http.httpClient))
    )
  )
  return yield* connect.pipe(Effect.provideContext(protocol), Effect.catch(dieAs("connect over HTTP")))
})

/**
 * Raw stdio harness around a host.
 *
 * **Details**
 *
 * Writes reach the host's stdin, its stdout is split into lines, and the
 * server fiber can be awaited for shutdown.
 *
 * **Example** (Close a host's stdin)
 *
 * ```ts
 * import type { StdioHost } from "@beep/mcp-kit/test/ConformanceTestKit"
 *
 * const closeOf = (io: StdioHost) => io.close
 * typeof closeOf // => "function"
 * ```
 *
 * @category models
 */
export interface StdioHost {
  /**
   * Ends the host's stdin.
   */
  readonly close: Effect.Effect<void>
  /**
   * Lines the host wrote to stdout.
   */
  readonly lines: Stream.Stream<string>
  /**
   * Request metadata of a default kit client.
   */
  readonly metadata: R.ReadonlyRecord<string, unknown>
  /**
   * Takes the next stdout line.
   */
  readonly nextLine: Effect.Effect<string>
  /**
   * Takes and decodes the next stdout line.
   */
  readonly nextMessage: Effect.Effect<JsonRpcMessage>
  /**
   * Writes raw bytes or text to the host's stdin.
   */
  readonly sendChunk: (chunk: string | Uint8Array) => Effect.Effect<void>
  /**
   * Writes one framed message to the host's stdin.
   */
  readonly sendMessage: (message: JsonRpcMessage) => Effect.Effect<void>
  /**
   * Waits for the server fiber to end.
   */
  readonly serverExit: Effect.Effect<Exit.Exit<never, unknown>>
}

const encoder = new TextEncoder()

const toBytes = (chunk: string | Uint8Array): Uint8Array => (P.isString(chunk) ? encoder.encode(chunk) : chunk)

/**
 * Runs `use` against a fresh stdio instance of a complete server layer built
 * on `Stdio.layerTest`.
 *
 * **Details**
 *
 * The layer keeps whatever protocol list it was built with, so a host's own
 * production layer can be driven here to prove the versions it really
 * answers. {@link withStdioHost} wraps a host's registrations in the runner's
 * stateless transport instead.
 *
 * `use` runs only once the whole server layer is built. The transport answers
 * as soon as it is up, but registrations may open databases or read bundles
 * while they build, so a slow host never answers "tool not found"; a layer
 * that fails to build dies as a harness defect.
 *
 * **Example** (Drive a server layer)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 *
 * import { withStdioServer } from "@beep/mcp-kit/test/ConformanceTestKit"
 *
 * const program = withStdioServer(Layer.empty)((io) => io.close)
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category programs
 */
export const withStdioServer =
  <E>(server: Layer.Layer<never, E, Stdio.Stdio>) =>
  <A, E2, R>(use: (io: StdioHost) => Effect.Effect<A, E2, R>): Effect.Effect<A, E2, R> =>
    Effect.scoped(
      Effect.gen(function* () {
        const stdin = yield* Queue.unbounded<Uint8Array, Cause.Done>()
        const stdout = yield* Queue.unbounded<string | Uint8Array>()
        const lines = yield* Queue.unbounded<string>()
        const stdioLayer = Stdio.layerTest({
          stdin: Stream.fromQueue(stdin),
          stdout: () => Sink.forEach((chunk) => Queue.offer(stdout, chunk)),
          stderr: () => Sink.drain
        })
        const serverLayer = Layer.provide(server, stdioLayer)
        const serverLayerBuilt = yield* Deferred.make<void>()
        const serverFiber = yield* Layer.build(serverLayer).pipe(
          Effect.tap(() => Deferred.succeed(serverLayerBuilt, undefined)),
          Effect.andThen(Effect.never),
          Effect.scoped,
          Effect.forkScoped
        )
        yield* serverLayerBuilt.pipe(
          Deferred.await,
          Effect.raceFirst(Fiber.join(serverFiber)),
          Effect.catch(dieAs("build the server layer"))
        )
        yield* Stream.fromQueue(stdout).pipe(
          Stream.map(toBytes),
          decodeLines,
          Stream.runForEach((line) => Queue.offer(lines, line)),
          Effect.forkScoped
        )
        const sendChunk = (chunk: string | Uint8Array): Effect.Effect<void> =>
          Effect.asVoid(Queue.offer(stdin, toBytes(chunk)))
        const sendMessage = (message: JsonRpcMessage): Effect.Effect<void> =>
          encodeLineOrDie(message).pipe(Effect.flatMap((line) => sendChunk(`${line}\n`)))
        const metadata = yield* defaultRequestMetadata
        return yield* use({
          sendChunk,
          sendMessage,
          nextLine: Queue.take(lines),
          nextMessage: Queue.take(lines).pipe(Effect.flatMap(decodeLineOrDie)),
          lines: Stream.fromQueue(lines),
          close: Effect.asVoid(Queue.end(stdin)),
          serverExit: Fiber.await(serverFiber),
          metadata
        })
      })
    )

/**
 * Runs `use` against a fresh stdio instance of the host's registrations on the
 * runner's own stateless transport.
 *
 * **Gotchas**
 *
 * The stdio protocol interrupts the fiber that built it when stdin ends, so
 * the transport builds in the harness fiber itself: registrations depend on
 * it, never the reverse.
 *
 * **Example** (Drive a host over stdio)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 *
 * import { withStdioHost } from "@beep/mcp-kit/test/ConformanceTestKit"
 *
 * const program = withStdioHost({
 *   name: "fixture",
 *   version: "0.0.0",
 *   registrations: Layer.empty,
 *   tool: { name: "echo", arguments: {}, invalidArguments: {} }
 * })((io) => io.close)
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category programs
 */
export const withStdioHost = <E>(host: ConformanceHost<E>) =>
  withStdioServer(
    host.registrations.pipe(
      Layer.provideMerge(
        McpServer.layerStdio({
          name: host.name,
          version: host.version,
          instructions: host.instructions,
          protocols: statelessMcpProtocols
        })
      )
    )
  )

/**
 * Connects the kit client to a stdio instance of the host through
 * `layerProtocolNdjson` (sends `server/discover` first).
 *
 * **Details**
 *
 * As in {@link connectHttp}, the protocol layer is built into the caller's
 * scope: the NDJSON router fiber lives in that layer's scope.
 *
 * **Example** (Connect inside a stdio harness)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 *
 * import { connectStdio, withStdioServer } from "@beep/mcp-kit/test/ConformanceTestKit"
 *
 * const program = withStdioServer(Layer.empty)((io) => connectStdio(io).pipe(Effect.scoped))
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category constructors
 */
export const connectStdio = Effect.fnUntraced(function* (
  io: StdioHost
): Effect.fn.Return<McpClientConnection, never, Scope.Scope> {
  const protocol = yield* Layer.build(
    layerProtocolNdjson({
      write: (line) => io.sendChunk(`${line}\n`),
      lines: io.lines
    })
  )
  return yield* connect.pipe(Effect.provideContext(protocol), Effect.catch(dieAs("connect over stdio")))
})

const errorOf = (exchange: McpHttpExchange) =>
  A.head(exchange.messages).pipe(O.flatMap((message) => O.fromUndefinedOr(message.error)))

const assertErrorCode = (check: {
  readonly exchange: McpHttpExchange
  readonly code: number
  readonly status?: number | undefined
  readonly label?: string | undefined
}): void => {
  if (!P.isUndefined(check.status)) {
    assert.strictEqual(check.exchange.status, check.status, check.label)
  }
  assert.deepStrictEqual(errorOf(check.exchange).pipe(O.map((error) => error.code)), O.some(check.code), check.label)
}

const isTextContent = S.is(McpSchema.TextContent)

const firstText = (content: ReadonlyArray<unknown>): string =>
  A.head(content).pipe(O.filter(isTextContent), O.match({ onNone: () => "", onSome: (first) => first.text }))

const legacyInitialize = (id: number): JsonRpcMessage =>
  JsonRpcMessage.make({
    id,
    method: "initialize",
    params: {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "legacy-client", version: "0.0.0" }
    }
  })

const supportedOf = (data: unknown): O.Option<ReadonlyArray<unknown>> =>
  P.hasProperty(data, "supported") && A.isArray(data.supported) ? O.some(data.supported) : O.none()

type ClientCallError = McpSchema.McpError | RpcClientError.RpcClientError

const isStoppedCleanly = (exit: Exit.Exit<never, unknown>): boolean =>
  Exit.match(exit, { onSuccess: () => true, onFailure: Cause.hasInterruptsOnly })

/**
 * Registers the `conformance 2026-07-28` suite for a host.
 *
 * **Details**
 *
 * Pass the enclosing public layer's tester to make both HTTP and stdio arms
 * acquire that fixture before using its registrations. Omitting the tester
 * keeps standalone registration through the default Effect Vitest methods.
 *
 * **Example** (Register under a public fixture scope)
 *
 * ```ts
 * import { it } from "@effect/vitest"
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 *
 * import type { ConformanceHost } from "@beep/mcp-kit/test/ConformanceTestKit"
 * import { conformance2026 } from "@beep/mcp-kit/test/ConformanceTestKit"
 *
 * const registerScopedHost = (host: ConformanceHost<never>) => {
 *   const fixture = Layer.effectDiscard(Effect.addFinalizer(() => Effect.log("Conformance fixture closed")))
 *   it.layer(fixture)((scopedIt) => conformance2026({ ...host, tester: scopedIt }))
 * }
 * typeof registerScopedHost // => "function"
 * ```
 *
 * @category programs
 */
export const conformance2026 = <E>(host: ConformanceHost<E>): void => {
  const it = P.isUndefined(host.tester) ? defaultIt : host.tester
  describe(`conformance 2026-07-28: ${host.name}`, () => {
    it.layer(layerConformanceHttp(host))("over streamable HTTP", (it) => {
      it.effect(
        "discovers the server without initialize or a session",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ConformanceHttp | Scope.Scope> {
          const { discovery } = yield* connectHttp()
          assert.include(discovery.supportedVersions, MCP_PROTOCOL_VERSION)
          assert.isDefined(discovery.capabilities.tools)
          assert.strictEqual(discovery.instructions, host.instructions)
          assert.deepStrictEqual(
            discovery.serverInfo.pipe(O.map((info) => ({ name: info.name, version: info.version }))),
            O.some({ name: host.name, version: host.version })
          )
        })
      )

      it.effect(
        "lists tools with object-rooted input schemas",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ClientCallError, ConformanceHttp | Scope.Scope> {
          const { rpc } = yield* connectHttp()
          const listed = yield* rpc["tools/list"]({})
          assert.include(
            A.map(listed.tools, (tool) => tool.name),
            host.tool.name
          )
          for (const tool of listed.tools) {
            assert.strictEqual(tool.inputSchema.type, "object", `${tool.name} inputSchema root`)
          }
        })
      )

      it.effect(
        "calls a tool and returns a non-error result",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ClientCallError, ConformanceHttp | Scope.Scope> {
          const { rpc } = yield* connectHttp()
          const result = yield* rpc["tools/call"]({ name: host.tool.name, arguments: host.tool.arguments })
          assert.notStrictEqual(result.isError, true)
          assert.isAtLeast(result.content.length, 1)
        })
      )

      it.effect(
        "projects invalid arguments as a tool error and malformed arguments as InvalidParams",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, ClientCallError, ConformanceHttp | Scope.Scope> {
          const { rpc } = yield* connectHttp()
          const result = yield* rpc["tools/call"]({ name: host.tool.name, arguments: host.tool.invalidArguments })
          assert.isTrue(
            result.isError,
            "the 2026-07-28 adapter projects a validation failure as a scrubbed tool error; the kit still classifies it InvalidParams"
          )
          assert.isUndefined(result.structuredContent)
          const text = firstText(result.content)
          assert.include(text, `Invalid parameters for tool '${host.tool.name}'`)
          assert.notMatch(text, /AiError|ToolParameterValidationError|Toolkit/u)

          const http = yield* ConformanceHttp
          const metadata = yield* defaultRequestMetadata
          const malformed = JsonRpcMessage.make({
            id: 11,
            method: "tools/call",
            params: withRequestMetadata({ name: host.tool.name, arguments: "invalid" }, metadata)
          })
          const exchange = yield* http.post(malformed, routingHeaders(malformed))
          assertErrorCode({ exchange, code: McpSchema.INVALID_PARAMS_ERROR_CODE })
        })
      )

      it.effect(
        "answers a legacy initialize with a 400 header mismatch",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ConformanceHttp> {
          const http = yield* ConformanceHttp
          const exchange = yield* http.post(legacyInitialize(1), {})
          assertErrorCode({ exchange, code: McpSchema.HEADER_MISMATCH_ERROR_CODE, status: 400 })
        })
      )

      it.effect(
        "answers a 2026-framed initialize and ping with method not found",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ConformanceHttp> {
          const http = yield* ConformanceHttp
          const metadata = yield* defaultRequestMetadata
          yield* Effect.forEach(
            ["initialize", "ping"],
            (method) => {
              const message = JsonRpcMessage.make({ id: 2, method, params: withRequestMetadata({}, metadata) })
              return http
                .post(message, routingHeaders(message))
                .pipe(
                  Effect.map((exchange) =>
                    assertErrorCode({ exchange, code: McpSchema.METHOD_NOT_FOUND_ERROR_CODE, label: method })
                  )
                )
            },
            { concurrency: 1, discard: true }
          )
        })
      )

      it.effect(
        "rejects a POST missing request metadata with 400",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ConformanceHttp> {
          const http = yield* ConformanceHttp
          const metadata = yield* defaultRequestMetadata
          const withoutMeta = JsonRpcMessage.make({ id: 3, method: "tools/list", params: {} })
          const missingCapabilities = JsonRpcMessage.make({
            id: 4,
            method: "tools/list",
            params: {
              _meta: {
                [PROTOCOL_VERSION_META_KEY]: MCP_PROTOCOL_VERSION,
                [CLIENT_INFO_META_KEY]: metadata[CLIENT_INFO_META_KEY]
              }
            }
          })
          const missingVersion = JsonRpcMessage.make({
            id: 5,
            method: "tools/list",
            params: { _meta: R.singleton(CLIENT_CAPABILITIES_META_KEY, {}) }
          })
          yield* Effect.forEach(
            [withoutMeta, missingCapabilities, missingVersion],
            (message) =>
              http.post(message, routingHeaders(message)).pipe(
                Effect.map((exchange) =>
                  assertErrorCode({
                    exchange,
                    code: McpSchema.INVALID_PARAMS_ERROR_CODE,
                    status: 400,
                    label: String(message.id)
                  })
                )
              ),
            { concurrency: 1, discard: true }
          )
        })
      )

      it.effect(
        "rejects an unsupported protocol version with -32022 and the supported list",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ConformanceHttp> {
          const http = yield* ConformanceHttp
          const metadata = yield* defaultRequestMetadata
          const message = JsonRpcMessage.make({
            id: 6,
            method: "tools/list",
            params: withRequestMetadata({}, R.set(metadata, PROTOCOL_VERSION_META_KEY, "2025-11-25"))
          })
          const exchange = yield* http.post(
            message,
            R.set(routingHeaders(message), MCP_PROTOCOL_VERSION_HEADER, "2025-11-25")
          )
          assert.strictEqual(exchange.status, 400)
          const error = errorOf(exchange)
          assert.deepStrictEqual(
            error.pipe(O.map((value) => value.code)),
            O.some(UNSUPPORTED_PROTOCOL_VERSION_ERROR_CODE)
          )
          assert.deepStrictEqual(
            error.pipe(O.flatMap((value) => supportedOf(value.data))),
            O.some([MCP_PROTOCOL_VERSION])
          )
        })
      )

      it.effect(
        "rejects a method header that does not match the request",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ConformanceHttp> {
          const http = yield* ConformanceHttp
          const metadata = yield* defaultRequestMetadata
          const message = JsonRpcMessage.make({
            id: 7,
            method: "tools/list",
            params: withRequestMetadata({}, metadata)
          })
          const exchange = yield* http.post(message, {
            ...routingHeaders(JsonRpcMessage.make({ id: 7, method: "prompts/list", params: message.params }))
          })
          assertErrorCode({ exchange, code: McpSchema.HEADER_MISMATCH_ERROR_CODE, status: 400 })
        })
      )

      if (!P.isUndefined(host.prompt)) {
        const prompt = host.prompt
        it.effect(
          "advertises prompt titles and serves prompts/get",
          Effect.fnUntraced(function* (): Effect.fn.Return<void, ClientCallError, ConformanceHttp | Scope.Scope> {
            const { rpc } = yield* connectHttp()
            const listed = yield* rpc["prompts/list"]({})
            const entry = A.findFirst(listed.prompts, (candidate) => candidate.name === prompt.name)
            assert.deepStrictEqual(entry.pipe(O.map((candidate) => candidate.title)), O.some(prompt.title))
            const served = yield* rpc["prompts/get"]({
              name: prompt.name,
              arguments: P.isUndefined(prompt.arguments) ? {} : prompt.arguments
            })
            assert.isAtLeast(served.messages.length, 1)
          })
        )
      }
    })

    describe("over newline-delimited stdio", () => {
      it.effect("sends server/discover then tools/call over stdio", () =>
        withStdioHost(host)(
          Effect.fnUntraced(function* (io: StdioHost): Effect.fn.Return<void, ClientCallError, Scope.Scope> {
            const { discovery, rpc } = yield* connectStdio(io)
            assert.include(discovery.supportedVersions, MCP_PROTOCOL_VERSION)
            const result = yield* rpc["tools/call"]({ name: host.tool.name, arguments: host.tool.arguments })
            assert.notStrictEqual(result.isError, true)
          })
        ).pipe(Effect.scoped)
      )

      it.effect("answers a legacy initialize with -32022 over stdio", () =>
        withStdioHost(host)(
          Effect.fnUntraced(function* (io: StdioHost): Effect.fn.Return<void> {
            yield* io.sendMessage(legacyInitialize(1))
            const response = yield* io.nextMessage
            assert.strictEqual(response.id, 1)
            assert.deepStrictEqual(
              O.fromUndefinedOr(response.error).pipe(O.map((error) => error.code)),
              O.some(UNSUPPORTED_PROTOCOL_VERSION_ERROR_CODE)
            )
          })
        )
      )

      it.effect("reconstructs a request whose bytes arrive in separate chunks", () =>
        withStdioHost(host)(
          Effect.fnUntraced(function* (io: StdioHost): Effect.fn.Return<void> {
            const frame = yield* encodeLineOrDie(
              JsonRpcMessage.make({
                id: 8,
                method: "server/discover",
                params: withRequestMetadata({}, io.metadata)
              })
            )
            const bytes = encoder.encode(`${frame}\n`)
            const split = Math.floor(bytes.length / 2)
            yield* io.sendChunk(bytes.subarray(0, split))
            yield* io.sendChunk(bytes.subarray(split))
            const response = yield* io.nextMessage
            assert.strictEqual(response.id, 8)
            assert.isDefined(response.result)
          })
        )
      )

      it.effect("emits one compact JSON-RPC message per line and processes requests independently", () =>
        withStdioHost(host)(
          Effect.fnUntraced(function* (io: StdioHost): Effect.fn.Return<void> {
            yield* io.sendMessage(
              JsonRpcMessage.make({ id: 9, method: "tools/list", params: withRequestMetadata({}, io.metadata) })
            )
            const first = yield* io.nextLine
            const decoded = yield* decodeLineOrDie(first)
            assert.strictEqual(decoded.id, 9)
            assert.isFalse(Str.includes("\n")(first))
            yield* io.sendMessage(
              JsonRpcMessage.make({
                id: 10,
                method: "tools/call",
                params: withRequestMetadata({ name: host.tool.name, arguments: host.tool.arguments }, io.metadata)
              })
            )
            const second = yield* io.nextMessage
            assert.strictEqual(second.id, 10)
            assert.isDefined(second.result)
          })
        )
      )

      it.effect("shuts down when the client closes stdin", () =>
        withStdioHost(host)(
          Effect.fnUntraced(function* (io: StdioHost): Effect.fn.Return<void> {
            yield* io.close
            const exit = yield* io.serverExit
            assert.isTrue(isStoppedCleanly(exit))
          })
        )
      )
    })
  })
}
