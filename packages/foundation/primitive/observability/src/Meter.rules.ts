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
 * @category programs
 */
export const put: {
  /**
   * Data-last. Set the labels and amount before supplying a metric.
   *
   * **Example** (Record the same batch size on two counters)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Metric from "effect/Metric"
   *
   * import * as Meter from "@beep/observability/Meter"
   *
   * const rows = Metric.counter("docs_meter_put_curried", { incremental: true })
   * const labels = { "import.row.outcome": "ready" } as const
   *
   *
   * const other = Metric.counter("docs_meter_other_rows", { incremental: true })
   * const countBatch = Meter.put(labels, 12)
   * const before = other.pipe(Meter.read(labels), Effect.runSync)
   * rows.pipe(countBatch, Effect.runSync)
   * other.pipe(countBatch, Effect.runSync)
   * const after = other.pipe(Meter.read(labels), Effect.runSync)
   *
   * after.count - before.count
   * // => 12
   * ```
   */
  <Input, State>(labels: MetricLabels, value: Input): (self: Metric.Metric<Input, State>) => Effect.Effect<void>
  /**
   * Data-first. Supply the metric, labels and amount in one call.
   *
   * **Example** (Record the number of rows a Confirm found ready)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Metric from "effect/Metric"
   *
   * import * as Meter from "@beep/observability/Meter"
   *
   * const rows = Metric.counter("docs_meter_ready", { incremental: true })
   * const labels = { "import.row.outcome": "ready" } as const
   *
   *
   * const before = rows.pipe(Meter.read(labels), Effect.runSync)
   * const put = Meter.put(rows, labels, 155)
   * Effect.runSync(put)
   * const after = rows.pipe(Meter.read(labels), Effect.runSync)
   *
   * after.count - before.count
   * // => 155
   * ```
   */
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
 * @category programs
 */
export const read: {
  /**
   * Data-last. Use one group of labels for repeated reads.
   *
   * **Example** (Measure the count change for one label group)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Metric from "effect/Metric"
   *
   * import * as Meter from "@beep/observability/Meter"
   *
   * const rows = Metric.counter("docs_meter_read_curried", { incremental: true })
   * const labels = { "import.row.outcome": "ready" } as const
   *
   *
   * const ready = Meter.read(labels)
   * const before = rows.pipe(ready, Effect.runSync)
   * rows.pipe(Meter.put(labels, 12), Effect.runSync)
   * const after = rows.pipe(ready, Effect.runSync)
   *
   * after.count - before.count
   * // => 12
   * ```
   */
  (labels: MetricLabels): <Input, State>(self: Metric.Metric<Input, State>) => Effect.Effect<State>
  /**
   * Data-first. Read a metric with its labels in one call.
   *
   * **Example** (Keep ready and left-out counts separate)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Metric from "effect/Metric"
   *
   * import * as Meter from "@beep/observability/Meter"
   *
   * const rows = Metric.counter("docs_meter_change", { incremental: true })
   * const labels = { "import.row.outcome": "ready" } as const
   *
   *
   * const leftOut = { "import.row.outcome": "left_out" } as const
   * const reading = Meter.read(rows, leftOut)
   * const before = Effect.runSync(reading)
   * rows.pipe(Meter.put(labels, 155), Effect.runSync)
   * const after = Effect.runSync(reading)
   *
   * after.count - before.count
   * // => 0
   * ```
   */
  <Input, State>(self: Metric.Metric<Input, State>, labels: MetricLabels): Effect.Effect<State>
} = dual(2, <Input, State>(self: Metric.Metric<Input, State>, labels: MetricLabels): Effect.Effect<State> =>
  self.pipe(Metric.withAttributes(labels), Metric.value)
)
