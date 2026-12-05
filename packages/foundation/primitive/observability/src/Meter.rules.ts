/**
 * The way our code writes on a metric: a value, under labels from the allowed subset (`MetricLabels`), so an id, a
 * name or what a person typed cannot label a series. The instruments themselves are declared once, in a
 * `.metrics.ts` file.
 * The one thing a reader must not break: this is the only module that calls `Metric.withAttributes`.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Metric from "effect/Metric"

import type { MetricLabels } from "./Keys.vocab.ts"

/**
 * Writes `value` on `self` under `labels`: a counter adds it, a histogram records it.
 *
 * **Example** (Rows a Confirm found ready)
 *
 * ```ts broken
 * yield* Meter.put(importRows, { "import.row.outcome": "ready" }, 155)
 * ```
 *
 * @category rules
 */
export const put: {
  <Input, State>(labels: MetricLabels, value: Input): (self: Metric.Metric<Input, State>) => Effect.Effect<void>
  <Input, State>(self: Metric.Metric<Input, State>, labels: MetricLabels, value: Input): Effect.Effect<void>
} = dual(
  3,
  <Input, State>(self: Metric.Metric<Input, State>, labels: MetricLabels, value: Input): Effect.Effect<void> =>
    self.pipe(Metric.withAttributes(labels), Metric.update(value))
)

/**
 * What `self` holds under `labels` now: a counter's count, a histogram's buckets. For a test, and for a page that
 * shows a number.
 *
 * **Example** (The count before and after)
 *
 * ```ts broken
 * const before = yield* Meter.read(importRows, { "import.row.outcome": "ready" })
 * ```
 *
 * @category rules
 */
export const read: {
  (labels: MetricLabels): <Input, State>(self: Metric.Metric<Input, State>) => Effect.Effect<State>
  <Input, State>(self: Metric.Metric<Input, State>, labels: MetricLabels): Effect.Effect<State>
} = dual(2, <Input, State>(self: Metric.Metric<Input, State>, labels: MetricLabels): Effect.Effect<State> =>
  self.pipe(Metric.withAttributes(labels), Metric.value)
)
