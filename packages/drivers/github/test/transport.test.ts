import { assert, describe, it, vi } from "@effect/vitest"
import { assertFailure, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import { Octokit } from "@octokit/core"
import type { OctokitResponse } from "@octokit/types"

import { GitHubError } from "@beep/github/GitHubError"
import { GitHubGraphQlError } from "@beep/github/GraphQL"
import type { RateLimitObservation, RateLimitSinkShape } from "@beep/github/Resilience"
import { GitHubRateLimitResource, RateLimitSink, RateLimitSnapshot, RetryPolicy } from "@beep/github/Resilience"
import { LiteralKit } from "@beep/schema/LiteralKit"

import type { Transport, TransportOptions } from "../src/internal/octokit.ts"
import { makeTransport } from "../src/internal/octokit.ts"
import type { Reply } from "./support/fixtures.ts"
import { linkNext, rateLimitHeaders, scriptedFetch } from "./support/fixtures.ts"

class AnswerResponse extends S.Opaque<AnswerResponse, { readonly brand: unique symbol }>()(
  S.Struct({ answer: S.Finite })
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

class SinkDefect extends S.TaggedError<SinkDefect, { readonly brand: unique symbol }>()("SinkDefect", {}) {}

/** Which transport member a case drives. */
const Mode = LiteralKit(["Request", "Pagination", "Graphql"])
type Mode = typeof Mode.Type

/** Which header carries an oversized delay. */
const DelayHeader = LiteralKit(["RetryAfter", "Reset"])

const withoutRetries = (maxRetries: number): RetryPolicy =>
  RetryPolicy.make(Struct.assign(RetryPolicy.none, { maxRetries, baseDelay: Duration.zero, maxDelay: Duration.zero }))

const pendingFetch = () => {
  let aborts = 0
  const fetch = vi.fn<typeof globalThis.fetch>()
  fetch.mockImplementation((_input, init) => {
    init?.signal?.addEventListener(
      "abort",
      () => {
        aborts += 1
      },
      { once: true }
    )
    return vi.waitUntil(() => (init?.signal?.aborted === true ? new Response(null, { status: 499 }) : false), {
      timeout: 10_000,
      interval: 5
    })
  })
  const started = Effect.promise(() =>
    vi.waitUntil(() => (A.isReadonlyArrayNonEmpty(fetch.mock.calls) ? A.headNonEmpty(fetch.mock.calls) : false))
  )
  return { fetch, started, aborts: () => aborts }
}

describe("transport typed boundary and routes", () => {
  it.effect(
    "retains the caller's free response type and supports unknown decoding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError | S.SchemaError> {
      const script = scriptedFetch([{ status: 200, body: { answer: 42 } }])
      const transport = yield* makeTransport({ retry: RetryPolicy.none, fetch: script.fetch })
      const response: OctokitResponse<{ readonly answer: number }> = yield* transport.request<{
        readonly answer: number
      }>("typed", "GET /answer", {})
      const answer: number = response.data.answer
      assert.strictEqual(answer, 42)
      const unknownResponse: OctokitResponse<unknown> = yield* transport.request<unknown>("decoded", "/answer", {})
      const decoded = yield* AnswerResponse.decodeUnknownEffect(unknownResponse.data)
      assert.strictEqual(decoded.answer, 42)
    })
  )

  const routes: ReadonlyArray<readonly [string, Record<string, unknown>]> = [
    ["GET /repos/{owner}/{repo}", { owner: "o", repo: "r", q: "a b" }],
    ["/repos/:owner/:repo", { owner: "o", repo: "r" }],
    ["get /repos/{owner}/{repo}", { owner: "o", repo: "r" }],
    ["POST /ignored", { method: "GET", url: "/repos/{owner}/{repo}", owner: "o", repo: "r" }],
    ["GET /ignored", { method: undefined, url: undefined, q: "kept" }],
    ["GET  /ignored", { q: "kept" }],
    ["GET /answer ignored", { q: "kept" }],
    ["OPTIONS /answer", { data: { answer: 42 } }],
    ["GET https://example.invalid/answer", { headers: R.singleton("X-Custom", "yes"), request: { redirect: "manual" } }]
  ]
  for (const [route, params] of routes) {
    it.effect(
      `preserves Octokit route parsing and precedence: ${route}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
        const expected = scriptedFetch([{ status: 200, body: {} }])
        const actual = scriptedFetch([{ status: 200, body: {} }])
        const octokit = new Octokit({
          baseUrl: "https://enterprise.invalid/api/v3",
          userAgent: "transport-test",
          request: { fetch: expected.fetch }
        })
        yield* Effect.promise(() => octokit.request(route, { ...params }))
        const transport = yield* makeTransport({
          retry: RetryPolicy.none,
          baseUrl: "https://enterprise.invalid/api/v3",
          userAgent: "transport-test",
          fetch: actual.fetch
        })
        yield* transport.request<unknown>("route", route, params)
        assert.deepStrictEqual(actual.calls, expected.calls)
      })
    )
  }
})

describe("transport thrown headers and classification", () => {
  for (const seconds of ["9007199254741", "1e308"]) {
    for (const mode of DelayHeader.literals) {
      it.effect(
        `returns typed REST and GraphQL HTTP failures for oversized ${mode} ${seconds}`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
          const headers = DelayHeader.match(mode, {
            RetryAfter: (): Record<string, string> => ({ "retry-after": seconds }),
            Reset: (): Record<string, string> => ({ "x-ratelimit-remaining": "0", "x-ratelimit-reset": seconds })
          })
          const script = scriptedFetch([{ status: 429, body: { message: "limited" }, headers }])
          const transport = yield* makeTransport({ retry: RetryPolicy.default, fetch: script.fetch })
          const rest = yield* transport.request<unknown>("rest", "/answer", {}).pipe(Effect.flip)
          assertTrue(GitHubError.is(rest))
          assert.strictEqual(rest.kind, "RateLimited")
          assert.strictEqual(rest.status, 429)
          assert.strictEqual(rest.retryAfterMillis, Number.MAX_SAFE_INTEGER)
          assert.isDefined(rest.cause)
          assert.isFalse(RetryPolicy.default.retries(rest))
          assert.strictEqual(script.count(), 1)
          const graphql = yield* transport
            .graphql("graphql", "query { viewer { login } }", {})
            .pipe(Effect.asVoid, Effect.flip)
          assertTrue(GitHubGraphQlError.is(graphql))
          assert.strictEqual(graphql.kind, "RateLimited")
          assert.strictEqual(graphql.retryAfterMillis, Number.MAX_SAFE_INTEGER)
          assert.isDefined(graphql.cause)
          assert.isFalse(RetryPolicy.default.retries(graphql))
          assert.strictEqual(script.count(), 2)
        })
      )
    }
  }

  it.effect(
    "captures top-level headers from an HTTP-200 GraphQL error response",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const script = scriptedFetch([
        {
          status: 200,
          body: { data: { viewer: null }, errors: [{ message: "missing", type: "NOT_FOUND" }] },
          headers: rateLimitHeaders({ remaining: 12, limit: 5000, resetEpochSeconds: 1_700_000_090 })
        }
      ])
      const transport = yield* makeTransport({ retry: RetryPolicy.none, fetch: script.fetch })
      const error = yield* transport
        .graphql("viewer", "query { viewer { login } }", {})
        .pipe(Effect.asVoid, Effect.flip)
      assert.strictEqual(error.kind, "NotFound")
      assertSome(
        O.map(A.head(error.errors), (entry) => entry.message),
        "missing"
      )
      assert.isDefined(error.cause)
      const snapshot = yield* transport.rateLimit
      assertSome(
        snapshot,
        RateLimitSnapshot.make({ remaining: 12, limit: 5000, resetEpochSeconds: 1_700_000_090, resource: "graphql" })
      )
      assert.strictEqual(script.count(), 1)
    })
  )

  for (const headers of [undefined, null, 42, "headers", [], ["x-ratelimit-remaining"], () => ({})]) {
    it.effect(
      `ignores malformed thrown headers: ${String(headers)}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const script = scriptedFetch([{ status: 200, body: {} }])
        const thrown = { status: 404, message: "missing", response: { headers } }
        const transport = yield* makeTransport({ retry: RetryPolicy.none, fetch: script.fetch })
        const result = yield* transport
          .request<unknown>("malformed", "/answer", { request: { hook: vi.fn().mockRejectedValue(thrown) } })
          .pipe(Effect.flip)
        assert.strictEqual(result.cause, thrown)
        assert.strictEqual(result.kind, "NotFound")
        const rateLimit = yield* transport.rateLimit
        assertNone(rateLimit)
      })
    )
  }

  it.effect(
    "rejects array headers even when they carry custom rate-limit properties",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const headers = Object.assign([], rateLimitHeaders({ remaining: 12 }))
      const script = scriptedFetch([{ status: 200, body: {} }])
      const thrown = { status: 404, message: "missing", response: { headers } }
      const transport = yield* makeTransport({ retry: RetryPolicy.none, fetch: script.fetch })
      yield* transport
        .request<unknown>("array", "/answer", { request: { hook: vi.fn().mockRejectedValue(thrown) } })
        .pipe(Effect.flip)
      const rateLimit = yield* transport.rateLimit
      assertNone(rateLimit)
    })
  )

  it.effect(
    "preserves original REST and GraphQL classification payloads and valid headers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const headers = rateLimitHeaders({ remaining: 12 })
      const thrown = { status: 404, message: "missing", response: { headers, data: { message: "missing" } } }
      const script = scriptedFetch([{ status: 200, body: {} }])
      const transport = yield* makeTransport({ retry: RetryPolicy.none, fetch: script.fetch })
      const request = { hook: vi.fn().mockRejectedValue(thrown) }
      const rest = yield* transport.request<unknown>("rest", "/answer", { request }).pipe(Effect.flip)
      assert.deepStrictEqual(rest, GitHubError.fromOctokit("rest", thrown, 0))
      assert.strictEqual(rest.cause, thrown)
      const graphqlResult = yield* transport
        .graphql("graphql", "query { viewer { login } }", { request })
        .pipe(Effect.result)
      assertFailure(graphqlResult, GitHubGraphQlError.fromThrowable("graphql", thrown, 0))
      assert.strictEqual(graphqlResult.failure.cause, thrown)
      const snapshot = yield* transport.rateLimit
      assertSome(
        O.map(snapshot, (taken) => taken.remaining),
        12
      )
    })
  )
})

