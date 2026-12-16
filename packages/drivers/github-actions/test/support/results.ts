/**
 * A scripted results backend for the suites that speak Twirp: a runtime token, an `ActionEnvironment` that names the
 * backend, a routing `HttpClient` that records every call, and a way to run a fiber whose retries sleep on a virtual clock.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as Exit from "effect/Exit"
import * as Fiber from "effect/Fiber"
import { dual, identity, pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Headers from "effect/http/Headers"
import * as HttpBody from "effect/http/HttpBody"
import * as HttpClient from "effect/http/HttpClient"
import type * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as HttpClientResponse from "effect/http/HttpClientResponse"

import { ActionEnvironment } from "@beep/github-actions/ActionEnvironment"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { UnknownValue } from "@beep/schema/Wire"

const RequestBodyJson = S.fromJsonString(S.Record(S.String, S.Unknown)).pipe(
  withStatics((schema) => ({ decodeResult: S.decodeResult(schema) }))
)

const asJson = (value: unknown): string =>
  Result.getOrThrowWith(UnknownValue.FromJson.encodeUnknownResult(value), identity)

const jwtSegment = (value: unknown): string => Buffer.from(asJson(value)).toString("base64url")

/**
 * The `scp` claim a runner's token carries for run `run-1`, job `job-1`.
 *
 * @category constants
 */
export const runnerScope = "Actions.Results:run-1:job-1"

/**
 * A runtime token shaped like the one the runner injects: a three-segment JWT whose `scp` claim is `scope`.
 *
 * **Details**
 *
 * The signature segment is nonsense on purpose: nothing verifies it, and a fixture that looked signed would suggest
 * something does. Pass {@link runnerScope} for the runner's own scope.
 *
 * @category constructors
 */
export const runtimeToken = (scope: string): string =>
  `${jwtSegment({ alg: "HS256", typ: "JWT" })}.${jwtSegment({ scp: scope })}.not-a-signature`

const USES_STEP_RUNNER_ENV: Readonly<Record<string, string>> = {
  ACTIONS_RESULTS_URL: "https://results.example/twirpbase",
  ACTIONS_RUNTIME_TOKEN: runtimeToken(runnerScope)
}

/**
 * An `ActionEnvironment` that knows about the results backend, with `overrides` laid over it (`{}` for none).
 *
 * @category layers
 */
export const resultsEnv = (overrides: Readonly<Record<string, string>>) =>
  ActionEnvironment.layerTest({ ...USES_STEP_RUNNER_ENV, ...overrides })

/**
 * One observed RPC.
 *
 * @category models
 */
export interface Rpc {
  readonly authorization: string | null
  readonly body: Record<string, unknown>
  readonly method: string
  readonly url: string
}

/**
 * A JSON body with an explicit status, as the backend answers one.
 *
 * @category constructors
 */
export const jsonStatus: {
  /** Data-first: the body and the status. */
  (value: unknown, status: number): Response
  /** Data-last: the status, giving a function of the body. */
  (status: number): (value: unknown) => Response
} = dual(
  2,
  (value: unknown, status: number): Response =>
    new Response(asJson(value), { status, headers: { "content-type": "application/json" } })
)

/**
 * A `200` JSON body, as the backend answers one.
 *
 * @category constructors
 */
export const json = (value: unknown): Response => jsonStatus(value, 200)

const methodOf = (url: string): string => O.getOrThrow(A.last(Str.split(url, "/")))

const bodyText = (text: string): string => (Str.isEmpty(text) ? "{}" : text)

// The text of a request's body: a Twirp client sends its JSON as bytes, and anything else reads as empty.
const requestText = (request: HttpClientRequest.HttpClientRequest): string =>
  request.body instanceof HttpBody.Uint8Array ? new TextDecoder().decode(request.body.body) : ""

/**
 * A results backend that routes on the Twirp method (the last path segment) and records every call: `fetch` is the
 * `HttpClient` layer that answers like the backend.
 *
 * **Details**
 *
 * The handler receives the call index *for that method*, so a test can answer the first `GetCacheEntryDownloadURL`
 * differently from the second without counting calls itself. An unrouted method answers 501 rather than 200, so a
 * protocol change shows up as a failure instead of a silently skipped step.
 *
 * @category constructors
 */
export const twirpFetch = (
  handlers: Readonly<Record<string, (body: Record<string, unknown>, index: number) => Response>>
): { readonly calls: ReadonlyArray<Rpc>; readonly fetch: Layer.Layer<HttpClient.HttpClient> } => {
  const calls: Array<Rpc> = []
  const client = HttpClient.make((request, target) =>
    Effect.sync(() => {
      const url = target.href
      const method = methodOf(url)
      const body = request.pipe(requestText, bodyText, RequestBodyJson.decodeResult, Result.getOrThrowWith(identity))
      const index = A.filter(calls, (call) => call.method === method).length
      calls.push({
        url,
        method,
        body,
        authorization: pipe(request.headers, Headers.get("authorization"), O.getOrNull)
      })
      const response = O.match(R.get(handlers, method), {
        onNone: () => new Response(null, { status: 501 }),
        onSome: (handler) => handler(body, index)
      })
      return HttpClientResponse.fromWeb(request, response)
    })
  )
  return { calls, fetch: Layer.succeed(HttpClient.HttpClient)(client) }
}

// How many clock steps a settle takes before it gives up waiting and awaits the fiber.
const clockAdvanceLimit = 12

/**
 * Run a fiber to completion while a virtual clock drives its retry sleeps: `adjust` (a `TestClock.adjust`) runs
 * between polls until the fiber is done or the advance limit is reached.
 *
 * @category combinators
 */
export const settle: {
  /** Data-first: the effect and the clock step. */
  <A, E>(effect: Effect.Effect<A, E>, adjust: Effect.Effect<void>): Effect.Effect<Exit.Exit<A, E>>
  /** Data-last: the clock step, giving a function of the effect. */
  (adjust: Effect.Effect<void>): <A, E>(effect: Effect.Effect<A, E>) => Effect.Effect<Exit.Exit<A, E>>
} = dual(
  2,
  Effect.fn("settle")(function* <A, E>(
    effect: Effect.Effect<A, E>,
    adjust: Effect.Effect<void>
  ): Effect.fn.Return<Exit.Exit<A, E>> {
    const fiber = yield* Effect.forkChild(effect)
    for (let attempt = 0; attempt < clockAdvanceLimit && P.isUndefined(fiber.pollUnsafe()); attempt += 1) {
      yield* adjust
    }
    return yield* Fiber.await(fiber)
  })
)
