/**
 * `@beep/mcp-kit/client`: wire helpers, the event-stream unwrap, and the two
 * protocol layers driven against the fixture host over HTTP and stdio.
 *
 * @packageDocumentation
 */

import { assert, describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Queue from "effect/Queue"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import type * as McpSchema from "effect/ai/McpSchema"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as RpcClient from "effect/rpc/RpcClient"
import type * as RpcClientError from "effect/rpc/RpcClientError"

import {
  CLIENT_CAPABILITIES_META_KEY,
  JsonRpcMessage,
  JsonRpcMessageFromLine,
  MCP_METHOD_HEADER,
  MCP_NAME_HEADER,
  MCP_PROTOCOL_VERSION_HEADER,
  McpClientOptions,
  McpClientRpcs,
  McpHttpProtocolOptions,
  PROTOCOL_VERSION_META_KEY,
  connect,
  decodeHttpMessages,
  layerProtocolHttp,
  layerProtocolNdjson,
  parseServerSentEvents,
  requestMetadata,
  routingHeaders,
  routingName,
  withRequestMetadata
} from "@beep/mcp-kit/client"
import type { StdioHost } from "@beep/mcp-kit/test/ConformanceTestKit"
import {
  ConformanceHttp,
  connectHttp,
  connectStdio,
  layerConformanceHttp,
  withStdioHost
} from "@beep/mcp-kit/test/ConformanceTestKit"
import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../src/internal/identity.ts"
import { fixtureHost } from "./fixtures/FixtureHost.ts"

/**
 * A stub host met a frame it could not read or write: a defect of the stub.
 *
 * @category errors
 */
class StubFrameUnreadable extends S.TaggedError<StubFrameUnreadable, { readonly brand: unique symbol }>(
  $I.id("StubFrameUnreadable")
)(
  "StubFrameUnreadable",
  { cause: S.Unknown },
  { description: "A stub host met a frame it could not read or write." }
) {}

declare namespace StubFrameUnreadable {
  /**
   * Encoded representation of {@link StubFrameUnreadable}.
   *
   * @category models
   */
  export interface Encoded {
    readonly _tag: "StubFrameUnreadable"
    readonly cause: unknown
  }
}

// literal-case: MCP's own method name.
const DiscoverMethod = LiteralKit(["server/discover"])

const encodeFrame = (message: JsonRpcMessage): Effect.Effect<string> =>
  JsonRpcMessageFromLine.encodeEffect(message).pipe(
    Effect.catch((cause) => Effect.die(StubFrameUnreadable.make({ cause })))
  )

const decodeFrame = (line: string): Effect.Effect<JsonRpcMessage> =>
  JsonRpcMessageFromLine.decodeEffect(line).pipe(
    Effect.catch((cause) => Effect.die(StubFrameUnreadable.make({ cause })))
  )

const encodeTypelessFrameBody = (message: JsonRpcMessage): Effect.Effect<Blob> =>
  encodeFrame(message).pipe(Effect.map((frame) => new Blob([frame])))

const sentFrame = (request: HttpClientRequest.HttpClientRequest): Effect.Effect<JsonRpcMessage> =>
  Match.value(request.body).pipe(
    Match.tag("Uint8Array", (body) => decodeFrame(new TextDecoder().decode(body.body))),
    Match.orElse((cause) => Effect.die(StubFrameUnreadable.make({ cause })))
  )

const idOf = (message: JsonRpcMessage): string | number => (P.isNullish(message.id) ? 1 : message.id)

const discovered = (message: JsonRpcMessage): JsonRpcMessage =>
  JsonRpcMessage.make({ id: idOf(message), result: { supportedVersions: ["2026-07-28"], capabilities: {} } })

describe("wire helpers", () => {
  it.effect(
    "builds request metadata from the client options",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const metadata = yield* requestMetadata(McpClientOptions.make({}))
      expect(metadata[PROTOCOL_VERSION_META_KEY]).toBe("2026-07-28")
      expect(metadata[CLIENT_CAPABILITIES_META_KEY]).toEqual({})
    })
  )

  it("merges metadata under _meta and lets caller keys win", () => {
    const params = withRequestMetadata(
      { name: "echo", _meta: R.singleton(PROTOCOL_VERSION_META_KEY, "override") },
      { [PROTOCOL_VERSION_META_KEY]: "2026-07-28", [CLIENT_CAPABILITIES_META_KEY]: {} }
    )
    expect(params).toEqual({
      name: "echo",
      _meta: { [PROTOCOL_VERSION_META_KEY]: "override", [CLIENT_CAPABILITIES_META_KEY]: {} }
    })
    expect(withRequestMetadata("not-an-object", {})).toEqual({ _meta: {} })
  })

  it("derives the routing name per method", () => {
    const message = (request: { readonly method: string; readonly params: unknown }) =>
      JsonRpcMessage.make({ id: 1, method: request.method, params: request.params })
    assertSome(routingName(message({ method: "tools/call", params: { name: "echo" } })), "echo")
    assertSome(routingName(message({ method: "prompts/get", params: { name: "p" } })), "p")
    assertSome(routingName(message({ method: "resources/read", params: { uri: "file:///x" } })), "file:///x")
    assertNone(routingName(message({ method: "tools/list", params: {} })))
    assertNone(routingName(message({ method: "tools/call", params: { name: 1 } })))
  })

  it("mirrors the frame into routing headers, taking the version from _meta", () => {
    const headers = routingHeaders(
      JsonRpcMessage.make({
        id: 1,
        method: "tools/call",
        params: { name: "echo", _meta: R.singleton(PROTOCOL_VERSION_META_KEY, "2027-01-01") }
      })
    )
    expect(headers).toEqual({
      [MCP_PROTOCOL_VERSION_HEADER]: "2027-01-01",
      [MCP_METHOD_HEADER]: "tools/call",
      [MCP_NAME_HEADER]: "echo"
    })
    expect(routingHeaders(JsonRpcMessage.make({ id: 1, method: "tools/list", params: {} }))).toEqual({
      [MCP_PROTOCOL_VERSION_HEADER]: "2026-07-28",
      [MCP_METHOD_HEADER]: "tools/list"
    })
    expect(
      routingHeaders(JsonRpcMessage.make({ id: 1, result: {} })),
      "a response frame has no method to mirror, so only the version travels"
    ).toEqual(R.singleton(MCP_PROTOCOL_VERSION_HEADER, "2026-07-28"))
  })

  it("splits server-sent events into data payloads", () => {
    expect(parseServerSentEvents('data: {"a":1}\r\n\r\nevent: x\ndata:{"b":\ndata: 2}\n\n')).toEqual([
      '{"a":1}',
      '{"b":\n2}'
    ])
  })

  it.effect(
    "decodes JSON and event-stream bodies",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const json = yield* decodeHttpMessages('{"jsonrpc":"2.0","id":1,"result":{}}', "application/json")
      assert.strictEqual(json.length, 1)
      const sse = yield* decodeHttpMessages(
        'data: {"jsonrpc":"2.0","method":"notifications/progress"}\n\ndata: {"jsonrpc":"2.0","id":2,"result":{"ok":true}}\n\n',
        "text/event-stream"
      )
      assert.deepStrictEqual(
        A.map(sse, (message) => message.id),
        [undefined, 2]
      )
      const empty = yield* decodeHttpMessages("", "application/json")
      assert.strictEqual(empty.length, 0)
      const batch = yield* decodeHttpMessages(
        '[{"jsonrpc":"2.0","id":1,"result":{}},{"jsonrpc":"2.0","id":2,"result":{}}]',
        "application/json"
      )
      assert.deepStrictEqual(
        A.map(batch, (message) => message.id),
        [1, 2],
        "a JSON array body is the message list itself, not one message to wrap"
      )
    })
  )
})

