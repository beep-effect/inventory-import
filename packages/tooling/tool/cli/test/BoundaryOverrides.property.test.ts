/**
 * Property tests proving all schemas in `BoundaryOverrides.schema.ts` generate only valid values and survive JSON
 * encoding round trips (SF-7).
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as TestSchema from "effect/testing/TestSchema"

import {
  BoundaryConfigChange,
  BoundaryManifestEntry,
  BoundaryManifestSnapshot,
  BoundaryOverrideSyncOutcome,
  BoundaryRefreshResult,
  catalogDomainConfigFile
} from "../src/commands/Lint/BoundaryOverrides.schema.ts"

describe("BoundaryOverrides schemas", () => {
  it("generate only valid values", () => {
    new TestSchema.Asserts(BoundaryOverrideSyncOutcome).arbitrary().verifyGeneration()
    new TestSchema.Asserts(BoundaryManifestEntry).arbitrary().verifyGeneration()
    new TestSchema.Asserts(BoundaryManifestSnapshot).arbitrary().verifyGeneration()
    new TestSchema.Asserts(BoundaryRefreshResult).arbitrary().verifyGeneration()
    new TestSchema.Asserts(BoundaryConfigChange).arbitrary().verifyGeneration()
  })

  it.effect(
    "round-trip BoundaryManifestEntry, BoundaryManifestSnapshot, and BoundaryConfigChange",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      yield* new TestSchema.Asserts(BoundaryManifestEntry).verifyRoundTripEffect()
      yield* new TestSchema.Asserts(BoundaryManifestSnapshot).verifyRoundTripEffect()
      yield* new TestSchema.Asserts(BoundaryConfigChange).verifyRoundTripEffect()
    })
  )

  it.effect(
    "round-trip millisecond-quantized DurationFromMillis cases in BoundaryOverrideSyncOutcome and BoundaryRefreshResult",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const outcome = BoundaryOverrideSyncOutcome.cases.Updated.make({
        file: catalogDomainConfigFile,
        deniedCount: 31,
        elapsed: Duration.millis(42)
      })
      const encodedOutcome: BoundaryOverrideSyncOutcome.Encoded = {
        _tag: "Updated",
        file: catalogDomainConfigFile,
        deniedCount: 31,
        elapsed: 42
      }
      yield* new TestSchema.Asserts(BoundaryOverrideSyncOutcome).encoding().succeedEffect(outcome, encodedOutcome)
      yield* new TestSchema.Asserts(BoundaryOverrideSyncOutcome).decoding().succeedEffect(encodedOutcome, outcome)

      const refresh = BoundaryRefreshResult.cases.ConfigUpdated.make({
        path: "packages/usage/domain/package.json",
        outcome,
        notified: true
      })
      const encodedRefresh: BoundaryRefreshResult.Encoded = {
        _tag: "ConfigUpdated",
        path: "packages/usage/domain/package.json",
        outcome: encodedOutcome,
        notified: true
      }
      yield* new TestSchema.Asserts(BoundaryRefreshResult).encoding().succeedEffect(refresh, encodedRefresh)
      yield* new TestSchema.Asserts(BoundaryRefreshResult).decoding().succeedEffect(encodedRefresh, refresh)
    })
  )
})
