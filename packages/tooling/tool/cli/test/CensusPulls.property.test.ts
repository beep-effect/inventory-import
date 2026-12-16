/**
 * `ci census-pulls`'s schemas generate only valid values (SF-7), and a job's billed minutes are never negative and
 * never less than its length in whole minutes. A census's JSON keeps whole milliseconds, so its round trip is a case
 * of the census's own tests, not a property.
 *
 * @packageDocumentation
 */

import { describe, expect, it, prop } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import { WorkflowJob } from "../src/commands/Ci/Census.schema.ts"
import { billedMinutes } from "../src/commands/Ci/CensusPulls.rules.ts"
import {
  ChangedFile,
  ClassGates,
  EventCost,
  FilesAnswer,
  FilesPage,
  GateTimes,
  PageInfo,
  PerMerged,
  PullChangeClass,
  PullRequestNode,
  PullRequestRead,
  PullsAnswer,
  PullsCensus,
  PullsQuery,
  RunCost,
  Spread90
} from "../src/commands/Ci/CensusPulls.schema.ts"

describe("the pull request census's schemas", () => {
  it("generate only valid values", () => {
    new TestSchema.Asserts(PullChangeClass).arbitrary().verifyGeneration()
    new TestSchema.Asserts(PullsQuery).arbitrary().verifyGeneration()
    new TestSchema.Asserts(PullRequestRead).arbitrary().verifyGeneration()
    new TestSchema.Asserts(PageInfo).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ChangedFile).arbitrary().verifyGeneration()
    new TestSchema.Asserts(FilesPage).arbitrary().verifyGeneration()
    new TestSchema.Asserts(PullRequestNode).arbitrary().verifyGeneration()
    new TestSchema.Asserts(PullsAnswer).arbitrary().verifyGeneration()
    new TestSchema.Asserts(FilesAnswer).arbitrary().verifyGeneration()
    new TestSchema.Asserts(PerMerged).arbitrary().verifyGeneration()
    new TestSchema.Asserts(RunCost).arbitrary().verifyGeneration()
    new TestSchema.Asserts(EventCost).arbitrary().verifyGeneration()
    new TestSchema.Asserts(Spread90).arbitrary().verifyGeneration()
    new TestSchema.Asserts(GateTimes).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ClassGates).arbitrary().verifyGeneration()
    new TestSchema.Asserts(PullsCensus).arbitrary().verifyGeneration()
  })
})

const seconds = S.Int.check(S.isBetween({ minimum: -3_600, maximum: 86_400 }))

prop(
  "a job's billed minutes are never negative, and never fewer than its length in whole minutes nor a minute more",
  [Arbitrary.schema(seconds)],
  ([length]) => {
    const started = DateTime.makeUnsafe("2026-12-01T00:00:00Z")
    const job = WorkflowJob.make({
      name: "x",
      conclusion: O.some("success"),
      created_at: started,
      started_at: O.some(started),
      completed_at: started.pipe(DateTime.add({ seconds: length }), O.some)
    })
    const billed = billedMinutes(job)
    expect(billed).toBeGreaterThanOrEqual(0)
    expect(billed * 60).toBeGreaterThanOrEqual(length)
    expect(billed * 60 - Math.max(0, length)).toBeLessThan(60)
  }
)
