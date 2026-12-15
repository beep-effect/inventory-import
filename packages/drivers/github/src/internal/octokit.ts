/**
 * The one place `@octokit/core` is constructed, and the one place its throwables become typed errors.
 *
 * **Details**
 *
 * `@octokit/rest` is deliberately not used. Route-keyed typing comes from `@octokit/types`' generated `Endpoints` map,
 * which `@octokit/core`'s `request` already consumes; the rest wrapper would add `plugin-request-log` (which this
 * package would immediately have to silence) plus a second, 1.4 MB spelling of the same endpoint types.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { constVoid, dual, flow } from "effect/Function"
import * as P from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Octokit } from "@octokit/core"
import { composePaginateRest } from "@octokit/plugin-paginate-rest"
import type { OctokitResponse } from "@octokit/types"

import { LiteralKit } from "@beep/schema/LiteralKit"
import * as O from "@beep/utils/Option"

import { GitHubError, GitHubErrorKind, readRateLimitHeaders } from "../GitHubError.rules.ts"
import { GitHubGraphQlError } from "../GraphQL.schema.ts"
import type { CredentialFingerprint, RetryableFailure } from "../Resilience.service.ts"
import {
  GitHubRateLimitResource,
  credentialFingerprint,
  RateLimitCredential,
  RateLimitObservation,
  RateLimitOutcome,
  RateLimitRequestKind,
  RateLimitSink,
  RateLimitSnapshot,
  RetryPolicySchema
} from "../Resilience.service.ts"
import { FetchFunction } from "../Rest.schema.ts"
import { headerNumber, headerString } from "./headers.ts"
import { $I } from "./identity.ts"
import type { PageSource } from "./paginate.ts"

/**
 * The request settings every GitHub options record shares: an Enterprise root, a replacement fetch, a user agent
 * suffix and the label of the rate-limit budget the requests spend.
 *
 * **Details**
 *
 * One record, spread into {@link TransportOptions} and the client and app options, so the three describe each
 * setting the same way. Every field is optional, and none is ever wire data.
 *
 * **Example** (Read the shared field names)
 *
 * ```ts
 * import * as R from "effect/Record"
 *
 * import { requestFields } from "./octokit.ts"
 *
 * R.keys(requestFields) // => ["baseUrl", "fetch", "userAgent", "budgetLabel"]
 * ```
 *
 * @category models
 */
export const requestFields = {
  baseUrl: S.optionalKey(S.String).pipe(
    S.annotateKey({ description: "A GitHub Enterprise API root, e.g. `https://github.acme.com/api/v3`." })
  ),
  /**
   * A replacement for the global `fetch`: octokit's own documented hook, and the seam a test drives the real request
   * path through.
   */
  fetch: S.optionalKey(FetchFunction).pipe(S.annotateKey({ description: "A replacement for the global fetch." })),
  userAgent: S.optionalKey(S.String).pipe(S.annotateKey({ description: "Appended to octokit's own user agent." })),
  /**
   * An opaque, non-secret label naming whose rate-limit budget the requests spend. Carried verbatim on every
   * rate-limit observation; never parsed, composed or sent in a header, and never a token.
   */
  budgetLabel: S.optionalKey(S.String).pipe(
    S.annotateKey({ description: "An opaque, non-secret label naming whose rate-limit budget this client spends." })
  )
}

/**
 * Transport authentication, retry behavior and HTTP overrides.
 *
 * **Details**
 *
 * Service options rather than wire data: every field's encoded side equals its decoded side, and
 * {@link makeTransport} takes {@link TransportOptions.Encoded} so a caller passes an object literal.
 *
 * **Example** (Describe an unauthenticated transport)
 *
 * ```ts
 * import * as P from "effect/Predicate"
 *
 * import { RetryPolicy } from "@beep/github/Resilience"
 *
 * import { TransportOptions } from "./octokit.ts"
 *
 * P.isUndefined(TransportOptions.make({ retry: RetryPolicy.none }).token) // => true
 * ```
 *
 * @category models
 */
