/**
 * The span reader against an HTTP client double: the address and headers it sends, the one span it returns, and every
 * answer it refuses with only a reason. No test calls Phoenix.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as UrlParams from "effect/http/UrlParams"
import * as TestClock from "effect/testing/TestClock"

import { PhoenixConfigInput } from "@beep/phoenix/PhoenixConfig"
import type { PhoenixSpanReadErrorReason } from "@beep/phoenix/PhoenixError"
import { PhoenixSpanReadError } from "@beep/phoenix/PhoenixError"
import type { PhoenixStoredSpan } from "@beep/phoenix/PhoenixModels"
import { PhoenixSpanLookup } from "@beep/phoenix/PhoenixModels"
import type { PhoenixSpanReaderShape } from "@beep/phoenix/PhoenixSpanReader"
import { PhoenixSpanReader } from "@beep/phoenix/PhoenixSpanReader"
import { UnknownValue } from "@beep/schema/Wire"

const traceId = Str.repeat(32)("1")
const spanId = Str.repeat(16)("2")

/** The lookup every test makes: one span, and one attribute key allowed out. */
const lookup = PhoenixSpanLookup.make({
  project: "synthetic",
  traceId,
  spanId,
  attributeKeys: ["ai_metrics.event_id"]
})

/** A stored span row as Phoenix writes it, with an attribute and an event the reader must drop. */
const row = {
  context: { trace_id: traceId, span_id: spanId },
  parent_id: null,
  name: "agent.llm",
  span_kind: "LLM",
  start_time: "2026-10-28T00:00:00Z",
  end_time: "2026-10-28T00:00:01Z",
  status_code: "OK",
  attributes: { "ai_metrics.event_id": "synthetic-id", "input.value": "private-content" },
  events: [{ private: "event" }]
}

/** A value written as JSON text. */
const encodeJson = UnknownValue.FromJson.encodeEffect

/** A JSON answer with the given status. */
const jsonAnswer = Effect.fnUntraced(function* (input: {
  readonly body: unknown
  readonly status: number
}): Effect.fn.Return<Response, S.SchemaError> {
  const text = yield* encodeJson(input.body)
  return new Response(text, { status: input.status, headers: { "content-type": "application/json" } })
})

/** The local origin most tests read from. */
const local = PhoenixConfigInput.make({ baseUrl: "http://127.0.0.1:6006" })

/** The reader the service layer builds for a configuration, over the given HTTP client. */
const readerFor = Effect.fnUntraced(function* (input: {
  readonly config: PhoenixConfigInput
  readonly client: HttpClient.HttpClient
}): Effect.fn.Return<PhoenixSpanReaderShape, PhoenixSpanReadError> {
  const service = Effect.fnUntraced(function* (): Effect.fn.Return<PhoenixSpanReaderShape, never, PhoenixSpanReader> {
    return yield* PhoenixSpanReader
  })
  return yield* service().pipe(
    Effect.provide(
      PhoenixSpanReader.makeLayer(input.config).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, input.client)))
    )
  )
})

/** A double that gives every request the same answer. */
const answering = (respond: () => Response): HttpClient.HttpClient =>
  HttpClient.make((request) => Effect.succeed(HttpClientResponse.fromWeb(request, respond())))

/** One lookup on the local origin, against a double that gives the given answer. */
const lookupAnswered = Effect.fnUntraced(function* (input: {
  readonly body: unknown
  readonly status: number
}): Effect.fn.Return<O.Option<PhoenixStoredSpan>, PhoenixSpanReadError | S.SchemaError> {
  const response = yield* jsonAnswer(input)
  const reader = yield* readerFor({ config: local, client: answering(() => response.clone()) })
  return yield* reader.lookup(lookup)
})

/** The address and query of one request the double answered. */
interface SentQuery {
  readonly url: string
  readonly params: ReturnType<typeof UrlParams.toRecord>
}

/** Whether an outcome failed with exactly the given reason and nothing else. */
const refusedAs =
  (reason: PhoenixSpanReadErrorReason) =>
  (exit: Exit.Exit<unknown, unknown>): boolean =>
    O.exists(
      Exit.findErrorOption(exit),
      (error) =>
        S.is(PhoenixSpanReadError)(error) &&
        PhoenixSpanReadError.equivalence(error, PhoenixSpanReadError.make({ reason }))
    )

