import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import type * as S from "effect/Schema"

import { RateLimitSnapshot, RetryPolicy, RetryableFailure } from "@beep/github/Resilience"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

import { fcRuns } from "./support/fcRuns.ts"

const policyInMillis = (policy: RetryPolicy) => ({
  maxRetries: policy.maxRetries,
  baseDelay: Duration.toMillis(policy.baseDelay),
  maxDelay: Duration.toMillis(policy.maxDelay),
  respectRetryAfter: policy.respectRetryAfter,
  maxServerAdvisedDelay: Duration.toMillis(policy.maxServerAdvisedDelay)
})

describe("Resilience schema property floor", () => {
  roundTrips({ name: "RateLimitSnapshot", schema: RateLimitSnapshot })
  roundTrips({ name: "RetryableFailure", schema: RetryableFailure })

  it.effect.prop(
    "RetryPolicy preserves every policy field in its declared millisecond units",
    [Arbitrary.schema(RetryPolicy), Arbitrary.schema(RetryableFailure)],
    Effect.fnUntraced(function* ([value, failure]): Effect.fn.Return<void, S.SchemaError> {
      const encoded = yield* RetryPolicy.encodeEffect(value)
      const decoded = yield* RetryPolicy.decodeEffect(encoded)
      assert.deepStrictEqual(policyInMillis(decoded), policyInMillis(value))
      const reencoded = yield* RetryPolicy.encodeEffect(decoded)
      assert.deepStrictEqual(reencoded, encoded)
      assert.strictEqual(decoded.retries(failure), value.retries(failure))
      assert.strictEqual(
        Duration.toMillis(RetryPolicy.delayFor(decoded, failure, 2, 0.5)),
        Duration.toMillis(RetryPolicy.delayFor(value, failure, 2, 0.5))
      )
    }),
    { arbitrary: fcRuns(100) }
  )
})