const priorSnapshot = RateLimitSnapshot.make({ remaining: 12, limit: 5000, resetEpochSeconds: 1_700_000_000 })

const seedReplies = (retained: boolean): ReadonlyArray<Reply> =>
  retained ? [{ status: 200, body: {}, headers: rateLimitHeaders(priorSnapshot) }] : []

interface Seeded {
  readonly transport: Transport
  readonly retained: boolean
}

const seedPrior = Effect.fnUntraced(function* (given: Seeded): Effect.fn.Return<void, GitHubError> {
  if (!given.retained) return
  yield* given.transport.request("seed", "/seed", {})
  const seeded = yield* given.transport.rateLimit
  assertSome(seeded, priorSnapshot)
})

const assertRetainedSnapshot = Effect.fnUntraced(function* (given: Seeded): Effect.fn.Return<void> {
  const snapshot = yield* given.transport.rateLimit
  assert.deepStrictEqual(snapshot, given.retained ? O.some(priorSnapshot) : O.none())
})

interface Driven {
  readonly transport: Transport
  readonly mode: Mode
}

const deliversPayload = Effect.fnUntraced(function* (given: Driven): Effect.fn.Return<void, GitHubError> {
  if (Mode.is.Pagination(given.mode)) {
    const source = given.transport.pageSource<{ readonly answer: number }>("pages", "GET /answers", {})
    const first = yield* source.next
    assertSome(first, [{ answer: 42 }])
    const exhausted = yield* source.next
    assertNone(exhausted)
    return
  }
  const response = yield* given.transport.request<{ readonly answer: number }>("answer", "/answer", {})
  assert.strictEqual(response.status, 200)
  assert.deepStrictEqual(response.data, { answer: 42 })
})

