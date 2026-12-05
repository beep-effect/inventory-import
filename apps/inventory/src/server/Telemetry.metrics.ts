/**
 * What the site's Worker measures of its own HTTP: how many API requests it answered and how long each took, by
 * method, route group and status class. `RequestMetrics` of `Telemetry.layer.ts` writes on them.
 * The one thing a reader must not break: the route is a group ("/api/v1/activity"), never a path with an id.
 *
 * @packageDocumentation
 */

import * as Metric from "effect/Metric"

/**
 * API requests the Worker answered, by method, route group and status class (`2xx`).
 *
 * @category constants
 */
export const httpRequests = Metric.counter("http_requests", {
  description: "API requests answered, by method, route group and status class",
  incremental: true
})

/**
 * How long the Worker took to answer an API request, in milliseconds.
 *
 * @category constants
 */
export const httpDuration = Metric.histogram("http_duration_ms", {
  description: "Time to answer an API request, in milliseconds",
  boundaries: [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 15000, 30000, 60000]
})
