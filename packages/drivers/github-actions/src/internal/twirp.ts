/**
 * The Twirp JSON transport the results backend speaks: one RPC with its retry policy, the conflict sentinel, the
 * structural failure every caller maps into its own error, and readers for fields the backend spells two ways.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import type * as Redacted from "effect/Redacted"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpClientRequest from "effect/http/HttpClientRequest"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./identity.ts"

/**
 * The stage a failed RPC stopped at: the transport, the HTTP status, or decoding the JSON body.
 *
 * **Example** (Name the stage of a failed RPC)
 *
 * ```ts
 * import { TwirpFailureKind } from "./twirp.ts"
 *
 * TwirpFailureKind.is.Status("Status") // => true
 * ```
 *
 * @see {@link TwirpFailureKind.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const TwirpFailureKind = LiteralKit(["Transport", "Status", "Malformed"]).pipe(
  $I.annotate("TwirpFailureKind", {
    description: "The stage a failed RPC stopped at: the transport, the HTTP status, or decoding the JSON body."
  })
)

export type TwirpFailureKind = typeof TwirpFailureKind.Type

export declare namespace TwirpFailureKind {
  /**
   * {@link TwirpFailureKind} as it is encoded.
   *
   * @see {@link TwirpFailureKind} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "Transport" | "Status" | "Malformed"
}

const TwirpFailureFields = {
  method: S.String.pipe(S.annotateKey({ description: "The RPC that failed." })),
  status: S.optionalKey(S.Finite).pipe(
    S.annotateKey({
      description: "The finite HTTP status, when present; an explicit undefined is rejected."
    })
  ),
  cause: S.optionalKey(S.Unknown).pipe(
    S.annotateKey({
      description: "The underlying failure, when present; explicit undefined is accepted."
    })
  )
}

/**
 * Returned instead of a failure when the backend answers HTTP 409.
 *
 * **Details**
 *
 * A conflict means "this already exists", which is a success for a save and a miss for a lookup: two different
 * answers that the caller has to choose between, so the transport hands back a sentinel rather than deciding.
 *
 * **Example** (Recognize the shared conflict sentinel)
 *
 * ```ts
 * import { CONFLICT } from "./twirp.ts"
 *
 * Symbol.keyFor(CONFLICT) // => "@effected/github-actions/twirp/conflict"
 * ```
 *
 * @category constants
 */
export const CONFLICT: unique symbol = Symbol.for("@effected/github-actions/twirp/conflict")

/**
 * A decoded body, or {@link CONFLICT}.
 *
 * @category models
 */
export type TwirpResult<T> = T | typeof CONFLICT

/**
 * Why an RPC did not produce a body.
 *
 * **Details**
 *
 * Structural rather than a formatted string. Deciding retryability by testing a message for `"HTTP 503"` or
 * `"ECONNRESET"` makes a reworded message a silent policy change.
 *
 * **Example** (Classify an unsupported HTTP status)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 *
 * import { TwirpFailure } from "./twirp.ts"
 *
 * const status = S.decodeEffect(TwirpFailure)({ kind: "Status", method: "CreateCacheEntry", status: 503 }).pipe(
 *   Effect.map((failure) => failure.status)
 * )
 * Effect.runSync(status) // => 503
 * ```
 *
 * @see {@link TwirpFailure.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const TwirpFailure = TwirpFailureKind.mapMembers(([transport, status, malformed]) => [
  S.Struct({
    ...TwirpFailureFields,
    kind: transport.pipe(S.annotateKey({ description: "The request never completed." }))
  }),
  S.Struct({
    ...TwirpFailureFields,
    kind: status.pipe(S.annotateKey({ description: "The backend returned an unsupported HTTP status." }))
  }),
  S.Struct({
    ...TwirpFailureFields,
    kind: malformed.pipe(S.annotateKey({ description: "The successful response was not JSON." }))
  })
]).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("TwirpFailure", {
    description: "Why an RPC did not produce a body."
  })
)

export type TwirpFailure = typeof TwirpFailure.Type

export declare namespace TwirpFailure {
  /**
   * {@link TwirpFailure} as it is encoded.
   *
   * @see {@link TwirpFailure} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | {
        readonly kind: "Transport"
        readonly method: string
        readonly status?: number
        readonly cause?: unknown
      }
    | {
        readonly kind: "Status"
        readonly method: string
        readonly status?: number
        readonly cause?: unknown
      }
    | {
        readonly kind: "Malformed"
        readonly method: string
        readonly status?: number
        readonly cause?: unknown
      }
}

/**
 * The error fields a {@link TwirpFailure} contributes to a caller's own error class. The cache, artifact and
 * blob-store errors all carry `reason`, `status`, `detail` and `cause` under the same names, so each spreads this and
 * adds its own identifier.
 *
 * **Example** (Map a refused RPC into error fields)
 *
 * ```ts
 * import { twirpFailureFields } from "./twirp.ts"
 *
 * twirpFailureFields({ method: "CreateCacheEntry", kind: "Status", status: 403 }).reason // => "Refused"
 * ```
 *
 * @category converting
 */
