/**
 * Property tests proving all schemas in `BoundaryOverrides.schema.ts` generate only valid values and survive JSON
 * encoding round trips (SF-7).
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { withStatics } from "@beep/schema/SchemaUtils"

import {
  BoundaryConfigChange,
  BoundaryManifestEntry,
  BoundaryManifestSnapshot,
  BoundaryOverrideSyncOutcome,
  BoundaryRefreshResult,
  catalogDomainConfigFile
} from "../src/commands/Lint/BoundaryOverrides.schema.ts"

const SyncOutcomeJson = S.fromJsonString(BoundaryOverrideSyncOutcome).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
const RefreshResultJson = S.fromJsonString(BoundaryRefreshResult).pipe(
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)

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
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const outcomeJson = `{"_tag":"Updated","file":"${catalogDomainConfigFile}","deniedCount":31,"elapsed":42}`
      const outcome = yield* SyncOutcomeJson.decodeEffect(outcomeJson)
      yield* new TestSchema.Asserts(SyncOutcomeJson).encoding().succeedEffect(outcome, outcomeJson)

      const refreshJson = `{"_tag":"ConfigUpdated","path":"packages/usage/domain/package.json","outcome":${outcomeJson},"notified":true}`
      const refresh = yield* RefreshResultJson.decodeEffect(refreshJson)
      yield* new TestSchema.Asserts(RefreshResultJson).encoding().succeedEffect(refresh, refreshJson)
    })
  )
})