export class TransportOptions extends S.Opaque<TransportOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    ...requestFields,
    retry: RetryPolicySchema.pipe(S.annotateKey({ description: "The resolved retry policy." })),
    /**
     * The bearer credential. Absent means **unauthenticated**, which GitHub serves at 60 requests per hour per IP: the
     * only call that legitimately wants it is the bot-user lookup, which rejects an app JWT.
     */
    token: S.String.pipe(
      S.Redacted,
      S.optionalKey,
      S.annotateKey({ description: "The bearer credential. Absent means unauthenticated." })
    ),
    /**
     * The kind of credential the token is. Absent means derived: a non-empty token is `Token`, no token or an empty
     * one is `Unauthenticated`.
     */
    credential: S.optionalKey(RateLimitCredential).pipe(
      S.annotateKey({ description: "The kind of credential the token is; derived from the token when absent." })
    )
  }).pipe(
    $I.annotate("TransportOptions", { description: "Transport authentication, retry behavior and HTTP overrides." })
  )
) {}

export declare namespace TransportOptions {
  /**
   * {@link TransportOptions} as it is encoded: the plain, unbranded options {@link makeTransport} accepts.
   *
   * @category models
   */
  export interface Encoded {
    readonly baseUrl?: string
    readonly fetch?: FetchFunction.Encoded
    readonly retry: RetryPolicySchema.Encoded
    readonly token?: Redacted.Redacted<string>
    readonly userAgent?: string
    readonly budgetLabel?: string
    readonly credential?: RateLimitCredential.Encoded
  }
}

/**
 * Holds the request operations and shared rate-limit state of a client layer.
 *
 * @category models
 */
