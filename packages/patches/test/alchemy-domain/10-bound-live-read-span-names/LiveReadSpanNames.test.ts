/**
 * Without the patch, live reads write caller-supplied tags, keys and invalid trace identifiers into their server spans.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Tracer from "effect/Tracer"
import type * as HttpBody from "effect/http/HttpBody"
import type * as HttpServerError from "effect/http/HttpServerError"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import type * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as RpcMiddleware from "effect/rpc/RpcMiddleware"
import * as Socket from "effect/socket/Socket"

import * as Domain from "@alchemy.run/domain"
import type { ApiServer } from "@alchemy.run/domain/Api"
import type * as Model from "@alchemy.run/domain/Model"
import { vi } from "vitest"

import { UnknownValue } from "@beep/schema/Wire"

class RefusedRead extends S.TaggedError<RefusedRead, { readonly brand: unique symbol }>()("RefusedRead", {}) {}

class Gate extends RpcMiddleware.Service<Gate>()("TraceTest/Gate", { error: RefusedRead }) {}

class Entry extends Domain.View("Entry", {
  from: [],
  key: S.String,
  state: S.String,
  initial: "",
  middleware: [Gate]
}) {}

class TraceModel extends Domain.Model("TraceModel", { aggregates: [], decisions: [], views: [Entry] }) {}

class TraceApi extends Domain.Api("TraceApi", {
  model: TraceModel,
  commands: [],
  views: ["Entry"],
  streams: [],
  queries: []
}) {}

/** One live-read transport span recorded through the model's actual request handler. */
const recordedRead = Effect.fnUntraced(function* (options: {
  readonly server: ApiServer
  readonly read: R.ReadonlyRecord<string, unknown>
  readonly socket: O.Option<Socket.Socket>
}): Effect.fn.Return<
  { readonly response: HttpServerResponse.HttpServerResponse; readonly spans: ReadonlyArray<Tracer.Span> },
  S.SchemaError | HttpServerError.HttpServerError | HttpBody.HttpBodyError,
  Scope.Scope
> {
  const spans: Array<Tracer.Span> = []
  const tracer = Tracer.make({
    span: (options) => {
      const span = new Tracer.NativeSpan(options)
      spans.push(span)
      return span
    }
  })
  const encoded = yield* UnknownValue.FromJson.encodeEffect({ id: "request", ...options.read })
  const url = new URL("https://test.invalid/model/member")
  url.searchParams.set("read", encoded)
  const request = HttpServerRequest.fromWeb(new Request(url, { headers: R.singleton("upgrade", "websocket") }))
  O.match(options.socket, {
    onNone: () => undefined,
    onSome: (socket) => {
      vi.spyOn(request, "upgrade", "get").mockReturnValue(Effect.succeed(socket))
    }
  })
  const response = yield* options.server.fetch.pipe(
    Effect.provideService(HttpServerRequest.HttpServerRequest, request),
    Effect.withSpan("Incoming.request"),
    Effect.provideService(Tracer.Tracer, tracer)
  )
  return { response, spans }
})

const Denied = Layer.succeedContext(Context.make(Gate, () => Effect.fail(RefusedRead.make({}))))

const ModelWithGate = TraceModel.layer(Entry.toLayer(Effect.succeed(() => Effect.void))).pipe(
  Layer.provide(Domain.InMemory),
  Layer.provideMerge(Denied)
)

layer(ModelWithGate)("live read tracing", (it) => {
  it.effect(
    "uses a fixed span name for an undeclared live read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | HttpServerError.HttpServerError | HttpBody.HttpBodyError,
      Gate | Model.Internals | Scope.Scope
    > {
      const server = yield* TraceApi
      const { response, spans } = yield* recordedRead({
        server,
        read: { tag: "private-live-read-label", payload: {} },
        socket: O.none()
      })
      expect(response.status).toBe(400)
      expect(A.map(spans, (span) => span.name)).toEqual(["Incoming.request", "Domain.read unknown"])
    })
  )

  it.effect(
    "keeps the request parent for malformed or zero trace identifiers and preserves valid client sampling",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | HttpServerError.HttpServerError | HttpBody.HttpBodyError,
      Gate | Model.Internals | Scope.Scope
    > {
      const server = yield* TraceApi
      const traceId = "1234567890abcdef1234567890abcdef"
      const spanId = "0123456789abcdef"
      for (const ids of [
        { traceId: "private-trace-text", spanId },
        { traceId, spanId: "private-span-text" },
        { traceId: "00000000000000000000000000000000", spanId },
        { traceId, spanId: "0000000000000000" }
      ]) {
        const { response, spans } = yield* recordedRead({
          server,
          read: { tag: "unknown", payload: {}, ...ids },
          socket: O.none()
        })
        const [incoming, live] = spans
        expect(response.status).toBe(400)
        expect(live?.parent).toEqual(O.fromNullishOr(incoming))
      }
      for (const sampled of [false, true]) {
        const { spans } = yield* recordedRead({
          server,
          read: { tag: "unknown", payload: {}, traceId, spanId, sampled },
          socket: O.none()
        })
        const [, live] = spans
        expect(live?.parent).toEqual(O.some(Tracer.externalSpan({ traceId, spanId, sampled })))
      }
    })
  )

  it.effect(
    "records the declared operation without the requested key and delivers the typed refusal",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      S.SchemaError | HttpServerError.HttpServerError | HttpBody.HttpBodyError,
      Gate | Model.Internals | Scope.Scope
    > {
      const server = yield* TraceApi
      const frames: Array<Uint8Array | string | Socket.CloseEvent> = []
      const socket = Socket.make({
        reader: Effect.never,
        writer: Effect.succeed({
          write: (frame) =>
            Effect.sync(() => {
              frames.push(frame)
            }),
          writeAll: (batch) =>
            Effect.sync(() => {
              frames.push(...batch)
            })
        })
      })
      const { response, spans } = yield* recordedRead({
        server,
        read: { tag: "Entry.watch", payload: { key: "private-entry-key" } },
        socket: O.some(socket)
      })
      const live = A.findFirst(spans, (span) => span.name === "Domain.read Entry.watch")
      expect(O.map(live, (span) => span.attributes.get("domain.read"))).toEqual(O.some("Entry.watch"))
      expect(O.map(live, (span) => span.attributes.has("domain.key"))).toEqual(O.some(false))
      expect(response.status).toBe(101)
      expect(frames[0]).toContain('"requestId":"request"')
      expect(frames[0]).toContain('"_tag":"RefusedRead"')
    })
  )
})