const limitedOperation = (given: Driven): Effect.Effect<unknown, GitHubError | GitHubGraphQlError> =>
  Mode.match(given.mode, {
    Pagination: (): Effect.Effect<unknown, GitHubError | GitHubGraphQlError> =>
      given.transport.pageSource<unknown>("limited", "GET /answers", {}).next,
    Graphql: (): Effect.Effect<unknown, GitHubError | GitHubGraphQlError> =>
      given.transport.graphql("limited", "query { viewer { login } }", {}),
    Request: (): Effect.Effect<unknown, GitHubError | GitHubGraphQlError> =>
      given.transport.request("limited", "/answer", {})
  })

const assertLimited = (given: { readonly error: GitHubError | GitHubGraphQlError; readonly mode: Mode }): void => {
  const error = given.error
  assert.strictEqual(GitHubGraphQlError.is(error), Mode.is.Graphql(given.mode))
  assert.strictEqual(error.kind, "RateLimited")
  if (GitHubError.is(error)) assert.strictEqual(error.status, 429)
  assert.strictEqual(error.operation, "limited")
  assert.strictEqual(error.reason, "limited")
  assert.strictEqual(error.retryAfterMillis, Number.MAX_SAFE_INTEGER)
  assert.isDefined(error.cause)
  assert.isFalse(RetryPolicy.default.retries(error))
}

const invalidResetHeaders = (reset: string): Record<string, string> => ({
  "x-ratelimit-remaining": "0",
  "x-ratelimit-limit": "5000",
  "x-ratelimit-reset": reset
})

const snapshotCases = A.flatMap(["9007199254740992", "1e308"], (reset) =>
  A.map([false, true], (retained) => ({ reset, retained, headers: invalidResetHeaders(reset) }))
)

const deliveryCases = A.flatMap(snapshotCases, (snapshotCase) =>
  A.map([Mode.Enum.Request, Mode.Enum.Pagination], (mode) => ({ ...snapshotCase, mode }))
)

const failureCases = A.flatMap(snapshotCases, (snapshotCase) =>
  A.map(Mode.literals, (mode) => ({ ...snapshotCase, mode }))
)

const answerBody = (mode: Mode): unknown => (Mode.is.Pagination(mode) ? [{ answer: 42 }] : { answer: 42 })

