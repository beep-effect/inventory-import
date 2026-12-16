/**
 * Receive one OTLP export and serve its view on loopback for the lifetime of the command.
 *
 * @packageDocumentation
 */

import * as BunHttpServer from "@effect/platform-bun/BunHttpServer"
import * as NodeHttpClient from "@effect/platform-node/NodeHttpClient"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpServer from "effect/http/HttpServer"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as OtlpSerialization from "effect/observability/OtlpSerialization"
import type * as OtlpTracer from "effect/observability/OtlpTracer"

import { ViewStopped } from "./AgentRecordTool.errors.ts"
import { ViewerTrace } from "./Viewer.schema.ts"
import { viewerPage } from "./ViewerPage.rules.ts"

const headers = {
  "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff"
}

/**
 * Answer one request to the viewer: the page by `GET` at the token's path once a trace has arrived, the trace by
 * `POST /v1/traces` with the token, once; anything else, or any other host, is a 404.
 *
 * @category programs
 */
export const viewerRoute = (input: {
  readonly host: string
  readonly token: string
  readonly page: Ref.Ref<O.Option<string>>
}): Effect.Effect<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest> => {
  const { host, token, page } = input
  const pagePath = `/${token}`
  return HttpServerRequest.HttpServerRequest.use((req) => {
    if (req.headers.host !== host) return Effect.succeed(HttpServerResponse.empty({ status: 404, headers }))
    if (req.method === "GET" && req.url === pagePath)
      return Ref.get(page).pipe(
        Effect.map(
          O.match({
            onNone: () => HttpServerResponse.empty({ status: 404, headers }),
            onSome: (html) => HttpServerResponse.html(html).pipe(HttpServerResponse.setHeaders(headers))
          })
        )
      )
    if (req.method === "POST" && req.url === "/v1/traces" && req.headers.authorization === `Bearer ${token}`)
      return HttpServerRequest.schemaBodyJson(ViewerTrace).pipe(
        Effect.map(viewerPage),
        Effect.flatMap((html) =>
          Ref.modify(page, (existing) =>
            O.isSome(existing)
              ? [HttpServerResponse.empty({ status: 409, headers }), existing]
              : [HttpServerResponse.text("{}", { contentType: "application/json", headers }), O.some(html)]
          )
        ),
        Effect.orElseSucceed(() => HttpServerResponse.empty({ status: 400, headers }))
      )
    return Effect.succeed(HttpServerResponse.empty({ status: 404, headers }))
  })
}

/**
 * Start the scoped viewer, post the trace and return the URL after it acknowledges receipt.
 *
 * @category programs
 */
export const openViewer = Effect.fn("agents.openViewer")(function* (
  trace: OtlpTracer.TraceData
): Effect.fn.Return<string, ViewStopped, Scope.Scope | SecureRandom.SecureRandom> {
  const server = yield* BunHttpServer.make({ hostname: "127.0.0.1", port: 0 }).pipe(
    Effect.mapError(() => ViewStopped.make({ reason: "Could not start the local viewer. Try again." }))
  )
  const origin = HttpServer.formatAddress(server.address)
  const host = new URL(origin).host
  const token = yield* SecureRandom.SecureRandom.use((random) => random.uuidV4())
  const pagePath = `/${token}`
  const page = yield* Ref.make(O.none<string>())
  const route = viewerRoute({ host, token, page })
  yield* server.serve(route)
  const serialization = yield* Layer.build(OtlpSerialization.layerJson)
  const body = yield* OtlpSerialization.OtlpSerialization.useSync((service) => service.traces(trace)).pipe(
    Effect.provideContext(serialization)
  )
  // A dedicated agent uses the loopback socket even if the shell configures an HTTP proxy.
  const clientContext = yield* Layer.build(NodeHttpClient.layerNodeHttp)
  const client = yield* HttpClient.HttpClient.pipe(Effect.provideContext(clientContext))
  yield* HttpClient.filterStatusOk(client)
    .execute(
      HttpClientRequest.post(`${origin}/v1/traces`).pipe(
        HttpClientRequest.setHeader("authorization", `Bearer ${token}`),
        HttpClientRequest.setBody(body)
      )
    )
    .pipe(
      Effect.mapError(() =>
        ViewStopped.make({ reason: "The local viewer could not receive the session trace. Try again." })
      )
    )
  return `${origin}${pagePath}`
})
