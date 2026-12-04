import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as Str from "effect/String"
import * as HttpApiClient from "effect/http-api/HttpApiClient"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { ItemQueryParams } from "@inventory/catalog-contract/Catalog.contract"

import { Api } from "../../../src/api/v1/Api.contract.ts"
import { sendTraceContext, traceContextGate } from "../../../src/web/Telemetry/TraceContext.layer.ts"
import { recordingTracer } from "../../server/support/spans.ts"

// The page's trace context (src/web/Telemetry/TraceContext.layer.ts). A request sends `traceparent` only once the exporters are
// plugged in: before that its span is never sent, and the Worker's spans would name a parent no collector receives.
// The client here is built apart from the runtime, as the API client is (src/web/Runtime/Api.runtime.ts): the gate must reach it.
// Requests go to a stand-in at http://app.test, an HTTP client answered in Effect that keeps whether each carried one.

const seen: Array<boolean> = []

/** The HTTP client used by the stand-in page. */
export interface ClientShape extends HttpClient.HttpClient {}

class Client extends Context.Service<Client, ClientShape>()(
  "@inventory/app/test/web/Telemetry/traceContext.test/Client"
) {
  static readonly layer = Layer.succeed(
    Client,
    HttpClient.make((request) =>
      Effect.sync(() => {
        seen.push(Headers.has(request.headers, "traceparent"))
        return HttpClientResponse.fromWeb(
          request,
          new Response("{}", { status: 200, headers: { "content-type": "application/json" } })
        )
      })
    )
  )
}

const runtime = ManagedRuntime.make(Layer.mergeAll(Client.layer, traceContextGate))
/** A press on the page: one request from the client, in the runtime's context, as the page's own requests run. */
const press = Effect.flatMap(runtime.contextEffect, (context) =>
  Effect.flatMap(Client, (client) => client.get("http://app.test/api/v1/activity")).pipe(
    Effect.withSpan("press"),
    Effect.asVoid,
    Effect.orDie,
    Effect.provideContext(context)
  )
)

it.effect(
  "sends no trace context until the exporters are plugged in, and sends it from then on",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    yield* press
    sendTraceContext()
    yield* press
    expect(seen).toEqual([false, true])
  })
)

it.effect(
  "keeps Items search and filters off all browser HTTP span attributes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const recording = recordingTracer()
    const requests = A.empty<string>()
    const httpClient = HttpClient.make((request, url) =>
      Effect.sync(() => {
        requests.push(url.search)
        return HttpClientResponse.fromWeb(
          request,
          new Response('{"data":[],"total":0,"pageCount":0}', { headers: { "content-type": "application/json" } })
        )
      })
    )
    const search = "synthetic-search-example"
    const filter = "synthetic-filter-example"
    const page = yield* Effect.gen(function* () {
      const client = yield* HttpApiClient.makeWith(Api, { httpClient, baseUrl: "https://app.example.test" })
      return yield* client.items.page({
        query: ItemQueryParams.make({
          page: 1,
          perPage: 20,
          sort: [],
          filters: [{ id: "name", value: filter, variant: "text", operator: "iLike" }],
          joinOperator: "and",
          search
        })
      })
    }).pipe(Effect.withTracer(recording.tracer), Effect.orDie)
    expect(page.data).toEqual([])
    expect(requests).toEqual([expect.stringContaining(search)])
    expect(requests).toEqual([expect.stringContaining(filter)])
    const lines = A.flatMap(recording.spans(), (span) =>
      A.map(A.fromIterable(span.attributes), ([key, value]) => `${key}=${String(value)}`)
    )
    expect(A.filter(lines, (line) => Str.includes(search)(line) || Str.includes(filter)(line))).toEqual([])
    expect(lines).toContainEqual(expect.stringContaining("search=REDACTED"))
    expect(lines).toContainEqual(expect.stringContaining("filters=REDACTED"))
  })
)