describe("transport invalid rate-limit snapshots", () => {
  for (const { reset, retained, headers, mode } of deliveryCases) {
    it.effect(
      `delivers ${mode} payloads with invalid reset ${reset}, prior snapshot ${retained}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
        const script = scriptedFetch([...seedReplies(retained), { status: 200, body: answerBody(mode), headers }])
        const transport = yield* makeTransport({ retry: RetryPolicy.none, fetch: script.fetch })
        yield* seedPrior({ transport, retained })
        yield* deliversPayload({ transport, mode })
        yield* assertRetainedSnapshot({ transport, retained })
        assert.strictEqual(script.count(), A.length(seedReplies(retained)) + 1)
      })
    )
  }
  for (const { reset, retained, headers, mode } of failureCases) {
    it.effect(
      `classifies ${mode} HTTP failures with invalid reset ${reset}, prior snapshot ${retained}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const script = scriptedFetch([...seedReplies(retained), { status: 429, body: { message: "limited" }, headers }])
        const transport = yield* makeTransport({ retry: RetryPolicy.default, fetch: script.fetch })
        yield* seedPrior({ transport, retained })
        const error = yield* limitedOperation({ transport, mode }).pipe(Effect.asVoid, Effect.flip)
        assertLimited({ error, mode })
        yield* assertRetainedSnapshot({ transport, retained })
        assert.strictEqual(script.count(), A.length(seedReplies(retained)) + 1)
      })
    )
  }
})

describe("transport cancellation", () => {
  it.effect(
    "retains pagination options, retries the current page, normalizes and completes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError, Scope.Scope> {
      const script = scriptedFetch([
        { status: 500, body: { message: "retry" } },
        {
          status: 200,
          body: { total_count: 2, items: [{ id: 1 }] },
          headers: linkNext("https://api.github.com/answers?page=2")
        },
        { status: 200, body: { total_count: 2, items: [{ id: 2 }] } }
      ])
      const unused = scriptedFetch([{ status: 400 }])
      const signals: Array<AbortSignal | null | undefined> = []
      const redirects: Array<RequestInit["redirect"]> = []
      const fetch = vi.fn<typeof globalThis.fetch>((input, init) => {
        signals.push(init?.signal)
        redirects.push(init?.redirect)
        return script.fetch(input, init)
      })
      const originalSignal = yield* Effect.abortSignal
      const transport = yield* makeTransport({
        token: Redacted.make("ghs_test"),
        retry: withoutRetries(1),
        fetch: unused.fetch
      })
      const source = transport.pageSource<{ readonly id: number }>("pages", "GET /answers", {
        request: { fetch, redirect: "manual", signal: originalSignal }
      })
      const first = yield* source.next
      const second = yield* source.next
      assertSome(O.flatMap(first, A.head).pipe(O.map((item) => item.id)), 1)
      assertSome(O.flatMap(second, A.head).pipe(O.map((item) => item.id)), 2)
      const third = yield* source.next
      assertNone(third)
      const fourth = yield* source.next
      assertNone(fourth)
      assert.strictEqual(unused.count(), 0)
      assert.strictEqual(script.count(), 3)
      const [call0, call1, call2] = script.calls
      assert.strictEqual(call0?.url, call1?.url)
      assert.strictEqual(script.queryOf(2).get("page"), "2")
      assert.deepStrictEqual(redirects, ["manual", "manual", "manual"])
      for (const signal of signals) {
        assert.ok(signal)
        assert.notStrictEqual(signal, originalSignal)
      }
      const [signal0, signal1, signal2] = signals
      assert.notStrictEqual(signal0, signal1)
      assert.notStrictEqual(signal1, signal2)
      assert.strictEqual(call2?.headers["authorization"], "token ghs_test")
    })
  )

  it.effect(
    "preserves GraphQL variables, defaults and request options",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubGraphQlError> {
      const expected = scriptedFetch([{ status: 200, body: { data: { answer: 42 } } }])
      const actual = scriptedFetch([{ status: 200, body: { data: { answer: 42 } } }])
      const unused = scriptedFetch([{ status: 400 }])
      const document = "query Answer($id: ID!) { node(id: $id) { id } }"
      const octokit = new Octokit({ baseUrl: "https://enterprise.invalid/api/v3", request: { fetch: unused.fetch } })
      const variables = { id: "node", operationName: "Answer", headers: R.singleton("X-Custom", "yes") }
      const oracle = yield* Effect.promise(() =>
        octokit.graphql<unknown>(document, { ...variables, request: { fetch: expected.fetch, redirect: "manual" } })
      )
      const transport = yield* makeTransport({
        retry: RetryPolicy.none,
        baseUrl: "https://enterprise.invalid/api/v3",
        fetch: unused.fetch
      })
      const result = yield* transport.graphql("answer", document, {
        ...variables,
        request: { fetch: actual.fetch, redirect: "manual" }
      })
      assert.deepStrictEqual(result, oracle)
      assert.deepStrictEqual(actual.calls, expected.calls)
      assert.strictEqual(unused.count(), 0)
    })
  )

  for (const mode of Mode.literals) {
    it.effect(
      `aborts a pending ${mode} fetch when interrupted`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void> {
        const pending = pendingFetch()
        const transport = yield* makeTransport({ retry: RetryPolicy.none, fetch: pending.fetch })
        const operation = Mode.match(mode, {
          Pagination: (): Effect.Effect<unknown, GitHubError | GitHubGraphQlError> =>
            transport.pageSource<unknown>("page", "GET /answers", {}).next,
          Graphql: (): Effect.Effect<unknown, GitHubError | GitHubGraphQlError> =>
            transport.graphql("graphql", "query { viewer { login } }", {}),
          Request: (): Effect.Effect<unknown, GitHubError | GitHubGraphQlError> =>
            transport.request<unknown>("request", "GET /answer", {})
        })
        const fiber = yield* Effect.forkChild(operation)
        const [, init] = yield* pending.started
        yield* Fiber.interrupt(fiber)
        assert.ok(init?.signal)
        assert.strictEqual(init?.signal?.aborted, true)
        assert.strictEqual(pending.aborts(), 1)
      })
    )
  }
})

