import { assert, it, vi } from "@effect/vitest"
import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { GitHubError } from "@beep/github/GitHubError"
import { GitHubGraphQlError } from "@beep/github/GraphQL"
import { RateLimitSnapshot, RetryPolicy } from "@beep/github/Resilience"

import { makeTransport } from "../../src/internal/octokit.ts"
import { rateLimitHeaders, scriptedFetch } from "../support/fixtures.ts"

for (const field of ["x-ratelimit-remaining", "x-ratelimit-limit", "x-ratelimit-reset"]) {
  for (const value of ["9007199254740992", "1e308"]) {
    for (const retained of [false, true]) {
      it.effect(
        `ignores invalid complete snapshot ${field}=${value}, prior snapshot ${retained}`,
        Effect.fnUntraced(function* (): Effect.fn.Return<void, GitHubError | void> {
          const prior = RateLimitSnapshot.make({ remaining: 12, limit: 5000, resetEpochSeconds: 1_700_000_000 })
          const refreshed = RateLimitSnapshot.make({ remaining: 8, limit: 5000, resetEpochSeconds: 1_700_000_090 })
          const headers = R.set(rateLimitHeaders({ remaining: 0 }), field, value)
          const script = scriptedFetch([
            ...(retained ? [{ status: 200, body: {}, headers: rateLimitHeaders(prior) }] : []),
            { status: 200, body: { answer: 42 }, headers },
            {
              status: 200,
              body: { data: { viewer: null }, errors: [{ message: "missing", type: "NOT_FOUND" }] },
              headers
            },
            { status: 200, body: {}, headers: rateLimitHeaders(refreshed) }
          ])
          const transport = yield* makeTransport({ retry: RetryPolicy.none, fetch: script.fetch })
          if (retained) {
            yield* transport.request("seed", "/seed", {})
            const seeded = yield* transport.rateLimit
            assertSome(seeded, prior)
          }
          const response = yield* transport.request("answer", "/answer", {})
          assert.deepStrictEqual(response.data, { answer: 42 })
          const afterAnswer = yield* transport.rateLimit
          assert.deepStrictEqual(afterAnswer, retained ? O.some(prior) : O.none())
          const error = yield* transport
            .graphql("viewer", "query { viewer { login } }", {})
            .pipe(Effect.asVoid, Effect.flip)
          assertTrue(GitHubGraphQlError.is(error))
          assert.strictEqual(error.kind, "NotFound")
          assert.strictEqual(error.reason, "missing")
          assertSome(
            O.map(A.head(error.errors), (entry) => entry.message),
            "missing"
          )
          assert.isDefined(error.cause)
          const afterGraphql = yield* transport.rateLimit
          assert.deepStrictEqual(afterGraphql, retained ? O.some(prior) : O.none())
          yield* transport.request("refresh", "/refresh", {})
          const refreshedLimit = yield* transport.rateLimit
          assertSome(refreshedLimit, refreshed)
          assert.strictEqual(script.count(), retained ? 4 : 3)
        })
      )
    }
  }
}

for (const thrown of [null, "offline", { status: 404, message: "missing" }, { response: null }]) {
  it.effect(
    `classifies a throwable without response headers: ${Formatter.format(thrown)}`,
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const script = scriptedFetch([{ status: 200, body: {} }])
      const transport = yield* makeTransport({ retry: RetryPolicy.none, fetch: script.fetch })
      const error = yield* transport
        .request("probe", "/probe", { request: { hook: vi.fn().mockRejectedValue(thrown) } })
        .pipe(Effect.flip)
      assert.strictEqual(error.operation, "probe")
      assert.strictEqual(error.cause, thrown)
      const rateLimit = yield* transport.rateLimit
      assertNone(rateLimit)
      assert.strictEqual(script.count(), 0)
    })
  )
}

for (const response of [
  undefined,
  null,
  42,
  [],
  {},
  { headers: null },
  { headers: 42 },
  { headers: "invalid" },
  { headers: () => ({}) }
]) {
  it.effect(
    `falls back to top-level headers when nested headers are unusable: ${Formatter.format(response)}`,
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const script = scriptedFetch([{ status: 200, body: {} }])
      const thrown = { status: 404, message: "missing", response, headers: rateLimitHeaders({ remaining: 12 }) }
      const transport = yield* makeTransport({ retry: RetryPolicy.none, fetch: script.fetch })
      const error = yield* transport
        .request("probe", "/probe", { request: { hook: vi.fn().mockRejectedValue(thrown) } })
        .pipe(Effect.flip)
      assert.strictEqual(error.cause, thrown)
      assert.strictEqual(error.kind, "NotFound")
      const rateLimit = yield* transport.rateLimit
      assertSome(rateLimit, RateLimitSnapshot.make({ remaining: 12, limit: 5000, resetEpochSeconds: 1_700_000_000 }))
    })
  )
}

it.effect(
  "keeps usable nested headers ahead of top-level headers",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
    const script = scriptedFetch([{ status: 200, body: {} }])
    const thrown = {
      status: 404,
      response: { headers: rateLimitHeaders({ remaining: 8 }) },
      headers: rateLimitHeaders({ remaining: 12 })
    }
    const transport = yield* makeTransport({ retry: RetryPolicy.none, fetch: script.fetch })
    yield* transport
      .request("probe", "/probe", { request: { hook: vi.fn().mockRejectedValue(thrown) } })
      .pipe(Effect.flip)
    const rateLimit = yield* transport.rateLimit
    assertSome(rateLimit, RateLimitSnapshot.make({ remaining: 8, limit: 5000, resetEpochSeconds: 1_700_000_000 }))
  })
)

for (const headers of [[], Object.assign([], rateLimitHeaders({ remaining: 8 }))]) {
  it.effect(
    "rejects nested array headers without falling back to valid top-level headers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const script = scriptedFetch([{ status: 200, body: {} }])
      const thrown = { status: 404, response: { headers }, headers: rateLimitHeaders({ remaining: 12 }) }
      const transport = yield* makeTransport({ retry: RetryPolicy.none, fetch: script.fetch })
      const error = yield* transport
        .request("probe", "/probe", { request: { hook: vi.fn().mockRejectedValue(thrown) } })
        .pipe(Effect.flip)
      assert.strictEqual(error.cause, thrown)
      const rateLimit = yield* transport.rateLimit
      assertNone(rateLimit)
    })
  )
}

for (const headers of [null, 42, [], Object.assign([], rateLimitHeaders({ remaining: 8 }))]) {
  it.effect(
    `rejects unusable top-level headers: ${String(headers)}`,
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown> {
      const script = scriptedFetch([{ status: 200, body: {} }])
      const thrown = { status: 404, headers }
      const transport = yield* makeTransport({ retry: RetryPolicy.none, fetch: script.fetch })
      yield* transport
        .request("probe", "/probe", { request: { hook: vi.fn().mockRejectedValue(thrown) } })
        .pipe(Effect.flip)
      const rateLimit = yield* transport.rateLimit
      assertNone(rateLimit)
    })
  )
}
