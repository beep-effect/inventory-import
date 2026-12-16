/**
 * A Microsoft Graph HTTP double for this package's tests: it records every request the service sends (method, full
 * address, headers, bytes and JSON body), answers each with the function a test sets, and wires the service's
 * delegated and app-only lanes over it with a fixed token. No test reaches Graph.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Headers from "effect/http/Headers"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientError from "effect/http/HttpClientError"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { M365 } from "@beep/m365/M365"
import { M365Auth } from "@beep/m365/M365Auth"
import { M365AppOnlyConfigInput, M365ClientSecretCredential, M365ConfigInput } from "@beep/m365/M365Config"
import type { M365Error, M365ErrorReason } from "@beep/m365/M365Error"
import { UnknownValue } from "@beep/schema/Wire"

import { $T } from "./identity.ts"

/**
 * The Graph v1.0 address every request of the double starts with.
 *
 * @category constants
 */
export const GRAPH_BASE_URL = "https://graph.microsoft.com/v1.0"

/**
 * The bearer token the fixed token provider hands the service.
 *
 * @category constants
 */
export const TOKEN = "m365-access-token"

/**
 * One request the double answered.
 *
 * @category models
 */
export interface Captured {
  readonly method: string
  readonly url: string
  readonly headers: Headers.Headers
  readonly bytes: O.Option<Uint8Array>
  readonly json: O.Option<unknown>
}

/**
 * How the double answers a request, given its full address and its position among the requests answered so far.
 *
 * @category models
 */
export type Respond = (asked: {
  readonly request: HttpClientRequest.HttpClientRequest
  readonly url: string
  readonly index: number
}) => Effect.Effect<Response, HttpClientError.HttpClientError>

/**
 * What a test reads from and sets on the double.
 *
 * @category models
 */
export interface GraphHttpShape {
  readonly captures: Effect.Effect<ReadonlyArray<Captured>>
  readonly respondWith: (respond: Respond) => Effect.Effect<void>
}

/**
 * The requests the double answered, and the answer it gives next.
 *
 * @category services
 */
export class GraphHttp extends Context.Service<GraphHttp, GraphHttpShape>()($T.id("GraphHttp")) {}

/**
 * A value as JSON text.
 *
 * @category formatting
 */
export const jsonText = (value: unknown): string => Result.getOrThrow(UnknownValue.FromJson.encodeResult(value))

/**
 * A JSON answer with the given status and extra headers.
 *
 * @category constructors
 */
export const reply = (input: {
  readonly body: unknown
  readonly status: number
  readonly headers: Readonly<Record<string, string>>
}): Response =>
  new Response(jsonText(input.body), {
    status: input.status,
    headers: { "content-type": "application/json", ...input.headers }
  })

/**
 * A JSON answer with status 200.
 *
 * @category constructors
 */
export const json = (body: unknown): Response => reply({ body, status: 200, headers: {} })

/**
 * An answer with no body.
 *
 * @category constructors
 */
export const empty = (input: {
  readonly status: number
  readonly headers: Readonly<Record<string, string>>
}): Response => new Response(null, { status: input.status, headers: input.headers })

/**
 * An octet-stream answer carrying the given bytes.
 *
 * @category constructors
 */
export const bytesReply = (content: Uint8Array<ArrayBuffer>): Response =>
  new Response(content, { status: 200, headers: { "content-type": "application/octet-stream" } })

/**
 * A transport failure, as a reset connection gives.
 *
 * @category constructors
 */
export const transportFailure: Respond = ({ request }) =>
  Effect.fail(new HttpClientError.HttpClientError({ reason: new HttpClientError.TransportError({ request }) }))

/**
 * A captured request's header, by its lower-case name.
 *
 * @category getters
 */
export const headerOf =
  (name: string) =>
  (captured: Captured): O.Option<string> =>
    Headers.get(captured.headers, name)

/**
 * Each captured request as `METHOD address`.
 *
 * @category formatting
 */
export const routes = (captures: ReadonlyArray<Captured>): ReadonlyArray<string> =>
  A.map(captures, (captured) => `${captured.method} ${captured.url}`)

/**
 * The error a request ends with, or none when it succeeds.
 *
 * @category getters
 */
