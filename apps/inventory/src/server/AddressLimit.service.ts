/**
 * THE COARSE LIMIT. One counter for each visitor address over sign-in, sign-up and the model's endpoints: 30 in 60
 * seconds (the binding's own numbers, in the stack and in cloudflare.config.ts), then a 429 before Better Auth or the
 * model is reached. It is the outer fence only. The exact limits stay behind it: Better Auth's 10 sign-ins and 5 sign-ups a
 * minute, kept in D1, and the organization's 40 model calls a day. Cloudflare counts per location and approximately,
 * so "30" is "about 30", and never a number shown to a person.
 *
 * **Details**
 *
 * If the address counter fails, the request continues to the endpoint's own limits. An unavailable rate-limit
 * binding must leave sign-in available.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Types from "effect/Types"
import * as Headers from "effect/http/Headers"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { TooManyRequests } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"

import { $I } from "../internal/identity.ts"

/**
 * How many counted requests one address may send in `addressWindow`. The binding holds the same two numbers.
 *
 * @category constants
 */
export const addressLimit = 30
/**
 * The window the binding counts over (its `period`, in seconds).
 *
 * @category constants
 */
export const addressWindow = Duration.seconds(60)

/**
 * The counter failed: the binding threw.
 *
 * **Details**
 *
 * The failure is caught where the count is taken, before `take` returns.
 *
 * @see {@link CounterFailed.Encoded} for the `_tag` and `cause` fields
 * @category errors
 */
export class CounterFailed extends S.TaggedError<CounterFailed, { readonly brand: unique symbol }>(
  $I.id("CounterFailed")
)(
  "CounterFailed",
  {
    // Server-side only: logged, never in a response, so its stack is kept.
    cause: S.Defect({ includeStack: true })
  },
  { description: "The counter failed: the binding threw." }
) {}

export declare namespace CounterFailed {
  /**
   * The encoded form of `CounterFailed`.
   *
   * @see {@link CounterFailed} for the schema that checks the `_tag` and `cause` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CounterFailed"
    readonly cause: S.Json
  }
}

/**
 * The members provided by `AddressLimit`.
 *
 * @category services
 */
export interface AddressLimitShape {
  /** Counts one request and says whether it is within the limit. */
  readonly take: (key: string) => Effect.Effect<boolean>
}

/**
 * The coarse limit's counter: whether one more request from `key` is within the minute's limit.
 *
 * @category services
 */
export class AddressLimit extends Context.Service<AddressLimit, AddressLimitShape>()($I.id("AddressLimit")) {
  /**
   * On a count that can fail (the Worker's rate-limit binding, which WorkerApp.layer.ts hands in): a failure lets the request
   * on, and is logged.
   */
  static readonly counting = (count: (key: string) => Effect.Effect<boolean, CounterFailed>) =>
    Layer.sync(AddressLimit, () => {
      const take: AddressLimitShape["take"] = Effect.fn("AddressLimit.take")(
        count,
        Effect.catch(() =>
          Effect.logWarning("The address limit could not be counted; the request went on").pipe(
            Effect.annotateLogs("error.type", "CounterFailed"),
            Effect.as(true)
          )
        )
      )
      return AddressLimit.of({ take })
    })

  /** No limit: every request goes on. For the tests that are not about the limit. */
  static readonly open = AddressLimit.counting(() => Effect.succeed(true))
}

const countedPaths = [
  /^\/api\/auth\/sign-in\//,
  /^\/api\/auth\/sign-up\//,
  /^\/api\/v1\/assistant\/view$/,
  /^\/api\/purchasing\/confirmed\//,
  /^\/purchasing\/api\/(?:guest|lineage\/ask|knowledge\/ingest|live\/purchase|demo\/(?:new|example))$/
]

/**
 * Counts sign-in, sign-up and the model endpoints, opening or resetting a purchasing exercise, and
 * submitting a graph question, kickoff note or delegated attempt. The desk read can start a fresh
 * exercise. Reading the graph or following its revision stream does not start one.
 *
 * **Example** (Counting sign-in attempts separately from imports)
 *
 * ```ts
 * import { counted } from "./AddressLimit.service.ts"
 *
 * counted({ method: "POST", path: "/api/auth/sign-in/email" }) // => true
 * counted({ method: "POST", path: "/api/v1/imports/imp_1/commit" }) // => false
 * ```
 *
 * @category predicates
 */
export const counted = (request: { readonly method: string; readonly path: string }): boolean =>
  (request.method === "GET" && request.path === "/purchasing/api/desk") ||
  (request.method === "POST" && A.some(countedPaths, (pattern) => pattern.test(request.path)))

/** The 429 the limit answers with, encoded by the error's own schema as the app's other refusals are. */
const refused = HttpServerResponse.schemaJson(TooManyRequests)(TooManyRequests.make({}), {
  status: 429,
  headers: R.singleton("retry-after", `${Duration.toSeconds(addressWindow)}`)
}).pipe(
  Effect.catchTag("HttpBodyError", () =>
    Effect.die(Invariant.make({ message: "The 429 for too many attempts from an address did not encode" }))
  )
)

/**
 * The limit in front of every route, Better Auth's included. A counted request with a visitor address
 * (`cf-connecting-ip`, which Cloudflare sets and a visitor cannot) is counted under this app's own host and that
 * address, so two stages in one account do not share a count. A request with no such header did not come through
 * Cloudflare (a test, a local script): it is not counted.
 *
 * @category layers
 */
export const LimitedByAddress = HttpRouter.middleware(
  Effect.gen(function* () {
    const limit = yield* AddressLimit
    const limited: (
      httpEffect: Effect.Effect<HttpServerResponse.HttpServerResponse, Types.unhandled>
    ) => Effect.Effect<HttpServerResponse.HttpServerResponse, Types.unhandled, HttpServerRequest.HttpServerRequest> =
      Effect.fnUntraced(function* (
        httpEffect: Effect.Effect<HttpServerResponse.HttpServerResponse, Types.unhandled>
      ): Effect.fn.Return<HttpServerResponse.HttpServerResponse, Types.unhandled, HttpServerRequest.HttpServerRequest> {
        const request = yield* HttpServerRequest.HttpServerRequest
        const url = HttpServerRequest.toURL(request)
        const address = Headers.get(request.headers, "cf-connecting-ip")
        const key = O.all({ url, address }).pipe(
          O.filter(({ url }) => counted({ method: request.method, path: url.pathname })),
          O.map(({ url, address }) => `${url.host} ${address}`)
        )
        if (O.isNone(key)) return yield* httpEffect
        const within = yield* limit.take(key.value)
        if (within) return yield* httpEffect
        yield* Effect.logWarning("Refused: too many counted requests from one address")
        return yield* refused
      })
    return limited
  }),
  { global: true }
)
