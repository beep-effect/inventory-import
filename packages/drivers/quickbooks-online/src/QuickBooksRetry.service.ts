/**
 * Bounded retry policy service for QuickBooks Online throttling and transient transport failures, honoring Retry-After and idempotency guarantees.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { QuickBooksApiError } from "./QuickBooksError.errors.ts"
import { QuickBooksRateLimitError, QuickBooksTransientError } from "./QuickBooksError.errors.ts"
import { $I } from "./internal/identity.ts"

const defaultMaxRetriesEffect = Effect.succeed(3)
const defaultBaseDelayEffect = Effect.succeed(Duration.millis(500))
const defaultMaxDelayEffect = Effect.succeed(Duration.seconds(60))
const defaultThrottleFallbackEffect = Effect.succeed(Duration.seconds(60))

/**
 * Bounded retry settings for QuickBooks Online HTTP transport
 *
 * @see {@link QuickBooksRetryConfig.Encoded} for fields such as `maxRetries` and `baseDelay`
 * @category models
 */
export class QuickBooksRetryConfig extends S.Opaque<QuickBooksRetryConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    maxRetries: S.Int.check(S.isBetween({ minimum: 0, maximum: 10 })).pipe(
      S.annotateKey({ description: "Maximum number of retry attempts after the initial request" }),
      S.withConstructorDefault(defaultMaxRetriesEffect),
      S.withDecodingDefaultTypeKey(defaultMaxRetriesEffect)
    ),
    baseDelay: S.DurationFromMillis.pipe(
      S.annotateKey({ description: "Initial exponential backoff delay for transient server errors" }),
      S.withConstructorDefault(defaultBaseDelayEffect),
      S.withDecodingDefaultTypeKey(defaultBaseDelayEffect)
    ),
    maxDelay: S.DurationFromMillis.pipe(
      S.annotateKey({ description: "Upper bound on any computed retry delay" }),
      S.withConstructorDefault(defaultMaxDelayEffect),
      S.withDecodingDefaultTypeKey(defaultMaxDelayEffect)
    ),
    throttleFallbackDelay: S.DurationFromMillis.pipe(
      S.annotateKey({ description: "Default wait duration for HTTP 429 when Intuit omits Retry-After" }),
      S.withConstructorDefault(defaultThrottleFallbackEffect),
      S.withDecodingDefaultTypeKey(defaultThrottleFallbackEffect)
    )
  }).pipe(
    $I.annotate("QuickBooksRetryConfig", {
      description: "Bounded retry settings for QuickBooks Online HTTP transport"
    })
  )
) {
  static readonly default: QuickBooksRetryConfig = QuickBooksRetryConfig.make({})
  static readonly none: QuickBooksRetryConfig = QuickBooksRetryConfig.make({ maxRetries: 0 })
}

export declare namespace QuickBooksRetryConfig {
  /**
   * Encoded retry configuration.
   *
   * @see {@link QuickBooksRetryConfig} for the schema that checks fields such as `maxRetries` and `baseDelay`
   * @category models
   */
  export interface Encoded {
    readonly maxRetries?: number
    readonly baseDelay?: number
    readonly maxDelay?: number
    readonly throttleFallbackDelay?: number
  }
}

/**
 * Retry context passed to the QuickBooks retry policy for one failed attempt
 *
 * @category models
 */
export interface RetryAttemptContext {
  /** Zero-based retry attempt index (0 on first failure). */
  readonly attempt: number
  /** Whether the operation is read-only or carries a documented idempotency key (`requestid`). */
  readonly replaySafe: boolean
  /** Typed failure produced by the attempt. */
  readonly error: QuickBooksApiError
}

/**
 * Retry policy contract controlling bounded retries for QuickBooks Online API calls.
 *
 * @category services
 */
export interface QuickBooksRetryShape {
  /** Active retry configuration bounds. */
  readonly config: QuickBooksRetryConfig
  /** Computes the next wait duration for a failed attempt, or None to stop retrying. */
  readonly nextDelay: (context: RetryAttemptContext) => O.Option<Duration.Duration>
}

/**
 * Service providing bounded retry decisions for QuickBooks Online operations.
 *
 * @category services
 */