describe("PhoenixSpanReader", () => {
  it.effect(
    "asks for the exact identity and returns only the attributes asked for",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PhoenixSpanReadError | S.SchemaError> {
      const sent = yield* Ref.make(A.empty<SentQuery>())
      const response = yield* jsonAnswer({ body: { data: [row], next_cursor: null }, status: 200 })
      const client = HttpClient.make((request) =>
        Ref.update(sent, A.append({ url: request.url, params: UrlParams.toRecord(request.urlParams) })).pipe(
          Effect.as(HttpClientResponse.fromWeb(request, response))
        )
      )
      const reader = yield* readerFor({ config: local, client })
      const found = yield* reader.lookup(lookup)

      deepStrictEqual(
        O.map(found, (span) => span.attributes),
        O.some({ "ai_metrics.event_id": "synthetic-id" })
      )
      deepStrictEqual(yield* Ref.get(sent), [
        {
          url: "http://127.0.0.1:6006/v1/projects/synthetic/spans",
          params: { limit: "2", trace_id: traceId, span_id: spanId }
        }
      ])
    })
  )

  it.effect(
    "returns None for an empty page and fails as NotFound for an unknown project",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PhoenixSpanReadError | S.SchemaError> {
      assertNone(yield* lookupAnswered({ body: { data: [], next_cursor: null }, status: 200 }))
      const missing = yield* Effect.exit(lookupAnswered({ body: { detail: "private-server-content" }, status: 404 }))
      assertTrue(refusedAs("NotFound")(missing))
    })
  )

  it.effect(
    "refuses duplicates, a next page, a wrong identity, a malformed attribute and a non-200 status",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const refusals: ReadonlyArray<readonly [unknown, number, PhoenixSpanReadErrorReason]> = [
        [{ data: [row, row], next_cursor: null }, 200, "Ambiguous"],
        [{ data: [row], next_cursor: "next" }, 200, "Ambiguous"],
        [
          { data: [{ ...row, context: { trace_id: traceId, span_id: Str.repeat(16)("3") } }], next_cursor: null },
          200,
          "InvalidResponse"
        ],
        [
          { data: [{ ...row, attributes: { "ai_metrics.event_id": { secret: "private" } } }], next_cursor: null },
          200,
          "InvalidResponse"
        ],
        [{ data: [{ ...row, start_time: Str.repeat(65)("x") }], next_cursor: null }, 200, "InvalidResponse"],
        [{ data: [row], next_cursor: null }, 401, "Http"]
      ]
      for (const [body, status, reason] of refusals) {
        assertTrue(refusedAs(reason)(yield* Effect.exit(lookupAnswered({ body, status }))))
      }
    })
  )

  it.effect(
    "refuses an answer larger than 256 KiB",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const oversize = yield* Effect.exit(lookupAnswered({ body: { private: Str.repeat(262_145)("x") }, status: 200 }))
      assertTrue(refusedAs("Oversize")(oversize))
    })
  )

  it.effect(
    "fails a second lookup as Busy while the first runs, and the first as TimedOut after five seconds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PhoenixSpanReadError> {
      const reached = yield* Deferred.make<void>()
      const client = HttpClient.make(() => Deferred.succeed(reached, undefined).pipe(Effect.andThen(Effect.never)))
      const reader = yield* readerFor({ config: local, client })
      const first = yield* Effect.forkChild(Effect.exit(reader.lookup(lookup)))
      yield* Deferred.await(reached)
      assertTrue(refusedAs("Busy")(yield* Effect.exit(reader.lookup(lookup))))
      yield* TestClock.adjust("6 seconds")
      assertTrue(refusedAs("TimedOut")(yield* Fiber.join(first)))
    })
  )

  it.effect(
    "refuses an unsafe origin before any request is sent",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const requests = yield* Ref.make(0)
      const client = HttpClient.make(() =>
        Ref.update(requests, (count) => count + 1).pipe(Effect.andThen(Effect.never))
      )
      const origins = [
        "http://phoenix.example",
        "https://user:secret@phoenix.example",
        "https://phoenix.example/path",
        "https://phoenix.example?token=private",
        "https://phoenix.example#private"
      ]
      for (const baseUrl of origins) {
        const config = yield* PhoenixConfigInput.decodeEffect({ baseUrl })
        assertTrue(refusedAs("Configuration")(yield* Effect.exit(readerFor({ config, client }))))
      }
      strictEqual(yield* Ref.get(requests), 0)
    })
  )

  it.effect(
    "sends the bearer key and fixed accept headers over the configured ones",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PhoenixSpanReadError | S.SchemaError> {
      const sent = yield* Ref.make(A.empty<Headers.Headers>())
      const text = yield* encodeJson({ data: [row], next_cursor: null })
      const client = HttpClient.make((request) =>
        Ref.update(sent, A.append(request.headers)).pipe(
          Effect.as(
            HttpClientResponse.fromWeb(
              request,
              new Response(text, { headers: { "content-type": "Application/JSON; charset=utf-8" } })
            )
          )
        )
      )
      const reader = yield* readerFor({
        config: PhoenixConfigInput.make({
          baseUrl: "https://phoenix.example",
          apiKey: O.some(Redacted.make("synthetic-test-key")),
          headers: {
            "x-synthetic": "configured",
            authorization: "overridden",
            accept: "text/plain",
            "accept-encoding": "gzip"
          }
        }),
        client
      })
      const found = yield* reader.lookup(lookup)
      const headers = A.map(yield* Ref.get(sent), (sentHeaders) =>
        A.map(["authorization", "x-synthetic", "accept", "accept-encoding"], (name) => Headers.get(sentHeaders, name))
      )

      deepStrictEqual(headers, [
        [O.some("Bearer synthetic-test-key"), O.some("configured"), O.some("application/json"), O.some("identity")]
      ])
      deepStrictEqual(
        O.map(found, (span) => span.attributes),
        O.some({ "ai_metrics.event_id": "synthetic-id" })
      )
    })
  )

  it.effect(
    "fails a transport failure, a non-JSON body, an encoded body and invalid bytes with only a reason",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PhoenixSpanReadError> {
      const broken = HttpClient.make((request) =>
        Effect.fail(
          new HttpClientError.HttpClientError({
            reason: new HttpClientError.TransportError({ request, cause: "private-transport-detail" })
          })
        )
      )
      const offline = yield* readerFor({ config: local, client: broken })
      assertTrue(refusedAs("Transport")(yield* Effect.exit(offline.lookup(lookup))))

      const answers: ReadonlyArray<() => Response> = [
        () => new Response("private-not-json", { headers: { "content-type": "text/plain" } }),
        () =>
          new Response("private-not-json", {
            headers: { "content-type": "application/json", "content-encoding": "gzip" }
          }),
        () => new Response(new Uint8Array([0xff]), { headers: { "content-type": "application/json" } }),
        () => new Response("private-not-json", { headers: { "content-type": "application/json" } })
      ]
      for (const respond of answers) {
        const reader = yield* readerFor({ config: local, client: answering(respond) })
        assertTrue(refusedAs("InvalidResponse")(yield* Effect.exit(reader.lookup(lookup))))
      }
    })
  )

  it.effect(
    "lets the next lookup run after a body stream fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PhoenixSpanReadError | S.SchemaError> {
      const text = yield* encodeJson({ data: [row], next_cursor: null })
      const requests = yield* Ref.make(0)
      const client = HttpClient.make((request) =>
        Ref.getAndUpdate(requests, (count) => count + 1).pipe(
          Effect.map((count) =>
            HttpClientResponse.fromWeb(
              request,
              new Response(
                count === 0
                  ? new ReadableStream<Uint8Array>({
                      start: (controller) => controller.error("private-stream-detail")
                    })
                  : text,
                { headers: { "content-type": "application/json" } }
              )
            )
          )
        )
      )
      const reader = yield* readerFor({ config: local, client })
      assertTrue(refusedAs("Transport")(yield* Effect.exit(reader.lookup(lookup))))
      const found = yield* reader.lookup(lookup)

      deepStrictEqual(
        O.map(found, (span) => [span.traceId, span.spanId]),
        O.some([traceId, spanId])
      )
      strictEqual(yield* Ref.get(requests), 2)
    })
  )
})
