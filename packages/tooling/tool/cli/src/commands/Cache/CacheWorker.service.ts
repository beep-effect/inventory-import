/**
 * The cache Worker as `cache enroll` and `cache probe` ask it, over `effect/http`'s client: turbo's
 * `/v8/artifacts` protocol, with the token as a bearer. A status is an answer, never a failure; only no answer at all
 * is a `RepoError`.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import type * as HttpClientResponse from "effect/http/HttpClientResponse"

import { RepoError } from "../../Cli.errors.ts"
import { $I } from "../../internal/identity.ts"
import type { WorkerCall } from "./CacheWorker.schema.ts"
import { WorkerAnswer } from "./CacheWorker.schema.ts"

/**
 * What the cache Worker is asked.
 *
 * @category services
 */
export interface CacheWorkerShape {
  /** `GET /v8/artifacts/status?slug=<team>`: whether the token is accepted for the team. */
  readonly status: (call: WorkerCall) => Effect.Effect<WorkerAnswer, RepoError>
  /** `PUT /v8/artifacts/<hash>?slug=<team>` of some bytes. */
  readonly put: (input: {
    readonly call: WorkerCall
    readonly hash: string
    readonly bytes: Uint8Array
  }) => Effect.Effect<WorkerAnswer, RepoError>
  /** `GET /v8/artifacts/<hash>?slug=<team>`. */
  readonly get: (input: { readonly call: WorkerCall; readonly hash: string }) => Effect.Effect<WorkerAnswer, RepoError>
}

/** The Worker over a client. */
const workerLive = Effect.fnUntraced(function* (): Effect.fn.Return<CacheWorkerShape, never, HttpClient.HttpClient> {
  const client = yield* HttpClient.HttpClient

  /** A request's answer, read whole; no answer is a `RepoError` naming the address. */
  const ask = (request: HttpClientRequest.HttpClientRequest): Effect.Effect<WorkerAnswer, RepoError> =>
    client.execute(request).pipe(
      Effect.flatMap((response: HttpClientResponse.HttpClientResponse) =>
        Effect.map(response.arrayBuffer, (body) =>
          WorkerAnswer.make({ status: response.status, body: new Uint8Array(body) })
        )
      ),
      // Only the failure's kind and its own description: never the request, which carries the token.
      Effect.mapError((cause) =>
        RepoError.make({
          path: request.url,
          message: `The cache Worker did not answer: ${cause.reason._tag}${O.match(O.fromUndefinedOr(cause.reason.description), { onNone: () => "", onSome: (words) => ` (${words})` })}`
        })
      )
    )

  /** An address of the protocol, for the call's team, with its token. */
  const addressed = (input: {
    readonly call: WorkerCall
    readonly request: (url: string) => HttpClientRequest.HttpClientRequest
    readonly path: string
  }): HttpClientRequest.HttpClientRequest =>
    input
      .request(`${input.call.api}/v8/artifacts/${input.path}`)
      .pipe(HttpClientRequest.setUrlParam("slug", input.call.team), HttpClientRequest.bearerToken(input.call.token))

  const status: CacheWorkerShape["status"] = (call) =>
    ask(addressed({ call, request: (url) => HttpClientRequest.get(url), path: "status" }))

  const put: CacheWorkerShape["put"] = ({ call, hash, bytes }) =>
    ask(
      addressed({ call, request: (url) => HttpClientRequest.put(url), path: hash }).pipe(
        HttpClientRequest.setHeaders({
          "Content-Length": `${bytes.length}`,
          "x-artifact-duration": "0"
        }),
        HttpClientRequest.bodyUint8Array(bytes, "application/octet-stream")
      )
    )

  const get: CacheWorkerShape["get"] = ({ call, hash }) =>
    ask(addressed({ call, request: (url) => HttpClientRequest.get(url), path: hash }))

  return { status, put, get }
})

/**
 * The cache Worker, as `cache enroll` and `cache probe` ask it.
 *
 * @category services
 */
export class CacheWorker extends Context.Service<CacheWorker, CacheWorkerShape>()($I.id("CacheWorker")) {
  /**
   * The Worker over the HTTP client given.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<CacheWorker, never, HttpClient.HttpClient> = workerLive().pipe(
    Effect.map(CacheWorker.of),
    Layer.effect(CacheWorker)
  )
}