export const twirpFailureFields = (
  failure: TwirpFailure
):
  | { readonly reason: "Refused"; readonly detail: string; readonly status?: number }
  | { readonly reason: "Unreachable"; readonly detail: string; readonly cause?: unknown } => {
  const unreachable = (
    unanswered: TwirpFailure
  ): { readonly reason: "Unreachable"; readonly detail: string; readonly cause?: unknown } => {
    const detail = `${unanswered.method} did not answer with a Twirp body`
    return P.isUndefined(unanswered.cause)
      ? { reason: "Unreachable", detail }
      : { reason: "Unreachable", detail, cause: unanswered.cause }
  }
  return TwirpFailure.match(failure, {
    Status: (
      refused: TwirpFailure
    ): { readonly reason: "Refused"; readonly detail: string; readonly status?: number } =>
      P.isUndefined(refused.status)
        ? { reason: "Refused", detail: refused.method }
        : { reason: "Refused", detail: refused.method, status: refused.status },
    Transport: unreachable,
    Malformed: unreachable
  })
}

/**
 * Whether retrying could plausibly help.
 *
 * **Details**
 *
 * A transport fault never completed, so nothing was observed; `408`, `429` and `5xx` are the backend saying "later".
 * Everything else (a `400`, a `403`, a body that is not JSON) is the backend saying "never", and retrying it four
 * times only makes a broken call take half a minute to fail.
 *
 * **Example** (Distinguish transient and malformed failures)
 *
 * ```ts
 * import { isRetryable } from "./twirp.ts"
 *
 * isRetryable({ method: "CreateCacheEntry", kind: "Status", status: 503 }) // => true
 * isRetryable({ method: "CreateCacheEntry", kind: "Malformed" }) // => false
 * ```
 *
 * @category predicates
 */
export const isRetryable = (failure: TwirpFailure): boolean =>
  TwirpFailure.match(failure, {
    Transport: () => true,
    Malformed: () => false,
    Status: ({ status }: TwirpFailure) =>
      P.isNotUndefined(status) && (status >= 500 || status === 408 || status === 429)
  })

// Retries after the first attempt, on the exponential schedule below.
const RETRIES = 4

/**
 * One Twirp request: the client that sends it, where, as whom, and the body.
 *
 * **Example** (List a request's fields)
 *
 * ```ts
 * import * as R from "effect/Record"
 *
 * import { TwirpCall } from "./twirp.ts"
 *
 * R.keys(TwirpCall.fields) // => ["http", "baseUrl", "service", "token", "method", "body"]
 * ```
 *
 * @see {@link TwirpCall.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TwirpCall extends S.Opaque<TwirpCall, { readonly brand: unique symbol }>()(
  S.Struct({
    http: S.declare<HttpClient.HttpClient>(HttpClient.isHttpClient).pipe(
      S.annotateKey({ description: "The HTTP client that sends the request." })
    ),
    baseUrl: S.String.pipe(S.annotateKey({ description: "The results backend root, with its trailing slash." })),
    service: S.String.pipe(S.annotateKey({ description: "The fully qualified Twirp service." })),
    token: S.Redacted(S.String).pipe(S.annotateKey({ description: "The runtime bearer token." })),
    method: S.String.pipe(S.annotateKey({ description: "The RPC method name." })),
    body: S.Record(S.String, S.Unknown).pipe(S.annotateKey({ description: "The JSON request body." }))
  }).pipe(
    $I.annotate("TwirpCall", {
      description: "One Twirp request: the client that sends it, where, as whom, and the body."
    })
  )
) {}

export declare namespace TwirpCall {
  /**
   * {@link TwirpCall} as it is encoded.
   *
   * @see {@link TwirpCall} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly http: HttpClient.HttpClient
    readonly baseUrl: string
    readonly service: string
    readonly token: Redacted.Redacted<string>
    readonly method: string
    readonly body: { readonly [x: string]: unknown }
  }

  /**
   * The field values {@link twirpCall} takes: a live client and an already redacted token, so nothing is re-validated
   * per request.
   *
   * @category models
   */
  export interface Admitted {
    readonly http: HttpClient.HttpClient
    readonly baseUrl: string
    readonly service: string
    readonly token: Redacted.Redacted<string>
    readonly method: string
    readonly body: { readonly [x: string]: unknown }
  }
}

/**
 * A Twirp RPC: `POST <baseUrl>twirp/<service>/<method>` with a JSON body.
 *
 * **Details**
 *
 * Retry is applied here, not by each caller, so no protocol can be shipped without it. A non-retryable failure never
 * sleeps, which is what keeps the ordinary failure tests clock-free.
 *
 * **Gotchas**
 *
 * Cache, artifact and blob-store protocols share this JSON transport, service-segment routing, conflict sentinel and
 * retry policy. Each caller maps a `TwirpFailure` to its own operation error. Keep the runtime token redacted:
 * `bearerToken` renders it only at the request boundary.
 *
 * **Example** (Construct an authenticated Twirp call)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as HttpClient from "effect/http/HttpClient"
 * import * as Redacted from "effect/Redacted"
 *
 * import { twirpCall } from "./twirp.ts"
 *
 * const program = Effect.flatMap(HttpClient.HttpClient, (http) =>
 *   twirpCall({
 *     http,
 *     baseUrl: "https://results.example.com/",
 *     service: "github.actions.results.api.v1.CacheService",
 *     token: Redacted.make("example-token"),
 *     method: "CreateCacheEntry",
 *     body: { key: "build-cache" }
 *   })
 * )
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category programs
 */