export const failureOf = <A, R>(effect: Effect.Effect<A, M365Error, R>): Effect.Effect<O.Option<M365Error>, never, R> =>
  Effect.match(effect, { onFailure: O.some, onSuccess: () => O.none() })

/**
 * The reason of the error a request ends with, or none when it succeeds.
 *
 * @category getters
 */
export const reasonOf = <A, R>(
  effect: Effect.Effect<A, M365Error, R>
): Effect.Effect<O.Option<M365ErrorReason>, never, R> =>
  failureOf(effect).pipe(Effect.map(O.map((error) => error.reason)))

/** A request body's bytes, when it was sent as bytes. */
const bodyBytes = (body: HttpBody.HttpBody): O.Option<Uint8Array> =>
  body instanceof HttpBody.Uint8Array ? O.some(body.body) : O.none()

/** One answered request as the double records it. */
const capture = ({
  request,
  url
}: {
  readonly request: HttpClientRequest.HttpClientRequest
  readonly url: URL
}): Captured => {
  const bytes = bodyBytes(request.body)
  return {
    method: request.method,
    url: url.toString(),
    headers: request.headers,
    bytes,
    json: O.flatMap(bytes, (content) => UnknownValue.FromJson.decodeOption(new TextDecoder().decode(content)))
  }
}

/** The double and its record, sharing one state. */
const recording = Effect.fnUntraced(function* (): Effect.fn.Return<Layer.Layer<GraphHttp | HttpClient.HttpClient>> {
  const seen = yield* Ref.make(A.empty<Captured>())
  const answer = yield* Ref.make<Respond>(() => Effect.succeed(json({ value: [] })))
  const client = HttpClient.make(
    Effect.fnUntraced(function* (
      request: HttpClientRequest.HttpClientRequest,
      url: URL
    ): Effect.fn.Return<HttpClientResponse.HttpClientResponse, HttpClientError.HttpClientError> {
      const captured = capture({ request, url })
      const before = yield* Ref.getAndUpdate(seen, A.append(captured))
      const respond = yield* Ref.get(answer)
      const response = yield* respond({ request, url: captured.url, index: A.length(before) })
      return HttpClientResponse.fromWeb(request, response)
    })
  )
  const captures: GraphHttpShape["captures"] = Ref.get(seen)
  const respondWith: GraphHttpShape["respondWith"] = (respond) => Ref.set(answer, respond)
  const graphHttp = GraphHttp.of({ captures, respondWith })
  return client.pipe(Layer.succeed(HttpClient.HttpClient), Layer.merge(Layer.succeed(GraphHttp, graphHttp)))
})

/**
 * A fresh double: the HTTP client the service sends through and the record a test reads.
 *
 * @category layers
 */
export const graphHttpLayer: Layer.Layer<GraphHttp | HttpClient.HttpClient> = Layer.unwrap(recording())

/**
 * The delegated lane over the double, retrying a throttle the given number of times.
 *
 * @category layers
 */
export const delegatedLayer = (input: {
  readonly maxRetries: number
}): Layer.Layer<M365 | GraphHttp | HttpClient.HttpClient, M365Error> =>
  M365.makeLayer(
    M365ConfigInput.make({ clientId: "client-id", tenantId: "common", maxRetries: S.Natural.make(input.maxRetries) })
  ).pipe(Layer.provide(M365Auth.layerStatic(Redacted.make(TOKEN))), Layer.provideMerge(graphHttpLayer))

/**
 * The app-only lane over the double, retrying a throttle the given number of times.
 *
 * @category layers
 */
export const appOnlyLayer = (input: {
  readonly maxRetries: number
}): Layer.Layer<M365 | GraphHttp | HttpClient.HttpClient, M365Error> =>
  M365.makeAppOnlyLayer(
    M365AppOnlyConfigInput.make({
      clientId: "client-id",
      tenantId: "tenant-id",
      maxRetries: S.Natural.make(input.maxRetries),
      credential: M365ClientSecretCredential.make({ clientSecret: Redacted.make("fixture-secret") })
    })
  ).pipe(Layer.provide(M365Auth.layerStatic(Redacted.make(TOKEN))), Layer.provideMerge(graphHttpLayer))
