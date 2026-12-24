/**
 * `ci census`'s schemas generate only valid values (SF-7), and a percentile is always one of the times it was given,
 * never shorter than p50 at p95. A census's JSON keeps whole milliseconds, so its round trip is a case of the
 * census's own tests, not a property.
 *
 * @packageDocumentation
 */

import { describe, expect, it, prop } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { percentile } from "../src/commands/Ci/Census.rules.ts"
import {
  AnswerTally,
  Census,
  CensusEvent,
  CensusSpan,
  CensusWorkflow,
  CiEvent,
  Conclusion,
  EventTally,
  JobTally,
  JobsPage,
  MainTally,
  RunRead,
  RunsPage,
  SpanListing,
  Spread,
  WorkflowJob,
  WorkflowRun
} from "../src/commands/Ci/Census.schema.ts"
import { AttemptRef } from "../src/commands/Ci/CensusCache.service.ts"
import { CallCount, CallPlan, CensusTake, CoreQuota, RunsWithJobs } from "../src/commands/Ci/CensusQuota.schema.ts"
import { RunRef, RunsQuery } from "../src/commands/Ci/CiGitHub.service.ts"

describe("the census's schemas", () => {
  it("generate only valid values", () => {
    new TestSchema.Asserts(CiEvent).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CensusEvent).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CensusWorkflow).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Conclusion).arbitrary().verifyGeneration()
    new TestSchema.Asserts(WorkflowRun).arbitrary().verifyGeneration()
    new TestSchema.Asserts(WorkflowJob).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RunsPage).arbitrary().verifyGeneration()
    new TestSchema.Asserts(JobsPage).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CensusSpan).arbitrary().verifyGeneration()
    new TestSchema.Asserts(SpanListing).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RunRead).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Spread).arbitrary().verifyGeneration()
    new TestSchema.Asserts(EventTally).arbitrary().verifyGeneration()
    new TestSchema.Asserts(JobTally).arbitrary().verifyGeneration()
    new TestSchema.Asserts(AnswerTally).arbitrary().verifyGeneration()
    new TestSchema.Asserts(MainTally).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Census).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RunsQuery).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RunRef).arbitrary().verifyGeneration()
    new TestSchema.Asserts(AttemptRef).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CoreQuota).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CallCount).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CallPlan).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RunsWithJobs).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CensusTake).arbitrary().verifyGeneration()
  })
})

const millis = S.Int.check(S.isBetween({ minimum: 0, maximum: 86_400_000 }))

prop(
  "a percentile is one of the times given, and p95 is never shorter than p50",
  [Arbitrary.schema(S.Array(millis).check(S.isMinLength(1)))],
  ([values]) => {
    const times = A.map(values, Duration.millis)
    const p50 = percentile(times, 50)
    const p95 = percentile(times, 95)
    const given = (time: Duration.Duration) => A.some(times, (one) => Duration.equals(one, time))
    expect(O.exists(p50, given)).toBe(true)
    expect(O.exists(p95, given)).toBe(true)
    expect(O.exists(O.all([p50, p95]), ([middle, high]) => Duration.isGreaterThanOrEqualTo(high, middle))).toBe(true)
  }
)
