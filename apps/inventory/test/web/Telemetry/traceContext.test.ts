import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as ManagedRuntime from "effect/ManagedRuntime"
import * as R from "effect/Record"
import * as Str from "effect/String"
import * as Headers from "effect/http/Headers"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientResponse from "effect/http/HttpClientResponse"
import * as RpcMiddleware from "effect/rpc/RpcMiddleware"

import { ItemFilter } from "@inventory/catalog-contract/Item/values/ItemFilter.value"
import { ItemQuery } from "@inventory/catalog-contract/Item/values/ItemQuery.value"
import { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"

import { sendTraceContext, traceContextGate } from "../../../src/web/Telemetry/TraceContext.layer.ts"
import { recordingTracer } from "../../server/support/spans.ts"

// A page request sends `traceparent` only once the exporters are
// plugged in: before that its span is never sent, and the Worker's spans would name a parent no collector receives.
// The client here is built apart from the runtime, as the API client is: the gate must reach it.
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
          new Response("{}", { status: 200, headers: R.singleton("content-type", "application/json") })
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

// The Items page's search is the catalog's model's query `ItemsPage`, sent by the model's client in a request's body:
// no span of that client, nor of the HTTP request under it, may hold the words or a filter's value.
it.effect(
  "keeps Items search and filters off every span of the model's client",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const recording = recordingTracer()
    const paths = A.empty<string>()
    const httpClient = HttpClient.make((request, url) =>
      Effect.sync(() => {
        paths.push(url.pathname)
        // An empty answer: the call fails once it has been sent, which is all this test asks of it.
        return HttpClientResponse.fromWeb(request, new Response("", { status: 200 }))
      })
    )
    // The page's session middleware adds the page member's header; here the request goes on as it is.
    const session = RpcMiddleware.layerClient(Session, ({ next, request }) => next(request))
    const search = "synthetic-search-example"
    const filter = "synthetic-filter-example"
    const ask = Effect.gen(function* () {
      const client = yield* CatalogMemberApi.clientHttp("https://app.example.test/api/model/catalog/member")
      return yield* client.ItemsPage(
        ItemQuery.make({
          page: 1,
          perPage: 20,
          sorting: [],
          filters: [ItemFilter.make({ id: "name", value: filter, variant: "text", operator: "iLike" })],
          joinOperator: "and",
          search
        })
      )
    })
    // The call fails once it has been sent, on the empty answer: only what it sent and traced is read here.
    yield* Effect.gen(function* () {
      const middleware = yield* Layer.build(session)
      return yield* Effect.provideContext(ask, middleware)
    }).pipe(
      Effect.scoped,
      Effect.provideService(HttpClient.HttpClient, httpClient),
      Effect.withTracer(recording.tracer),
      Effect.exit
    )
    expect(paths).toEqual(["/api/model/catalog/member/"])
    const lines = A.flatMap(recording.spans(), (span) =>
      A.map(A.fromIterable(span.attributes), ([key, value]) => `${key}=${String(value)}`)
    )
    expect(A.isReadonlyArrayNonEmpty(lines)).toBe(true)
    expect(A.filter(lines, (line) => Str.includes(search)(line) || Str.includes(filter)(line))).toEqual([])
  })
)
