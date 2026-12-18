/**
 * Round trips for every public analytics schema.
 *
 * @packageDocumentation
 */

import { describe } from "@effect/vitest"

import { AnalyticsUnavailable, Count, DayOfRequests } from "@beep/cloudflare-analytics/Analytics"
import { roundTrips } from "@beep/schema-tests/RoundTrips"

describe("Cloudflare analytics", () => {
  roundTrips({ name: "Count", schema: Count })
  roundTrips({ name: "DayOfRequests", schema: DayOfRequests })
  roundTrips({ name: "AnalyticsUnavailable", schema: AnalyticsUnavailable })
})