describe("transport write retry safety", () => {
  const twoRetries = withoutRetries(2)
  const lostResponse: Reply = { status: 502, body: { message: "Bad Gateway" } }
  const replyMutation = `mutation ($threadId: ID!, $body: String!) {
  addPullRequestReviewThreadReply(input: { pullRequestReviewThreadId: $threadId, body: $body }) { comment { id } }
}`

  for (const route of ["POST /repos/acme/widget/issues/7/comments", "PATCH /repos/acme/widget/issues/comments/9"]) {
    it.effect(
      `sends ${route} once when the response is lost`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
        const script = scriptedFetch([lostResponse, { status: 201, body: { id: 1 } }])
        const transport = yield* makeTransport({ retry: twoRetries, fetch: script.fetch })
        const error = yield* transport.request("write", route, { body: "hello" }).pipe(Effect.flip)
        assert.strictEqual(error.kind, "Transport")
        assert.strictEqual(script.count(), 1, "a write GitHub may already have applied is not repeated")
      })
    )
  }

  it.effect(
    "retries a read after a server error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const script = scriptedFetch([lostResponse, { status: 200, body: { id: 1 } }])
      const transport = yield* makeTransport({ retry: twoRetries, fetch: script.fetch })
      yield* transport.request("read", "GET /repos/acme/widget/issues/7", {})
      assert.strictEqual(script.count(), 2)
    })
  )

  it.effect(
    "retries a write GitHub refused by rate limit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const script = scriptedFetch([
        { status: 429, body: { message: "slow down" }, headers: R.singleton("retry-after", "0") },
        { status: 201, body: { id: 1 } }
      ])
      const transport = yield* makeTransport({ retry: twoRetries, fetch: script.fetch })
      yield* transport.request("write", "POST /repos/acme/widget/issues/7/comments", { body: "hello" })
      assert.strictEqual(script.count(), 2)
    })
  )

  it.effect(
    "posts a review-thread reply once when the response is lost",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const script = scriptedFetch([lostResponse, { status: 200, body: { data: { ok: true } } }])
      const transport = yield* makeTransport({ retry: twoRetries, fetch: script.fetch })
      const error = yield* transport
        .graphql("reply", replyMutation, { threadId: "PRRT_1", body: "Fixed." })
        .pipe(Effect.asVoid, Effect.flip)
      assert.strictEqual(error.kind, "Transport")
      assert.strictEqual(script.count(), 1)
    })
  )

  it.effect(
    "treats a mutation after a fragment as a write",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const script = scriptedFetch([lostResponse, { status: 200, body: { data: { ok: true } } }])
      const transport = yield* makeTransport({ retry: twoRetries, fetch: script.fetch })
      const document = `fragment Id on Node { id }\n${replyMutation}`
      const error = yield* transport.graphql("reply", document, {}).pipe(Effect.asVoid, Effect.flip)
      assert.strictEqual(error.kind, "Transport")
      assert.strictEqual(script.count(), 1)
    })
  )

  it.effect(
    "retries a GraphQL query after a server error",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubGraphQlError> {
      const script = scriptedFetch([lostResponse, { status: 200, body: { data: { ok: true } } }])
      const transport = yield* makeTransport({ retry: twoRetries, fetch: script.fetch })
      yield* transport.graphql("read", "query { viewer { login } }", {})
      assert.strictEqual(script.count(), 2)
    })
  )
})

interface Observing {
  readonly transport: Transport
  readonly observations: Effect.Effect<ReadonlyArray<RateLimitObservation>>
}

const observing = Effect.fnUntraced(function* (options: TransportOptions.Encoded): Effect.fn.Return<Observing> {
  const seen = yield* Ref.make<ReadonlyArray<RateLimitObservation>>([])
  const sink: RateLimitSinkShape = { record: (observation) => Ref.update(seen, A.append(observation)) }
  const transport = yield* makeTransport(options).pipe(Effect.provideService(RateLimitSink, sink))
  return { transport, observations: Ref.get(seen) }
})

