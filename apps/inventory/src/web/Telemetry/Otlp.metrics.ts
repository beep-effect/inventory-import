/**
 * What the browser measures of its own: pages opened with telemetry on, beside the spans of its API calls.
 * The one thing a reader must not break: the label is the page's first segment, never a path that names a record.
 *
 * @packageDocumentation
 */

import * as Metric from "effect/Metric"

/**
 * Pages opened with telemetry on, by the page's first segment.
 *
 * @category constants
 */
export const pageLoads = Metric.counter("web_page_loads", {
  description: "Pages opened with telemetry on",
  incremental: true
})
