/**
 * `ci relevance`'s schemas generate only valid values (SF-7), and the sharing of a job's billed minutes among its tasks
 * never makes or loses a minute.
 *
 * @packageDocumentation
 */

import { describe, expect, it, prop } from "@effect/vitest"
import * as A from "effect/Array"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { NightAsk, NightListing } from "../src/commands/Ci/NightListing.schema.ts"
import { billedShares } from "../src/commands/Ci/Relevance.rules.ts"
import {
  BroughtMerge,
  Causes,
  DocumentsCost,
  EventRelevance,
  JobTimes,
  JobVerdict,
  KeptSummary,
  LocalApart,
  LocalPaths,
  LocalRelevance,
  LocalRunRelevance,
  LocalTotals,
  NamedMinutes,
  PullRelevance,
  RelevanceReport,
  RelevanceTotals,
  RunTimes,
  TaskCause,
  TaskFacts,
  TaskVerdict,
  TurboGlobalInputs,
  TurboRunCommand,
  TurboRunTimes,
  TurboTaskCache,
  TurboTaskSpan,
  TurboTimedTask
} from "../src/commands/Ci/Relevance.schema.ts"

describe("the relevance report's schemas", () => {
  it("generate only valid values", () => {
    new TestSchema.Asserts(TurboTaskSpan).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TurboTaskCache).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TurboTimedTask).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TurboGlobalInputs).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TurboRunCommand).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TurboRunTimes).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TaskFacts).arbitrary().verifyGeneration()
    new TestSchema.Asserts(JobTimes).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RunTimes).arbitrary().verifyGeneration()
    new TestSchema.Asserts(JobVerdict).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TaskCause).arbitrary().verifyGeneration()
    new TestSchema.Asserts(TaskVerdict).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Causes).arbitrary().verifyGeneration()
    new TestSchema.Asserts(EventRelevance).arbitrary().verifyGeneration()
    new TestSchema.Asserts(NamedMinutes).arbitrary().verifyGeneration()
    new TestSchema.Asserts(BroughtMerge).arbitrary().verifyGeneration()
    new TestSchema.Asserts(PullRelevance).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RelevanceTotals).arbitrary().verifyGeneration()
    new TestSchema.Asserts(DocumentsCost).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LocalPaths).arbitrary().verifyGeneration()
    new TestSchema.Asserts(KeptSummary).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LocalRunRelevance).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LocalApart).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LocalTotals).arbitrary().verifyGeneration()
    new TestSchema.Asserts(LocalRelevance).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RelevanceReport).arbitrary().verifyGeneration()
    new TestSchema.Asserts(NightAsk).arbitrary().verifyGeneration()
    new TestSchema.Asserts(NightListing).arbitrary().verifyGeneration()
  })

  it.effect("keep a run's kept times through the cache's JSON", () =>
    new TestSchema.Asserts(RunTimes).verifyRoundTripEffect()
  )

  it.effect("keep a night's listing through the cache's JSON", () =>
    new TestSchema.Asserts(NightListing).verifyRoundTripEffect()
  )
})

const spans = S.Array(
  S.Tuple([
    S.Int.check(S.isBetween({ minimum: 0, maximum: 10_000 })),
    S.Int.check(S.isBetween({ minimum: 0, maximum: 10_000 }))
  ])
)

prop(
  "a job's billed minutes are shared whole among its tasks when one of them ran, and not at all otherwise",
  [spans, S.Int.check(S.isBetween({ minimum: 0, maximum: 360 }))],
  ([pairs, billed]) => {
    const tasks = A.map(pairs, ([one, other], index) =>
      TaskFacts.make({
        taskId: `t${index}`,
        task: "test",
        touched: [],
        globalTouched: [],
        dependencies: [],
        replayed: false,
        forced: false,
        span: O.some(TurboTaskSpan.make({ startTime: Math.min(one, other), endTime: Math.max(one, other) }))
      })
    )
    const shares = billedShares({ billed, tasks })
    const ran = A.some(pairs, ([one, other]) => one !== other)
    expect(A.every(shares, (share) => share >= 0)).toBe(true)
    expect(Num.round(Num.sumAll(shares), 6)).toBe(ran ? billed : 0)
  }
)