const outcomes = (seen: ReadonlyArray<RateLimitObservation>) =>
  A.map(seen, (observation) => ({ outcome: observation.outcome, status: observation.status }))

const TEST_TOKEN = Redacted.make("test-token")
const VIEWER = "query { viewer { login } }"

describe("transport rate-limit observations", () => {
  it.effect(
    "emits one observation for a REST success with resource, used, credential and label",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const script = scriptedFetch([
        { status: 200, body: {}, headers: rateLimitHeaders({ remaining: 4_990, used: 10, resource: "core" }) }
      ])
      const { transport, observations } = yield* observing({
        retry: RetryPolicy.none,
        fetch: script.fetch,
        token: TEST_TOKEN,
        budgetLabel: "user:octocat"
      })
      yield* transport.request("GET /answer", "GET /answer", {})
      const seen = yield* observations
      assert.deepStrictEqual(
        A.map(seen, (observation) => ({
          resource: observation.snapshot.resource,
          used: observation.snapshot.used,
          remaining: observation.snapshot.remaining,
          status: observation.status,
          outcome: observation.outcome,
          kind: observation.kind,
          credential: observation.credential,
          operation: observation.operation,
          budgetLabel: observation.budgetLabel
        })),
        [
          {
            resource: "core",
            used: O.some(10),
            remaining: 4_990,
            status: 200,
            outcome: "Ok",
            kind: "Rest",
            credential: "Token",
            operation: "GET /answer",
            budgetLabel: O.some("user:octocat")
          }
        ]
      )
    })
  )

  it.effect(
    "observes a GraphQL success as the graphql bucket without the header, through options.fetch",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubGraphQlError> {
      const script = scriptedFetch([
        {
          status: 200,
          body: { data: { viewer: { login: "octocat" } } },
          headers: rateLimitHeaders({ remaining: 4_999 })
        }
      ])
      const { transport, observations } = yield* observing({ retry: RetryPolicy.none, fetch: script.fetch })
      const data = yield* transport.graphql("viewer", VIEWER, {})
      assert.deepStrictEqual(data, { viewer: { login: "octocat" } })
      const seen = yield* observations
      assert.deepStrictEqual(
        A.map(seen, (observation) => ({
          resource: observation.snapshot.resource,
          kind: observation.kind,
          status: observation.status,
          outcome: observation.outcome,
          operation: observation.operation,
          budgetLabel: observation.budgetLabel
        })),
        [
          {
            resource: "graphql",
            kind: "Graphql",
            status: 200,
            outcome: "Ok",
            operation: "viewer",
            budgetLabel: O.none()
          }
        ]
      )
      assert.strictEqual(script.count(), 1, "the per-attempt client uses the configured fetch rather than bypassing it")
      const rateLimit = yield* transport.rateLimit
      assert.deepStrictEqual(
        rateLimit,
        O.map(A.head(seen), (observation) => observation.snapshot)
      )
    })
  )

  it.effect(
    "observes a GraphQL success through the global fetch, read at call time, when none is configured",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubGraphQlError> {
      const script = scriptedFetch([
        {
          status: 200,
          body: { data: { viewer: { login: "octocat" } } },
          headers: rateLimitHeaders({ remaining: 4_998 })
        }
      ])
      const { transport, observations } = yield* observing({ retry: RetryPolicy.none })
      const data = yield* Effect.acquireUseRelease(
        Effect.sync(() => vi.stubGlobal("fetch", script.fetch)),
        () => transport.graphql("viewer", VIEWER, {}),
        () => Effect.sync(() => vi.unstubAllGlobals())
      )
      assert.deepStrictEqual(data, { viewer: { login: "octocat" } })
      assert.strictEqual(script.count(), 1, "built before the global swap, the transport still reads the global fetch")
      const seen = yield* observations
      assert.deepStrictEqual(
        A.map(seen, (observation) => ({
          resource: observation.snapshot.resource,
          remaining: observation.snapshot.remaining,
          outcome: observation.outcome
        })),
        [{ resource: "graphql", remaining: 4_998, outcome: "Ok" }]
      )
    })
  )

  it.effect(
    "labels a 304 that a caller's conditional-request hook answers from its cache not-modified",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const script = scriptedFetch([{ status: 304, headers: rateLimitHeaders({ remaining: 4_990, resource: "core" }) }])
      const { transport, observations } = yield* observing({ retry: RetryPolicy.none, fetch: script.fetch })
      const answerFromCache = vi.fn().mockResolvedValue({
        status: 304,
        url: "https://api.github.com/answer",
        headers: rateLimitHeaders({ remaining: 4_990, resource: "core" }),
        data: { answer: 42 }
      })
      const response = yield* transport.request<{ readonly answer: number }>("GET /answer", "GET /answer", {
        request: { hook: answerFromCache }
      })
      assert.strictEqual(response.status, 304, "the ETag cache hook answers a 304 with its cached response")
      assert.deepStrictEqual(response.data, { answer: 42 })
      const seen = yield* observations
      assert.deepStrictEqual(
        A.map(seen, (observation) => ({
          outcome: observation.outcome,
          status: observation.status,
          remaining: observation.snapshot.remaining
        })),
        [{ outcome: "NotModified", status: 304, remaining: 4_990 }]
      )
    })
  )

  it.effect(
    "labels a GraphQL 200 RATE_LIMITED entry rate-limited with status 200",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const script = scriptedFetch([
        {
          status: 200,
          body: { data: null, errors: [{ type: "RATE_LIMITED", message: "API rate limit exceeded" }] },
          headers: rateLimitHeaders({ remaining: 0, resource: "graphql" })
        }
      ])
      const { transport, observations } = yield* observing({ retry: RetryPolicy.none, fetch: script.fetch })
      const error = yield* transport.graphql("viewer", VIEWER, {}).pipe(Effect.asVoid, Effect.flip)
      assert.strictEqual(error.kind, "RateLimited")
      const seen = yield* observations
      assert.deepStrictEqual(
        A.map(seen, (observation) => ({
          outcome: observation.outcome,
          status: observation.status,
          resource: observation.snapshot.resource
        })),
        [{ outcome: "RateLimited", status: 200, resource: "graphql" }]
      )
    })
  )

  it.effect(
    "labels a GraphQL 200 secondary-rate-limit message secondary-limited, leaving the error kind alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const script = scriptedFetch([
        {
          status: 200,
          body: { data: null, errors: [{ message: "You have exceeded a secondary rate limit. Please wait." }] },
          headers: rateLimitHeaders({ remaining: 4_000 })
        }
      ])
      const { transport, observations } = yield* observing({ retry: RetryPolicy.none, fetch: script.fetch })
      const error = yield* transport.graphql("viewer", VIEWER, {}).pipe(Effect.asVoid, Effect.flip)
      assert.strictEqual(error.kind, "Rejected")
      const seen = yield* observations
      assert.deepStrictEqual(outcomes(seen), [{ outcome: "SecondaryLimited", status: 200 }])
    })
  )

  const classification: ReadonlyArray<
    readonly [string, number, Record<string, string>, string, RateLimitObservation["outcome"]]
  > = [
    ["403 with an empty bucket", 403, {}, "API rate limit exceeded", "RateLimited"],
    ["429 with an empty bucket", 429, {}, "API rate limit exceeded", "RateLimited"],
    ["429 with budget left", 429, { "x-ratelimit-remaining": "5" }, "slow down", "SecondaryLimited"],
    ["403 with retry-after", 403, { "x-ratelimit-remaining": "5", "retry-after": "1" }, "slow", "SecondaryLimited"],
    [
      "403 saying secondary rate limit",
      403,
      { "x-ratelimit-remaining": "5" },
      "You have exceeded a secondary rate limit",
      "SecondaryLimited"
    ],
    ["any other 403", 403, { "x-ratelimit-remaining": "5" }, "Resource not accessible by integration", "Error"],
    ["a 304", 304, { "x-ratelimit-remaining": "5" }, "", "NotModified"]
  ]
  for (const [name, status, extra, message, outcome] of classification) {
    it.effect(
      `classifies ${name} as ${outcome}`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
        const headers = { ...rateLimitHeaders({ remaining: 0, resource: "core" }), ...extra }
        const script = scriptedFetch([{ status, body: status === 304 ? undefined : { message }, headers }])
        const { transport, observations } = yield* observing({ retry: RetryPolicy.none, fetch: script.fetch })
        yield* transport.request("GET /answer", "GET /answer", {}).pipe(Effect.asVoid, Effect.flip)
        const seen = yield* observations
        assert.deepStrictEqual(outcomes(seen), [{ outcome, status }])
      })
    )
  }

  it.effect(
    "records every retry attempt",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const script = scriptedFetch([
        { status: 502, body: { message: "Bad Gateway" }, headers: rateLimitHeaders({ remaining: 10 }) },
        { status: 200, body: {}, headers: rateLimitHeaders({ remaining: 9 }) }
      ])
      const { transport, observations } = yield* observing({ retry: withoutRetries(2), fetch: script.fetch })
      yield* transport.request("GET /answer", "GET /answer", {})
      const seen = yield* observations
      assert.deepStrictEqual(
        A.map(seen, (observation) => [observation.status, observation.outcome, observation.snapshot.remaining]),
        [
          [502, "Error", 10],
          [200, "Ok", 9]
        ]
      )
    })
  )

  it.effect(
    "records every page",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const script = scriptedFetch([
        {
          status: 200,
          body: [{ id: 1 }],
          headers: { ...rateLimitHeaders({ remaining: 8 }), ...linkNext("https://api.github.com/answers?page=2") }
        },
        { status: 200, body: [{ id: 2 }], headers: rateLimitHeaders({ remaining: 7 }) }
      ])
      const { transport, observations } = yield* observing({ retry: RetryPolicy.none, fetch: script.fetch })
      const source = transport.pageSource<{ readonly id: number }>("pages", "GET /answers", {})
      yield* source.next
      yield* source.next
      const exhausted = yield* source.next
      assertNone(exhausted)
      const seen = yield* observations
      assert.deepStrictEqual(
        A.map(seen, (observation) => [observation.kind, observation.operation, observation.snapshot.remaining]),
        [
          ["Rest", "pages", 8],
          ["Rest", "pages", 7]
        ]
      )
    })
  )

  it.effect(
    "leaves the request result unchanged when the sink dies",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const sink: RateLimitSinkShape = { record: () => Effect.die(SinkDefect.make({})) }
      const script = scriptedFetch([{ status: 200, body: { answer: 42 }, headers: rateLimitHeaders({ remaining: 3 }) }])
      const transport = yield* makeTransport({ retry: RetryPolicy.none, fetch: script.fetch }).pipe(
        Effect.provideService(RateLimitSink, sink)
      )
      const response = yield* transport.request<{ readonly answer: number }>("answer", "GET /answer", {})
      assert.deepStrictEqual(response.data, { answer: 42 })
      const rateLimit = yield* transport.rateLimit
      assertSome(
        O.map(rateLimit, (snapshot) => snapshot.remaining),
        3
      )
    })
  )

  it.effect(
    "bounds a slow sink to its timeout",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const started = yield* Deferred.make<void>()
      const sink: RateLimitSinkShape = {
        record: () => Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never))
      }
      const script = scriptedFetch([{ status: 200, body: { answer: 42 }, headers: rateLimitHeaders({ remaining: 3 }) }])
      const transport = yield* makeTransport({ retry: RetryPolicy.none, fetch: script.fetch }).pipe(
        Effect.provideService(RateLimitSink, sink)
      )
      const fiber = yield* Effect.forkChild(transport.request<{ readonly answer: number }>("answer", "GET /answer", {}))
      yield* Deferred.await(started)
      yield* TestClock.adjust(Duration.millis(300))
      const response = yield* Fiber.join(fiber)
      assert.deepStrictEqual(response.data, { answer: 42 })
    })
  )

  it.effect(
    "keeps a snapshot whose resource it does not recognise, as unknown",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const script = scriptedFetch([
        {
          status: 200,
          body: {},
          headers: { ...rateLimitHeaders({ remaining: 3 }), "x-ratelimit-resource": "brand_new" }
        }
      ])
      const { transport, observations } = yield* observing({ retry: RetryPolicy.none, fetch: script.fetch })
      yield* transport.request("GET /answer", "GET /answer", {})
      const seen = yield* observations
      assert.deepStrictEqual(
        A.map(seen, (observation) => observation.snapshot.resource),
        [GitHubRateLimitResource.Enum.unknown]
      )
      const rateLimit = yield* transport.rateLimit
      assertSome(
        O.map(rateLimit, (snapshot) => snapshot.resource),
        GitHubRateLimitResource.Enum.unknown
      )
    })
  )

  for (const [name, token] of [
    ["no token", undefined],
    ["an empty token", Redacted.make("")]
  ] as const) {
    it.effect(
      `reports ${name} as unauthenticated`,
      Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
        const script = scriptedFetch([
          { status: 200, body: {}, headers: rateLimitHeaders({ remaining: 59, limit: 60 }) }
        ])
        const { transport, observations } = yield* observing({
          retry: RetryPolicy.none,
          fetch: script.fetch,
          ...(P.isUndefined(token) ? {} : { token })
        })
        yield* transport.request("GET /answer", "GET /answer", {})
        const seen = yield* observations
        assert.deepStrictEqual(
          A.map(seen, (observation) => observation.credential),
          ["Unauthenticated"]
        )
      })
    )
  }

  it.effect(
    "keeps an explicit credential over the derived one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const script = scriptedFetch([{ status: 200, body: {}, headers: rateLimitHeaders({ remaining: 3 }) }])
      const { transport, observations } = yield* observing({
        retry: RetryPolicy.none,
        fetch: script.fetch,
        token: TEST_TOKEN,
        credential: "AppJwt"
      })
      yield* transport.request("GET /app", "GET /app", {})
      const seen = yield* observations
      assert.deepStrictEqual(
        A.map(seen, (observation) => observation.credential),
        ["AppJwt"]
      )
    })
  )

  it.effect(
    "records nothing when a response carries no rate-limit headers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError> {
      const script = scriptedFetch([{ status: 200, body: {} }])
      const { transport, observations } = yield* observing({ retry: RetryPolicy.none, fetch: script.fetch })
      yield* transport.request("GET /answer", "GET /answer", {})
      const seen = yield* observations
      assert.lengthOf(seen, 0)
    })
  )
})