const streamedEvents = (frame: JsonRpcMessage): ReadonlyArray<JsonRpcMessage> => [
  JsonRpcMessage.make({ method: "notifications/progress", params: { progressToken: 1, progress: 1 } }),
  DiscoverMethod.is(frame.method)
    ? discovered(frame)
    : JsonRpcMessage.make({
        id: idOf(frame),
        result: { content: [{ type: "text", text: "streamed" }], isError: false }
      })
]

describe("layerProtocolHttp", () => {
  const streamingClient = HttpClient.make(
    Effect.fnUntraced(function* (
      request: HttpClientRequest.HttpClientRequest
    ): Effect.fn.Return<HttpClientResponse.HttpClientResponse> {
      const frame = yield* sentFrame(request)
      const lines = yield* Effect.forEach(streamedEvents(frame), encodeFrame, { concurrency: 1 })
      return HttpClientResponse.fromWeb(
        request,
        new Response(
          A.join(
            A.map(lines, (line) => `data: ${line}\n\n`),
            ""
          ),
          {
            status: 200,
            headers: R.singleton("content-type", "text/event-stream")
          }
        )
      )
    })
  )

  it.effect(
    "unwraps a text/event-stream tools/call response",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const protocol = yield* Layer.build(
        layerProtocolHttp(McpHttpProtocolOptions.make({ url: "http://stub/mcp" })).pipe(
          Layer.provide(Layer.succeed(HttpClient.HttpClient, streamingClient))
        )
      )
      const { rpc } = yield* connect.pipe(Effect.provideContext(protocol))
      const result = yield* rpc["tools/call"]({ name: "echo", arguments: { text: "hi" } })
      assert.notStrictEqual(
        result.isError,
        true,
        "the protocol is built into the test scope, not provided, so it outlives connect"
      )
      assert.deepStrictEqual(
        result.content,
        [{ type: "text", text: "streamed" }],
        "every stub response is an event stream with a notification first, whenever a real host upgrades"
      )
    })
  )

  it.effect(
    "decodes a body with no content-type header and fails the call on a JSON-RPC error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const erroringClient = HttpClient.make(
        Effect.fnUntraced(function* (
          request: HttpClientRequest.HttpClientRequest
        ): Effect.fn.Return<HttpClientResponse.HttpClientResponse> {
          const sent = yield* sentFrame(request)
          const body = DiscoverMethod.is(sent.method)
            ? discovered(sent)
            : JsonRpcMessage.make({ id: idOf(sent), error: { code: -32603, message: "host said no" } })
          const encodedFrameBody = yield* encodeTypelessFrameBody(body)
          return HttpClientResponse.fromWeb(request, new Response(encodedFrameBody, { status: 200 }))
        })
      )
      const protocol = yield* Layer.build(
        layerProtocolHttp(McpHttpProtocolOptions.make({ url: "http://stub/mcp" })).pipe(
          Layer.provide(Layer.succeed(HttpClient.HttpClient, erroringClient))
        )
      )
      const { rpc } = yield* connect.pipe(Effect.provideContext(protocol))
      const error = yield* Effect.flip(rpc["tools/list"]({}))
      assert.propertyVal(
        error,
        "code",
        -32603,
        "a typeless body falls back to JSON, and the host error frame is the failure, never an empty success"
      )
      assert.propertyVal(error, "message", "host said no")
    })
  )

  it.effect(
    "dies naming the request when an event stream carries no response for it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const silentClient = HttpClient.make(
        Effect.fnUntraced(function* (
          request: HttpClientRequest.HttpClientRequest
        ): Effect.fn.Return<HttpClientResponse.HttpClientResponse> {
          const sent = yield* sentFrame(request)
          if (DiscoverMethod.is(sent.method)) {
            const discoveredBody = yield* encodeTypelessFrameBody(discovered(sent))
            return HttpClientResponse.fromWeb(request, new Response(discoveredBody, { status: 200 }))
          }
          return HttpClientResponse.fromWeb(
            request,
            new Response(
              'retry: 1000\n\n: keep-alive\n\ndata:\n\ndata: {"jsonrpc":"2.0","method":"notifications/progress"}\n\n',
              { status: 200, headers: R.singleton("content-type", "text/event-stream") }
            )
          )
        })
      )
      const protocol = yield* Layer.build(
        layerProtocolHttp(McpHttpProtocolOptions.make({ url: "http://stub/mcp" })).pipe(
          Layer.provide(Layer.succeed(HttpClient.HttpClient, silentClient))
        )
      )
      const { rpc } = yield* connect.pipe(Effect.provideContext(protocol))
      const exit = yield* Effect.exit(rpc["tools/list"]({}))
      assert.include(
        Exit.match(exit, { onSuccess: () => "", onFailure: (cause) => String(Cause.squash(cause)) }),
        "MCP HTTP 200: no response for request",
        "retry fields, comments and empty data events carry no payload, so the request has no response"
      )
    })
  )

  it.layer(layerConformanceHttp(fixtureHost), { timeout: "5 seconds" })("against the fixture host", (it) => {
    it.effect(
      "discovers with explicit client options, calls a tool, and reads structured content",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, ConformanceHttp | Scope.Scope> {
        const { discovery, rpc } = yield* connectHttp(McpClientOptions.make({}))
        assert.strictEqual(discovery.instructions, fixtureHost.instructions)
        const result = yield* rpc["tools/call"]({ name: "echo", arguments: { text: "round-trip" } })
        assert.deepStrictEqual(result.structuredContent, { echoed: "round-trip" })
      })
    )

    it.effect(
      "rejects a POST missing request metadata with 400",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, never, ConformanceHttp> {
        const http = yield* ConformanceHttp
        const message = JsonRpcMessage.make({ id: 1, method: "tools/list", params: {} })
        const exchange = yield* http.post(message, routingHeaders(message))
        assert.strictEqual(exchange.status, 400)
      })
    )
  })
})

