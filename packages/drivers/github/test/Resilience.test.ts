import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import { GitHubError } from "@beep/github/GitHubError"
import type { RetryableFailure } from "@beep/github/Resilience"
import { GitHubRateLimitResource, RateLimitSnapshot, RetryPolicy } from "@beep/github/Resilience"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

const retryable: RetryableFailure.Encoded = { retryable: true }
const permanent: RetryableFailure.Encoded = { retryable: false }
const advising = (retryAfterMillis: number): RetryableFailure.Encoded => ({ retryable: true, retryAfterMillis })

const ignoringAdvice = RetryPolicy.make(Struct.assign(RetryPolicy.default, { respectRetryAfter: false }))

describe("RateLimitSnapshot", () => {
  it("computes the milliseconds left in the window", () => {
    const snapshot = RateLimitSnapshot.make({ remaining: 10, limit: 5000, resetEpochSeconds: 1_000 })
    assert.strictEqual(snapshot.millisUntilReset(900_000), 100_000)
  })

  it("floors a window that has already reset at zero", () => {
    const snapshot = RateLimitSnapshot.make({ remaining: 0, limit: 5000, resetEpochSeconds: 1_000 })
    assert.strictEqual(snapshot.millisUntilReset(2_000_000), 0)
  })

  it("reports exhaustion on a zero or negative remaining count", () => {
    assertTrue(RateLimitSnapshot.make({ remaining: 0, limit: 60, resetEpochSeconds: 1 }).isExhausted)
    assertFalse(RateLimitSnapshot.make({ remaining: 1, limit: 60, resetEpochSeconds: 1 }).isExhausted)
  })

  it("defaults resource to unknown and used to none when constructed without them", () => {
    const snapshot = RateLimitSnapshot.make({ remaining: 1, limit: 60, resetEpochSeconds: 1 })
    assert.strictEqual(snapshot.resource, GitHubRateLimitResource.Enum.unknown)
    assertNone(snapshot.used)
  })

  it.effect(
    "defaults resource and used when decoding the three-field encoded form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const snapshot = yield* RateLimitSnapshot.decodeEffect({ remaining: 1, limit: 60, resetEpochSeconds: 1 })
      assert.strictEqual(snapshot.resource, GitHubRateLimitResource.Enum.unknown)
      assertNone(snapshot.used)
    })
  )

  it.effect(
    "round-trips resource and used through the encoded form",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const snapshot = RateLimitSnapshot.make({
        remaining: 4_000,
        limit: 5_000,
        resetEpochSeconds: 1,
        resource: "graphql",
        used: O.some(1_000)
      })
      const encoded = yield* RateLimitSnapshot.encodeEffect(snapshot)
      assert.deepStrictEqual(encoded, {
        remaining: 4_000,
        limit: 5_000,
        resetEpochSeconds: 1,
        resource: "graphql",
        used: 1_000
      })
      const decoded = yield* RateLimitSnapshot.decodeEffect(encoded)
      assert.strictEqual(decoded.resource, GitHubRateLimitResource.Enum.graphql)
      assertSome(decoded.used, 1_000)
    })
  )
})

describe("RateLimitSnapshot codec", () => {
  roundTrips({ name: "RateLimitSnapshot", schema: RateLimitSnapshot })
})

describe("GitHubRateLimitResource", () => {
  it("accepts documented buckets and the closed unknown, and rejects anything else", () => {
    assertTrue(GitHubRateLimitResource.is("core"))
    assertTrue(GitHubRateLimitResource.is("audit_log_streaming"))
    assertTrue(GitHubRateLimitResource.is("unknown"))
    assertFalse(GitHubRateLimitResource.is("brand_new"))
    assertTrue(GitHubRateLimitResource.is.graphql("graphql"))
  })
})

describe("RetryPolicy.retries", () => {
  it("retries a retryable failure", () => {
    assertTrue(RetryPolicy.default.retries(retryable))
  })

  it("refuses a non-retryable failure", () => {
    assertFalse(RetryPolicy.default.retries(permanent))
  })

  it("refuses everything when maxRetries is zero", () => {
    assertFalse(RetryPolicy.none.retries(retryable))
  })

  it("refuses a server-advised delay beyond the ceiling, since sleeping through it turns a failure into a hang", () => {
    assertFalse(RetryPolicy.default.retries(advising(45 * 60 * 1000)))
  })

  it("accepts a server-advised delay at exactly the ceiling", () => {
    assertTrue(RetryPolicy.default.retries(advising(60_000)))
  })

  it("ignores the ceiling when it does not honor advised delays", () => {
    assertTrue(ignoringAdvice.retries(advising(45 * 60 * 1000)))
  })
})