export interface Transport {
  /** One GraphQL call: retried and classified. */
  readonly graphql: {
    /**
     * Data-last: the document and its variables first, then the operation name.
     *
     * **Example** (Name the operation last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { RetryPolicy } from "@beep/github/Resilience"
     *
     * import type { Transport } from "./octokit.ts"
     * import { makeTransport } from "./octokit.ts"
     *
     * const program = Effect.gen(function* () {
     *   const transport: Transport = yield* makeTransport({ retry: RetryPolicy.none })
     *   const viewer = transport.graphql("query { viewer { login } }", {})
     *   return yield* viewer("viewer")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      document: string,
      variables: Record<string, unknown>
    ): (operation: string) => Effect.Effect<unknown, GitHubGraphQlError>
    /**
     * Data-first: the operation name, the document and its variables in one call.
     *
     * **Example** (Build one GraphQL call)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { RetryPolicy } from "@beep/github/Resilience"
     *
     * import type { Transport } from "./octokit.ts"
     * import { makeTransport } from "./octokit.ts"
     *
     * const program = Effect.gen(function* () {
     *   const transport: Transport = yield* makeTransport({ retry: RetryPolicy.none })
     *   return yield* transport.graphql("viewer", "query { viewer { login } }", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    (
      operation: string,
      document: string,
      variables: Record<string, unknown>
    ): Effect.Effect<unknown, GitHubGraphQlError>
  }
  /** A single-use page cursor over a paginating route. */
  readonly pageSource: {
    /**
     * Data-last: the route and its parameters first, then the operation name.
     *
     * **Example** (Name the operation of a page cursor last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { RetryPolicy } from "@beep/github/Resilience"
     *
     * import type { Transport } from "./octokit.ts"
     * import { makeTransport } from "./octokit.ts"
     *
     * const program = Effect.gen(function* () {
     *   const transport: Transport = yield* makeTransport({ retry: RetryPolicy.none })
     *   const open = transport.pageSource("GET /repos/{owner}/{repo}/pulls", { owner: "o", repo: "r" })
     *   return Effect.isEffect(open("pulls").next)
     * })
     * Effect.runSync(program) // => true
     * ```
     */
    <A>(route: string, params: Record<string, unknown>): (operation: string) => PageSource<A>
    /**
     * Data-first: the operation name, the route and its parameters in one call.
     *
     * **Example** (Open a page cursor)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { RetryPolicy } from "@beep/github/Resilience"
     *
     * import type { Transport } from "./octokit.ts"
     * import { makeTransport } from "./octokit.ts"
     *
     * const program = Effect.gen(function* () {
     *   const transport: Transport = yield* makeTransport({ retry: RetryPolicy.none })
     *   const pulls = transport.pageSource("pulls", "GET /repos/{owner}/{repo}/pulls", { owner: "o", repo: "r" })
     *   return Effect.isEffect(pulls.next)
     * })
     * Effect.runSync(program) // => true
     * ```
     */
    <A>(operation: string, route: string, params: Record<string, unknown>): PageSource<A>
  }
  /** The most recent rate-limit headers seen, if any. */
  readonly rateLimit: Effect.Effect<O.Option<RateLimitSnapshot>>
  /** One request: retried, classified, with its rate-limit headers recorded. */
  readonly request: {
    /**
     * Data-last: the route and its parameters first, then the operation name.
     *
     * **Example** (Name the operation of a request last)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { RetryPolicy } from "@beep/github/Resilience"
     *
     * import type { Transport } from "./octokit.ts"
     * import { makeTransport } from "./octokit.ts"
     *
     * const program = Effect.gen(function* () {
     *   const transport: Transport = yield* makeTransport({ retry: RetryPolicy.none })
     *   const zen = transport.request<string>("GET /zen", {})
     *   return yield* zen("zen")
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    <A>(
      route: string,
      params: Record<string, unknown>
    ): (operation: string) => Effect.Effect<OctokitResponse<A>, GitHubError>
    /**
     * Data-first: the operation name, the route and its parameters in one call.
     *
     * **Example** (Build one request)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     *
     * import { RetryPolicy } from "@beep/github/Resilience"
     *
     * import type { Transport } from "./octokit.ts"
     * import { makeTransport } from "./octokit.ts"
     *
     * const program = Effect.gen(function* () {
     *   const transport: Transport = yield* makeTransport({ retry: RetryPolicy.none })
     *   return yield* transport.request<string>("zen", "GET /zen", {})
     * })
     * Effect.isEffect(program) // => true
     * ```
     */
    <A>(
      operation: string,
      route: string,
      params: Record<string, unknown>
    ): Effect.Effect<OctokitResponse<A>, GitHubError>
  }
}

class TransportFailure extends S.TaggedError<TransportFailure, { readonly brand: unique symbol }>(
  $I.id("TransportFailure")
)(
  "TransportFailure",
  {
    error: S.Defect().pipe(
      S.annotateKey({ description: "The original throwable, preserved for transport classification." })
    )
  },
  { description: "Carries an Octokit throwable until it is classified." }
) {}

type HeaderRecord = Readonly<Record<string, unknown>>

interface ObservedCall {
  readonly kind: RateLimitRequestKind
  readonly operation: string
}

interface RecordMeta extends ObservedCall {
  readonly outcome: RateLimitOutcome
  readonly status: number
}

interface GraphqlAnswer {
  readonly data: unknown
  readonly headers: HeaderRecord | undefined
}

type RetriableError = RetryableFailure.Encoded & { readonly kind: string }

interface FingerprintFacts {
  readonly budgetLabel: O.Option<string>
  readonly credential: RateLimitCredential
  readonly observed: boolean
  readonly token: Redacted.Redacted<string> | undefined
}

const SINK_TIMEOUT = Duration.millis(250)

const DEFAULT_RESOURCE: Readonly<Record<RateLimitRequestKind, GitHubRateLimitResource>> = {
  Rest: GitHubRateLimitResource.Enum.unknown,
  Graphql: GitHubRateLimitResource.Enum.graphql
}

const SILENT_LOG = {
  debug: constVoid,
  info: constVoid,
  warn: constVoid,
  error: constVoid
}

// The unwrapped token is octokit's `auth`: `@octokit/auth-token` sends `bearer` for a three-segment JWT and `token`
// otherwise, exactly the split between an app JWT and an installation token, so the App path needs no auth strategy
// of its own. The raw string reaches octokit only, and octokit's console logging is silenced.
const makeOctokit = (options: TransportOptions.Encoded): Octokit =>
  new Octokit({
    ...O.getSomesStruct({ auth: O.map(O.fromUndefinedOr(options.token), Redacted.value) }),
    ...O.getSomesStruct({ baseUrl: O.fromUndefinedOr(options.baseUrl) }),
    ...O.getSomesStruct({ userAgent: O.fromUndefinedOr(options.userAgent) }),
    ...O.getSomesStruct({ request: O.map(O.fromUndefinedOr(options.fetch), (fetch) => ({ fetch })) }),
    log: SILENT_LOG
  })

const credentialOfToken = (token: Redacted.Redacted<string> | undefined): RateLimitCredential =>
  O.exists(O.fromUndefinedOr(token), flow(Redacted.value, Str.isNonEmpty))
    ? RateLimitCredential.Enum.Token
    : RateLimitCredential.Enum.Unauthenticated

const fingerprintOf = (facts: FingerprintFacts): Effect.Effect<O.Option<CredentialFingerprint>> =>
  facts.observed &&
  RateLimitCredential.is.Token(facts.credential) &&
  !O.exists(facts.budgetLabel, Str.startsWith("app:")) &&
  P.isNotUndefined(facts.token)
    ? credentialFingerprint(facts.token).pipe(Effect.asSome)
    : Effect.succeedNone

/**
 * Build a transport over a freshly constructed octokit instance.
 *
 * **Details**
 *
 * The rate-limit cell lives here, in the closure of the layer that writes it, so the writer and the reader can never
 * see different cells.
 *
 * Interrupting a call's fiber aborts its HTTP request: the `AbortSignal` `Effect.tryPromise` supplies is threaded
 * into octokit's `request.signal`.
 *
 * GraphQL rate-limit headers are observed on success too, although `@octokit/graphql` keeps response headers only on
 * a failure: each attempt runs on an octokit of its own whose `after` hook keeps the headers of the response it
 * answered with, whichever fetch served it (the caller's per-request `request.fetch`, then `options.fetch`, then the
 * global one, read at call time).
 *
 * A REST `POST` or `PATCH`, or a GraphQL mutation, is retried only when it failed rate-limited: GitHub refuses a
 * rate-limited request before doing anything, but an ambiguous transport failure may follow a write GitHub already
 * applied, and retrying it risks a second comment, reply or object. Reads and idempotent writes keep the full
 * policy.
 *
 * **Example** (Read the initial rate-limit state without a request)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as O from "effect/Option"
 *
 * import { RetryPolicy } from "@beep/github/Resilience"
 *
 * import { makeTransport } from "./octokit.ts"
 *
 * const program = Effect.gen(function* () {
 *   const transport = yield* makeTransport({ retry: RetryPolicy.default })
 *   const rateLimit = yield* transport.rateLimit
 *   return O.isNone(rateLimit)
 * })
 * Effect.runSync(program) // => true
 * ```
 *
 * @category constructors
 */
export const makeTransport = Effect.fn("OctokitTransport.make")(function* (
  options: TransportOptions.Encoded
): Effect.fn.Return<Transport> {
  const octokit = makeOctokit(options)
  const snapshot = yield* Ref.make(O.none<RateLimitSnapshot>())
  const sink = yield* RateLimitSink
  const policy = options.retry
  const budgetLabel = O.fromUndefinedOr(options.budgetLabel)
  const credential = P.isUndefined(options.credential) ? credentialOfToken(options.token) : options.credential
  const observed = sink !== Context.get(Context.empty(), RateLimitSink)
  const fingerprint = yield* fingerprintOf({ observed, credential, budgetLabel, token: options.token })

  const record: {
    (meta: RecordMeta): (headers: HeaderRecord | undefined) => Effect.Effect<void>
    (headers: HeaderRecord | undefined, meta: RecordMeta): Effect.Effect<void>
  } = dual(
    2,
    Effect.fnUntraced(function* (headers: HeaderRecord | undefined, meta: RecordMeta): Effect.fn.Return<void> {
      const raw = readRateLimitHeaders(headers)
      if (O.isNone(raw)) return
      const parsed = yield* RateLimitSnapshot.decodeEffect({
        resource: DEFAULT_RESOURCE[meta.kind],
        ...raw.value
      }).pipe(Effect.option)
      if (O.isNone(parsed)) return
      yield* Ref.set(snapshot, parsed)
      const at = yield* DateTime.now
      const observation = RateLimitObservation.make({
        snapshot: parsed.value,
        budgetLabel,
        credential,
        fingerprint,
        at,
        ...meta
      })
      yield* sink.record(observation).pipe(
        Effect.timeoutOption(SINK_TIMEOUT),
        Effect.asVoid,
        Effect.catchCause((cause) => Effect.logDebug("github.rateLimitSink", cause))
      )
    })
  )

  const attempt: {
    <E>(
      observed: ObservedCall,
      classify: (error: unknown, nowMillis: number) => E
    ): <A>(call: Effect.Effect<A, TransportFailure>) => Effect.Effect<A, E>
    <A, E>(
      call: Effect.Effect<A, TransportFailure>,
      observed: ObservedCall,
      classify: (error: unknown, nowMillis: number) => E
    ): Effect.Effect<A, E>
  } = dual(
    3,
    <A, E>(
      call: Effect.Effect<A, TransportFailure>,
      observed: ObservedCall,
      classify: (error: unknown, nowMillis: number) => E
    ): Effect.Effect<A, E> =>
      call.pipe(
        Effect.catch(
          Effect.fnUntraced(function* (failure: TransportFailure): Effect.fn.Return<never, E> {
            const now = yield* Clock.currentTimeMillis
            const classified = classify(failure.error, now)
            const headers = readThrownHeaders(failure.error)
            yield* record(headers, {
              ...observed,
              status: thrownStatus(failure.error),
              outcome: outcomeOf(failure.error, headers)
            })
            return yield* Effect.fail(classified)
          })
        )
      )
  )

  const withRetry: {
    (
      operation: string,
      write: WriteSafety
    ): <A, E extends RetriableError>(effect: Effect.Effect<A, E>) => Effect.Effect<A, E>
    <A, E extends RetriableError>(
      effect: Effect.Effect<A, E>,
      operation: string,
      write: WriteSafety
    ): Effect.Effect<A, E>
  } = dual(
    3,
    <A, E extends RetriableError>(
      effect: Effect.Effect<A, E>,
      operation: string,
      write: WriteSafety
    ): Effect.Effect<A, E> => {
      const retriable = (error: E): boolean =>
        policy.retries(error) && (WriteSafety.is.Idempotent(write) || GitHubErrorKind.is.RateLimited(error.kind))
      return effect.pipe(
        Effect.tapError((error) =>
          retriable(error)
            ? Effect.logDebug("github.retry").pipe(Effect.annotateLogs("reference", operation))
            : Effect.void
        ),
        Effect.retry({ schedule: policy.schedule<E>(), while: retriable })
      )
    }
  )

  const restAttempt: {
    (operation: string): <A>(call: Effect.Effect<A, TransportFailure>) => Effect.Effect<A, GitHubError>
    <A>(call: Effect.Effect<A, TransportFailure>, operation: string): Effect.Effect<A, GitHubError>
  } = dual(2, <A>(call: Effect.Effect<A, TransportFailure>, operation: string): Effect.Effect<A, GitHubError> =>
    attempt(call, { operation, kind: RateLimitRequestKind.Enum.Rest }, (error, now) =>
      GitHubError.fromOctokit(operation, error, now)
    )
  )

  const request: Transport["request"] = dual(
    3,
    <A>(
      operation: string,
      route: string,
      params: Record<string, unknown>
    ): Effect.Effect<OctokitResponse<A>, GitHubError> =>
      Effect.tryPromise({
        try: (signal) =>
          octokit.request<A>({ ...octokitRouteOptions(route), ...withRequestOptions(params, { signal }) }),
        catch: (error) => TransportFailure.make({ error })
      }).pipe(
        restAttempt(operation),
        Effect.tap((response) => record(response.headers, restSuccess(operation, response.status))),
        withRetry(operation, writeSafetyOfRoute(route))
      )
  )

  // The paginator's iterator advances its cursor only on a successful page, so retrying `next()` re-requests that
  // page rather than skipping it, and it carries GitHub's `total_commits` continuation, `{ total_count, items }`
  // envelope and empty-repository 409. It keeps only method, url and headers between pages, so a `request` wrap hook
  // restores each attempt's signal and per-request options, updating the options object it is given in place, since
  // the wrappers around it (the auth hook included) hold that object.
  const pageSource: Transport["pageSource"] = dual(
    3,
    <A>(operation: string, route: string, params: Record<string, unknown>): PageSource<A> => {
      const paginationOctokit = makeOctokit(options)
      let currentSignal: AbortSignal | undefined
      paginationOctokit.hook.wrap("request", (send, pageOptions) => {
        pageOptions.request = {
          ...pageOptions.request,
          ...requestOptions(params),
          ...O.getSomesStruct({ signal: O.fromUndefinedOr(currentSignal) })
        }
        return send(pageOptions)
      })
      const pages: AsyncIterable<OctokitResponse<ReadonlyArray<A>>> = composePaginateRest.iterator(
        paginationOctokit,
        route,
        params
      )
      const iterator = pages[Symbol.asyncIterator]()
      let finished = false
      const pageOf = (
        result: IteratorResult<OctokitResponse<ReadonlyArray<A>>>
      ): Effect.Effect<O.Option<ReadonlyArray<A>>> => {
        if (result.done === true || P.isUndefined(result.value)) {
          finished = true
          return Effect.succeedNone
        }
        const response = result.value
        return record(response.headers, restSuccess(operation, response.status)).pipe(Effect.as(O.some(response.data)))
      }
      const nextPage = Effect.tryPromise({
        try: (signal) => {
          currentSignal = signal
          return iterator.next()
        },
        catch: (error) => TransportFailure.make({ error })
      }).pipe(restAttempt(operation), Effect.flatMap(pageOf), withRetry(operation, WriteSafety.Enum.Idempotent))
      const next: PageSource<A>["next"] = Effect.suspend(() => (finished ? Effect.succeedNone : nextPage))
      return { next }
    }
  )

  const answered: {
    (variables: Record<string, unknown>): (document: string) => Effect.Effect<GraphqlAnswer, TransportFailure>
    (document: string, variables: Record<string, unknown>): Effect.Effect<GraphqlAnswer, TransportFailure>
  } = dual(2, (document: string, variables: Record<string, unknown>): Effect.Effect<GraphqlAnswer, TransportFailure> =>
    Effect.suspend(() => {
      const graphqlOctokit = makeOctokit(options)
      let seen: HeaderRecord | undefined
      graphqlOctokit.hook.after("request", (response) => {
        seen = response.headers
      })
      return Effect.tryPromise({
        try: (signal) => graphqlOctokit.graphql<unknown>(document, withRequestOptions(variables, { signal })),
        catch: (error) => TransportFailure.make({ error })
      }).pipe(Effect.map((data): GraphqlAnswer => ({ data, headers: seen })))
    })
  )

  const graphql: Transport["graphql"] = dual(
    3,
    (
      operation: string,
      document: string,
      variables: Record<string, unknown>
    ): Effect.Effect<unknown, GitHubGraphQlError> =>
      attempt(answered(document, variables), { operation, kind: RateLimitRequestKind.Enum.Graphql }, (error, now) =>
        GitHubGraphQlError.fromThrowable(operation, error, now)
      ).pipe(
        Effect.tap((answer) =>
          record(answer.headers, {
            operation,
            kind: RateLimitRequestKind.Enum.Graphql,
            status: 200,
            outcome: RateLimitOutcome.Enum.Ok
          })
        ),
        Effect.map((answer) => answer.data),
        withRetry(operation, writeSafetyOfDocument(document))
      )
  )

  const rateLimit: Transport["rateLimit"] = Ref.get(snapshot)

  return { graphql, pageSource, rateLimit, request }
})

const restSuccess: {
  (status: number): (operation: string) => RecordMeta
  (operation: string, status: number): RecordMeta
} = dual(2, (operation: string, status: number): RecordMeta => ({
  operation,
  kind: RateLimitRequestKind.Enum.Rest,
  status,
  outcome: status === 304 ? RateLimitOutcome.Enum.NotModified : RateLimitOutcome.Enum.Ok
}))

const thrownGraphqlEntries = (error: unknown): ReadonlyArray<HeaderRecord> =>
  P.isObject(error) && A.isArray(error.errors) ? A.filter(error.errors, P.isObject) : []

const thrownStatus = (error: unknown): number => {
  if (P.isObject(error) && P.isNumber(error.status)) return error.status
  return A.isReadonlyArrayNonEmpty(thrownGraphqlEntries(error)) ? 200 : 0
}

const thrownMessages = (error: unknown): ReadonlyArray<string> => {
  if (!P.isObject(error)) return []
  const response = error.response
  const data = P.isObject(response) ? response.data : undefined
  const entryMessages = A.map(thrownGraphqlEntries(error), (entry) => entry.message)
  const messages = A.appendAll([error.message, P.isObject(data) ? data.message : undefined], entryMessages)
  return A.filter(messages, P.isString)
}

const SECONDARY_RATE_LIMIT = /\bsecondary rate\b/iu

interface ThrownFacts {
  readonly graphqlErrors: boolean
  readonly graphqlTypes: ReadonlyArray<unknown>
  readonly remaining: number | undefined
  readonly retryAfter: boolean
  readonly secondaryMessage: boolean
  readonly status: number
}

const isLimitStatus = (status: number): boolean => status === 403 || status === 429

const OUTCOME_RULES: ReadonlyArray<readonly [(facts: ThrownFacts) => boolean, RateLimitOutcome]> = [
  [(facts) => isLimitStatus(facts.status) && facts.remaining === 0, RateLimitOutcome.Enum.RateLimited],
  [
    (facts) => facts.status === 429 || (facts.status === 403 && facts.retryAfter),
    RateLimitOutcome.Enum.SecondaryLimited
  ],
  [
    (facts) => (facts.status === 403 || facts.graphqlErrors) && facts.secondaryMessage,
    RateLimitOutcome.Enum.SecondaryLimited
  ],
  [(facts) => A.contains(facts.graphqlTypes, "RATE_LIMITED"), RateLimitOutcome.Enum.RateLimited],
  [(facts) => facts.status === 304, RateLimitOutcome.Enum.NotModified]
]

const outcomeOf: {
  (headers: HeaderRecord | undefined): (error: unknown) => RateLimitOutcome
  (error: unknown, headers: HeaderRecord | undefined): RateLimitOutcome
} = dual(2, (error: unknown, headers: HeaderRecord | undefined): RateLimitOutcome => {
  const entries = thrownGraphqlEntries(error)
  const facts: ThrownFacts = {
    status: thrownStatus(error),
    remaining: headerNumber(headers, "x-ratelimit-remaining"),
    retryAfter: P.isNotUndefined(headerString(headers, "retry-after")),
    graphqlTypes: A.map(entries, (entry) => entry.type),
    graphqlErrors: A.isReadonlyArrayNonEmpty(entries),
    secondaryMessage: A.some(thrownMessages(error), (message) => SECONDARY_RATE_LIMIT.test(message))
  }
  return A.findFirst(OUTCOME_RULES, ([applies]) => applies(facts)).pipe(
    O.match({ onNone: () => RateLimitOutcome.Enum.Error, onSome: ([, outcome]) => outcome })
  )
})

const WriteSafety = LiteralKit(["Idempotent", "NonIdempotent"]).pipe(
  $I.annotate("WriteSafety", { description: "Whether a request may be repeated after an ambiguous failure." })
)

type WriteSafety = typeof WriteSafety.Type

const METHOD_SPELLINGS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^DELETE$/iu, "DELETE"],
  [/^GET$/iu, "GET"],
  [/^HEAD$/iu, "HEAD"],
  [/^PATCH$/iu, "PATCH"],
  [/^POST$/iu, "POST"],
  [/^PUT$/iu, "PUT"]
]