describe("layerProtocolNdjson", () => {
  it.effect("sends server/discover then tools/call over stdio", () =>
    withStdioHost(fixtureHost)(
      Effect.fnUntraced(function* (
        io: StdioHost
      ): Effect.fn.Return<void, McpSchema.McpError | RpcClientError.RpcClientError, Scope.Scope> {
        const { discovery, rpc } = yield* connectStdio(io)
        assert.deepStrictEqual(discovery.supportedVersions, ["2026-07-28"])
        const result = yield* rpc["tools/call"]({ name: "echo", arguments: { text: "stdio" } })
        assert.deepStrictEqual(result.structuredContent, { echoed: "stdio" })
      })
    )
  )

  it.effect(
    "ignores blank, undecodable and unmatched lines while still answering the pending request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const written = yield* Queue.unbounded<string>()
      const incoming = yield* Queue.unbounded<string>()
      const protocol = yield* Layer.build(
        layerProtocolNdjson({
          write: (line) => Effect.asVoid(Queue.offer(written, line)),
          lines: Stream.fromQueue(incoming)
        })
      )
      const rpc = yield* RpcClient.make(McpClientRpcs).pipe(Effect.provideContext(protocol))
      const fiber = yield* Effect.forkScoped(rpc["tools/list"]({}))
      const request = yield* Queue.take(written)
      const requestFrame = yield* decodeFrame(request)
      const id = idOf(requestFrame)

      yield* Queue.offerAll(incoming, [
        "   ",
        "this is not a json-rpc line",
        yield* encodeFrame(JsonRpcMessage.make({ method: "notifications/progress", params: {} })),
        yield* encodeFrame(JsonRpcMessage.make({ id: "unknown-request", result: {} })),
        yield* encodeFrame(JsonRpcMessage.make({ id, result: { tools: [] } }))
      ])

      const result = yield* Fiber.join(fiber)
      assert.deepStrictEqual(
        result.tools,
        [],
        "keep-alive blanks, log noise and foreign responses never settle or corrupt the pending waiter"
      )
    })
  )

  it.effect(
    "releases the pending waiter and sends notifications/cancelled when a request is interrupted",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const written = yield* Queue.unbounded<string>()
      const protocol = yield* Layer.build(
        layerProtocolNdjson({ write: (line) => Effect.asVoid(Queue.offer(written, line)), lines: Stream.never })
      )
      const rpc = yield* RpcClient.make(McpClientRpcs).pipe(Effect.provideContext(protocol))
      const fiber = yield* Effect.forkScoped(rpc["tools/list"]({}))
      const request = yield* Queue.take(written)
      assert.include(request, '"method":"tools/list"')
      yield* Fiber.interrupt(fiber)
      const cancelled = yield* Queue.take(written)
      assert.include(cancelled, '"method":"notifications/cancelled"')
      const answered = yield* Deferred.make<void>()
      const echo = yield* Effect.forkScoped(
        rpc["tools/list"]({}).pipe(Effect.tap(() => Deferred.succeed(answered, undefined)))
      )
      const second = yield* Queue.take(written)
      assert.include(
        second,
        '"method":"tools/list"',
        "the interrupted waiter leaves no residue to shadow the new id, and the router keeps running"
      )
      yield* Fiber.interrupt(echo)
      const done = yield* Deferred.isDone(answered)
      assert.isFalse(done)
    })
  )
})