export class QuickBooksRetry extends Context.Service<QuickBooksRetry, QuickBooksRetryShape>()(
  $I.id("QuickBooksRetry")
) {}

const clampDelay = (input: {
  readonly delay: Duration.Duration
  readonly maxDelay: Duration.Duration
}): Duration.Duration => (Duration.isGreaterThan(input.delay, input.maxDelay) ? input.maxDelay : input.delay)

const exponentialDelay = (input: {
  readonly baseDelay: Duration.Duration
  readonly attempt: number
  readonly maxDelay: Duration.Duration
}): Duration.Duration => {
  const factor = Math.pow(2, input.attempt)
  const scaled = Duration.millis(Duration.toMillis(input.baseDelay) * factor)
  return clampDelay({ delay: scaled, maxDelay: input.maxDelay })
}

/**
 * Builds a QuickBooksRetry layer from a bounded retry configuration.
 *
 * @category layers
 */
export const QuickBooksRetryFromConfig = (retryConfig: QuickBooksRetryConfig): Layer.Layer<QuickBooksRetry> =>
  Layer.sync(QuickBooksRetry, () => {
    const config: QuickBooksRetryShape["config"] = retryConfig
    const nextDelay: QuickBooksRetryShape["nextDelay"] = (context) => {
      if (context.attempt >= config.maxRetries) return O.none()
      if (QuickBooksRateLimitError.is(context.error)) {
        const delay = QuickBooksRateLimitError.effectiveDelay({
          error: context.error,
          fallback: config.throttleFallbackDelay
        })
        return O.some(clampDelay({ delay, maxDelay: config.maxDelay }))
      }
      if (QuickBooksTransientError.is(context.error)) {
        if (context.error.responseLost && !context.replaySafe) return O.none()
        const hinted = O.map(context.error.retryAfter, (delay) => clampDelay({ delay, maxDelay: config.maxDelay }))
        return O.orElse(hinted, () =>
          O.some(
            exponentialDelay({
              baseDelay: config.baseDelay,
              attempt: context.attempt,
              maxDelay: config.maxDelay
            })
          )
        )
      }
      return O.none()
    }
    return QuickBooksRetry.of({ config, nextDelay })
  })

/**
 * Default bounded retry layer honoring Retry-After and Intuit's 60-second throttle window.
 *
 * @category layers
 */
export const QuickBooksRetryDefault: Layer.Layer<QuickBooksRetry> = QuickBooksRetryFromConfig(
  QuickBooksRetryConfig.default
)

/**
 * Retry layer that disables automatic retries.
 *
 * @category layers
 */
export const QuickBooksRetryNone: Layer.Layer<QuickBooksRetry> = QuickBooksRetryFromConfig(QuickBooksRetryConfig.none)

/**
 * Runs an effect under the configured QuickBooksRetry service, sleeping on Effect's Clock between attempts.
 *
 * @category combinators
 */
export const executeWithRetry: {
  <A, R>(input: {
    readonly replaySafe: boolean
    readonly attempt: Effect.Effect<A, QuickBooksApiError, R>
  }): Effect.Effect<A, QuickBooksApiError, R | QuickBooksRetry>
} = Effect.fn("QuickBooksRetry.executeWithRetry")(function* <A, R>(input: {
  readonly replaySafe: boolean
  readonly attempt: Effect.Effect<A, QuickBooksApiError, R>
}): Effect.fn.Return<A, QuickBooksApiError, R | QuickBooksRetry> {
  const retry = yield* QuickBooksRetry
  const loop = Effect.fnUntraced(function* (attemptIndex: number): Effect.fn.Return<A, QuickBooksApiError, R> {
    return yield* Effect.catch(
      input.attempt,
      Effect.fnUntraced(function* (error: QuickBooksApiError): Effect.fn.Return<A, QuickBooksApiError, R> {
        const wait = retry.nextDelay({ attempt: attemptIndex, replaySafe: input.replaySafe, error })
        if (O.isNone(wait)) return yield* error
        yield* Effect.sleep(wait.value)
        return yield* loop(attemptIndex + 1)
      })
    )
  })
  return yield* loop(0)
})
