/**
 * The one shape of the package's acquisition plans: a number of attempts on one layer, an exponential wait, and a
 * retry only for a failure marked retryable.
 *
 * @packageDocumentation
 */

import type * as Config from "effect/Config"
import * as Duration from "effect/Duration"
import * as ExecutionPlan from "effect/ExecutionPlan"
import type * as Layer from "effect/Layer"
import * as Schedule from "effect/Schedule"
import * as AiError from "effect/ai/AiError"

/**
 * A plan that acquires the given layer up to `attempts` times, waiting `baseDelayMillis` and then twice as long each
 * time, and only while the failure is an `AiError` marked retryable.
 *
 * @category constructors
 */
export const retryablePlan = <A>(input: {
  readonly attempts: number
  readonly baseDelayMillis: number
  readonly layer: Layer.Layer<A, Config.ConfigError>
}) =>
  ExecutionPlan.make({
    attempts: input.attempts,
    provide: input.layer,
    schedule: Schedule.exponential(Duration.millis(input.baseDelayMillis), 2),
    while: (error: AiError.AiError | Config.ConfigError) => AiError.isAiError(error) && error.isRetryable
  })