describe("layerProtocolHttp headers", () => {
  it.effect(
    "keeps the routing mirrors above caller headers and content negotiation fixed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, Scope.Scope> {
      const seen: Array<Headers.Headers> = []
      const recordingClient = HttpClient.make(
        Effect.fnUntraced(function* (
          request: HttpClientRequest.HttpClientRequest
        ): Effect.fn.Return<HttpClientResponse.HttpClientResponse> {
          seen.push(request.headers)
          const sent = yield* sentFrame(request)
          const frame = yield* encodeFrame(discovered(sent))
          return HttpClientResponse.fromWeb(
            request,
            new Response(frame, {
              status: 200,
              headers: R.singleton("content-type", "application/json")
            })
          )
        })
      )
      const protocol = yield* Layer.build(
        layerProtocolHttp(
          McpHttpProtocolOptions.make({
            url: "http://stub/mcp",
            headers: {
              authorization: "Bearer test-token",
              [MCP_METHOD_HEADER]: "tools/call",
              accept: "text/plain"
            }
          })
        ).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, recordingClient)))
      )
      yield* connect.pipe(Effect.provideContext(protocol))
      const header = (name: string): O.Option<string> => A.head(seen).pipe(O.flatMap(Headers.get(name)))
      assertSome(header("authorization"), "Bearer test-token")
      assertSome(header(MCP_METHOD_HEADER), "server/discover")
      assertSome(header(MCP_PROTOCOL_VERSION_HEADER), "2026-07-28")
      assertSome(header("accept"), "application/json, text/event-stream")
    })
  )
})