export const twirpCall = Effect.fnUntraced(
  function* (options: TwirpCall.Admitted): Effect.fn.Return<TwirpResult<unknown>, TwirpFailure> {
    const { baseUrl, body, http, method, service, token } = options
    const request = HttpClientRequest.post(`${baseUrl}twirp/${service}/${method}`).pipe(
      HttpClientRequest.bearerToken(token),
      HttpClientRequest.bodyJsonUnsafe(body)
    )
    const response = yield* http
      .execute(request)
      .pipe(Effect.mapError((cause): TwirpFailure => ({ method, kind: "Transport", cause })))
    if (response.status === 409) {
      return CONFLICT
    }
    if (response.status < 200 || response.status >= 300) {
      return yield* Effect.fail<TwirpFailure>({ method, kind: "Status", status: response.status })
    }
    return yield* response.json.pipe(Effect.mapError((cause): TwirpFailure => ({ method, kind: "Malformed", cause })))
  },
  Effect.retry({ schedule: Schedule.exponential("3 seconds", 1.5), times: RETRIES, while: isRetryable })
)

const hasField: {
  <Key extends string>(body: object, key: Key): body is object & Record<Key, unknown>
  <Key extends string>(key: Key): (body: object) => body is object & Record<Key, unknown>
} = dual(2, <Key extends string>(body: object, key: Key): body is object & Record<Key, unknown> => key in body)

const ownField: {
  (body: object, key: string): unknown
  (key: string): (body: object) => unknown
} = dual(2, (body: object, key: string): unknown => (hasField(body, key) ? body[key] : undefined))

/**
 * Read a Twirp JSON field under either spelling.
 *
 * **Details**
 *
 * The backend is an internal GitHub protocol reverse-engineered from `actions/toolkit`, and the two halves of it do
 * not agree: protobuf JSON emits `signedUploadUrl` while the cache RPCs have been observed emitting
 * `signed_upload_url`. Reading both costs one function and removes a class of failure that presents as "the cache
 * silently never hits". The camel-case spelling wins when it holds a value that is neither null nor undefined.
 *
 * @category getters
 */
export const field: {
  /**
   * Data-first: the body and the camel-case field name.
   *
   * **Example** (Read a snake-case backend field)
   *
   * ```ts
   * import { field } from "./twirp.ts"
   *
   * field({ signed_upload_url: "https://example.com/upload" }, "signedUploadUrl") // => "https://example.com/upload"
   * ```
   */
  (body: unknown, name: string): unknown
  /**
   * Data-last: the camel-case field name, giving a reader of bodies.
   *
   * **Example** (Read a camel-case backend field in a pipe)
   *
   * ```ts
   * import { field } from "./twirp.ts"
   *
   * field("ok")({ ok: true }) // => true
   * ```
   */
  (name: string): (body: unknown) => unknown
} = dual(2, (body: unknown, name: string): unknown => {
  if (!P.isObjectOrArray(body)) {
    return undefined
  }
  const camel = ownField(body, name)
  return P.isNotNullish(camel) ? camel : ownField(body, Str.camelToSnake(name))
})

/**
 * {@link field}, as a string, or `undefined` when absent or empty.
 *
 * @category getters
 */
export const stringField: {
  /**
   * Data-first: the body and the camel-case field name.
   *
   * **Example** (Accept a snake-case string field)
   *
   * ```ts
   * import { stringField } from "./twirp.ts"
   *
   * stringField({ signed_upload_url: "https://example.com/upload" }, "signedUploadUrl")
   * // => "https://example.com/upload"
   * ```
   */
  (body: unknown, name: string): string | undefined
  /**
   * Data-last: the camel-case field name, giving a reader of bodies.
   *
   * **Example** (Reject an empty string field)
   *
   * ```ts
   * import { stringField } from "./twirp.ts"
   *
   * stringField("signedUploadUrl")({ signedUploadUrl: "" }) // => undefined
   * ```
   */
  (name: string): (body: unknown) => string | undefined
} = dual(2, (body: unknown, name: string): string | undefined => {
  const value = field(body, name)
  return P.isString(value) && Str.isNonEmpty(value) ? value : undefined
})

/**
 * Whether a Twirp response carries `ok: true`.
 *
 * **Example** (Require a literal success flag)
 *
 * ```ts
 * import { isOk } from "./twirp.ts"
 *
 * isOk({ ok: true }) // => true
 * isOk({ ok: "true" }) // => false
 * ```
 *
 * @category predicates
 */
export const isOk = (body: unknown): boolean => field(body, "ok") === true