describe("RetryPolicy.delayFor", () => {
  const full = (attempt: number): number =>
    Duration.toMillis(RetryPolicy.delayFor(RetryPolicy.default, retryable, attempt, 1))

  it("uses the server-advised delay verbatim, ignoring jitter", () => {
    assert.strictEqual(Duration.toMillis(RetryPolicy.delayFor(RetryPolicy.default, advising(7_500), 3, 0.1)), 7_500)
  })

  it("draws full jitter from the exponential window, scaled linearly", () => {
    assert.strictEqual(Duration.toMillis(RetryPolicy.delayFor(RetryPolicy.default, retryable, 1, 1)), 1_000)
    assert.strictEqual(Duration.toMillis(RetryPolicy.delayFor(RetryPolicy.default, retryable, 1, 0.5)), 500)
    assert.strictEqual(Duration.toMillis(RetryPolicy.delayFor(retryable, 1, 0)(RetryPolicy.default)), 0)
  })

  it("doubles the window per attempt", () => {
    assert.strictEqual(full(1), 1_000)
    assert.strictEqual(full(2), 2_000)
    assert.strictEqual(full(3), 4_000)
    assert.strictEqual(full(4), 8_000)
  })

  it("caps the window at maxDelay", () => {
    assert.strictEqual(full(6), 30_000)
    assert.strictEqual(full(10), 30_000)
  })

  it("ignores an advised delay when it does not honor them", () => {
    assert.strictEqual(Duration.toMillis(RetryPolicy.delayFor(ignoringAdvice, advising(7_500), 1, 1)), 1_000)
  })
})

describe("RetryPolicy.schedule under Effect.retry with a pinned retryAfterMillis and no jitter draw", () => {
  const policy = RetryPolicy.make(Struct.assign(RetryPolicy.default, { maxRetries: 3 }))
  const rateLimited = GitHubError.make({
    kind: "RateLimited",
    operation: "probe",
    reason: "slow down",
    retryAfterMillis: 1_000
  })
  const failingWith = (attempts: Ref.Ref<number>) => (error: GitHubError) =>
    Ref.update(attempts, Num.increment).pipe(
      Effect.andThen(Effect.fail(error)),
      Effect.retry(policy.schedule<GitHubError>())
    )

  it.effect(
    "retries a retryable failure up to maxRetries, then surfaces it: four attempts, three 1s sleeps between them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attempts = yield* Ref.make(0)
      const fiber = yield* failingWith(attempts)(rateLimited).pipe(Effect.flip, Effect.forkChild)
      yield* TestClock.adjust(Duration.seconds(10))
      const error = yield* Fiber.join(fiber)
      assert.strictEqual(error.kind, "RateLimited")
      const got = yield* Ref.get(attempts)
      assert.strictEqual(got, 4)
    })
  )

  it.effect(
    "does not retry a non-retryable failure at all",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attempts = yield* Ref.make(0)
      const error = yield* GitHubError.notFound("probe", "thing").pipe(failingWith(attempts), Effect.flip)
      assert.strictEqual(error.kind, "NotFound")
      const got = yield* Ref.get(attempts)
      assert.strictEqual(got, 1)
    })
  )

  it.effect(
    "stops immediately when the advised delay exceeds the ceiling",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attempts = yield* Ref.make(0)
      const tooLong = GitHubError.make({
        kind: "RateLimited",
        operation: "probe",
        reason: "come back later",
        retryAfterMillis: 45 * 60 * 1000
      })
      const error = yield* tooLong.pipe(failingWith(attempts), Effect.flip)
      assert.strictEqual(error.retryAfterMillis, 45 * 60 * 1000)
      const got = yield* Ref.get(attempts)
      assert.strictEqual(got, 1)
    })
  )

  it.effect(
    "waits the server-advised delay, not the computed backoff",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attempts = yield* Ref.make(0)
      const fiber = yield* failingWith(attempts)(rateLimited).pipe(Effect.flip, Effect.forkChild)
      yield* TestClock.adjust(Duration.millis(999))
      const beforeDelay = yield* Ref.get(attempts)
      assert.strictEqual(beforeDelay, 1)
      yield* TestClock.adjust(Duration.millis(1))
      const afterDelay = yield* Ref.get(attempts)
      assert.strictEqual(afterDelay, 2)
      yield* TestClock.adjust(Duration.seconds(10))
      yield* Fiber.join(fiber)
    })
  )

  it.effect(
    "succeeds without sleeping when the first attempt works",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const attempts = yield* Ref.make(0)
      const value = yield* Ref.update(attempts, Num.increment).pipe(
        Effect.andThen(Effect.succeed("ok")),
        Effect.retry(policy.schedule<GitHubError>())
      )
      assert.strictEqual(value, "ok")
      const got = yield* Ref.get(attempts)
      assert.strictEqual(got, 1)
    })
  )
})
