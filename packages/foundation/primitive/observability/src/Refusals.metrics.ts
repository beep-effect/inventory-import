/**
 * The count of typed failures Effect reported, by the failure's name: a refused write, a missing member, a model
 * that did not answer. The reporter of `Logging` adds to it as it writes the refusal's line.
 * The one thing a reader must not break: the label is the error's tag, never its message or a field.
 *
 * @packageDocumentation
 */

import * as Metric from "effect/Metric"

/**
 * Refusals reported, by `error.type`.
 *
 * @category constants
 */
export const refusals = Metric.counter("app_refusals", {
  description: "Typed failures reported, by the failure's name",
  incremental: true
})