const canonicalMethod = (word: string): string =>
  A.findFirst(METHOD_SPELLINGS, ([spelling]) => spelling.test(word)).pipe(
    O.match({ onNone: () => word, onSome: ([, method]) => method })
  )

interface RouteOptions {
  readonly method?: string
  readonly url: string
}

const octokitRouteOptions = (route: string): RouteOptions => {
  const parts = Str.split(route, " ")
  const methodOrUrl = A.headNonEmpty(parts)
  return A.get(parts, 1).pipe(
    O.filter(Str.isNonEmpty),
    O.match({
      onNone: (): RouteOptions => ({ url: methodOrUrl }),
      onSome: (url): RouteOptions => ({ method: canonicalMethod(methodOrUrl), url })
    })
  )
}

const NON_IDEMPOTENT_METHOD = /^(?:POST|PATCH)$/iu

const writeSafetyOfRoute = (route: string): WriteSafety => {
  const method = octokitRouteOptions(route).method
  return P.isNotUndefined(method) && NON_IDEMPOTENT_METHOD.test(method)
    ? WriteSafety.Enum.NonIdempotent
    : WriteSafety.Enum.Idempotent
}

const MUTATION_OPERATION = /(?:^|\})(?:\s|#[^\n]*\n)*mutation\b/u

const writeSafetyOfDocument = (document: string): WriteSafety =>
  MUTATION_OPERATION.test(document) ? WriteSafety.Enum.NonIdempotent : WriteSafety.Enum.Idempotent

const requestOptions = (params: Readonly<Record<string, unknown>>): object =>
  P.isObjectKeyword(params.request) && !P.isFunction(params.request) ? params.request : {}

const withRequestOptions: {
  (extra: Record<string, unknown>): (params: Record<string, unknown>) => Record<string, unknown>
  (params: Record<string, unknown>, extra: Record<string, unknown>): Record<string, unknown>
} = dual(2, (params: Record<string, unknown>, extra: Record<string, unknown>): Record<string, unknown> => ({
  ...params,
  request: { ...requestOptions(params), ...extra }
}))

const readThrownHeaders = (error: unknown): HeaderRecord | undefined => {
  if (!P.isObject(error)) return undefined
  const response = error.response
  const headers = P.isObject(response) ? response.headers : undefined
  if (A.isArray(headers)) return undefined
  if (P.isObject(headers)) return headers
  return P.isObject(error.headers) ? error.headers : undefined
}
