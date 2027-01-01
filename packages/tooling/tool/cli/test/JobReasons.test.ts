/**
 * Why a failed package check failed: the annotations that name a task, the ones that do not, and the calls the reading
 * may make.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"

import { RepoError } from "../src/Cli.errors.ts"
import { partitions } from "../src/commands/Check/CiPartitions.data.ts"
import { answersBeforePush, jobReasonOf, unsettledNamesOf } from "../src/commands/Check/JobReasons.rules.ts"
import { jobReasonsIn } from "../src/commands/Check/JobReasons.task.ts"
import type { PressureReport } from "../src/commands/Check/Pressure.schema.ts"
import { JobReason } from "../src/commands/Check/Pressure.schema.ts"
import {
  answerableNamesOf,
  hasFailed,
  holdsAnyOf,
  pressureLines,
  pressureTakeOf,
  reportOf
} from "../src/commands/Check/Pressure.task.ts"
import { CensusSpan, RunRead, WorkflowJob } from "../src/commands/Ci/Census.schema.ts"
import type { CiGitHubShape } from "../src/commands/Ci/CiGitHub.service.ts"
import { CiGitHub } from "../src/commands/Ci/CiGitHub.service.ts"
import { JobAnnotation } from "../src/commands/Orchestrator/Tell.schema.ts"
import { at, ciGitHubStandIn, jobOf, runOf } from "./support/ciGitHub.ts"

const packages = "Check, test and build (other workspaces)"

const said = (message: string): JobAnnotation =>
  JobAnnotation.make({ path: ".github", start_line: 1, annotation_level: "failure", message })

const failedTask = (task: string): JobAnnotation =>
  said(`command (/work/packages/catalog/domain) /opt/bun/bin/bun run ${task} exited (2)`)

const exitCode = said("Process completed with exit code 1.")

/** A failed job of that name, with its id unless the test leaves it out. */
const failedJob = (input: { readonly id: O.Option<number>; readonly name: string }): WorkflowJob =>
  WorkflowJob.make(
    Struct.assign(jobOf({ name: input.name, completed: "2026-12-26T10:00:00Z", conclusion: "failure" }), {
      id: input.id
    })
  )

const answerable = holdsAnyOf(answerableNamesOf(partitions))
const mayHoldTypes = holdsAnyOf(unsettledNamesOf(partitions))
const unsettled = (check: string) => mayHoldTypes(check) && !answerable(check)

/** The report of the jobs named, each with the annotations given for it, or with none read. */
const reportFor = (
  jobs: ReadonlyArray<{ readonly name: string; readonly annotations: O.Option<ReadonlyArray<JobAnnotation>> }>
): PressureReport => {
  const reasons = A.map(jobs, (job, index) => O.map(job.annotations, (list) => [index, jobReasonOf(list)] as const))
  return reportOf({
    records: [],
    jobs: A.map(jobs, ({ name }, index) => failedJob({ id: O.some(index), name })),
    told: [],
    late: () => true,
    answerable,
    unsettled,
    reasons: HashMap.fromIterable(A.getSomes(reasons))
  })
}

const ofOne = (input: { readonly name: string; readonly annotations: O.Option<ReadonlyArray<JobAnnotation>> }) =>
  reportFor([input]).answerable.onlyCi

describe("the reason a package check failed", () => {
  it("counts a failed type check in the second reading, whatever failed beside it", () => {
    for (const beside of [[], ["test"], ["build", "lint"]]) {
      const annotations = O.some(A.map([...beside, "check"], failedTask))
      expect(ofOne({ name: `Fleet / ${packages}`, annotations })).toBe(1)
    }
  })

  it("leaves a job out when only lint, tests or builds failed, and keeps it in the first reading", () => {
    for (const task of ["test", "test:second", "lint", "build"]) {
      const report = reportFor([{ name: packages, annotations: O.some([failedTask(task), exitCode]) }])
      expect(report.answerable.onlyCi).toBe(0)
      expect(report.every.onlyCi).toBe(1)
    }
  })

  it("counts a job whose annotations were not read or name no task", () => {
    expect(ofOne({ name: packages, annotations: O.none() })).toBe(1)
    expect(ofOne({ name: packages, annotations: O.some([]) })).toBe(1)
    expect(ofOne({ name: packages, annotations: O.some([exitCode]) })).toBe(1)
    expect(ofOne({ name: "The plan of this run", annotations: O.some([exitCode]) })).toBe(1)
  })

  it("does not trust a list as long as GitHub keeps from one step unless it names the type check", () => {
    const tests = A.makeBy(9, () => failedTask("test"))
    expect(jobReasonOf(tests)).toEqual(JobReason.cases.Named.make({ tasks: ["test"] }))
    expect(jobReasonOf([...tests, failedTask("build")])).toEqual(JobReason.cases.Unknown.make({}))
    expect(answersBeforePush(jobReasonOf([...tests, failedTask("check")]))).toBe(true)
  })

  it("asks for no reason where the name says enough", () => {
    for (const name of [
      "The model's proofs",
      "The app's slow tests, the first set",
      "Fallow audit",
      "The root laws",
      // Earlier names whose typing on the grid went to the app's job. Neither job ran a type check.
      "Slow tests and the data grid",
      "Slow tests (app-map, small packages and the data grid)"
    ]) {
      expect(unsettled(name), name).toBe(false)
    }
    expect(unsettled(`${packages} + The root laws`)).toBe(false)
    expect(unsettled(`The model's proofs + ${packages}`)).toBe(true)
  })

  it("prints each reason with its count and jobs, and the rank beside the known times", () => {
    const report = reportFor([
      { name: packages, annotations: O.some([failedTask("test"), failedTask("check")]) },
      { name: packages, annotations: O.some([failedTask("test")]) },
      { name: packages, annotations: O.none() },
      { name: packages, annotations: O.some([exitCode]) }
    ])
    const lines = pressureLines(
      pressureTakeOf({
        repository: "owner/name",
        asOf: at("2026-12-30T00:00:00Z"),
        span: CensusSpan.make({ since: at("2026-12-26T00:00:00Z"), until: at("2026-12-27T00:00:00Z") }),
        note: O.none(),
        report
      })
    )
    expect(lines).toContain("check + test: 1 (could answer before a push)")
    expect(lines).toContain("test: 1 (only CI answers)")
    expect(lines).toContain("reason unknown: 2 (could answer before a push)")
    expect(lines).toContain(`job 1  ${packages}  test`)
    expect(lines).toContain(
      "late checks that can answer before a push: the 90th percentile falls on rank 3 of 3, with 0 known times"
    )
  })
})

const readOf = (jobs: ReadonlyArray<WorkflowJob>) =>
  RunRead.make({ run: runOf({ id: 7, made: "2026-12-26T09:00:00Z" }), jobs })

/** The reading of two failed package checks and a passed one, with the GitHub and the allowance given. */
const reasonsWith = (input: {
  readonly given: Partial<CiGitHubShape>
  readonly allowed: number
  readonly ids: ReadonlyArray<O.Option<number>>
}) =>
  jobReasonsIn({
    repository: "owner/name",
    reads: [
      readOf([
        ...A.map(input.ids, (id, index) => failedJob({ id, name: `${packages} ${index}` })),
        jobOf({ name: packages })
      ])
    ],
    asked: hasFailed,
    allowed: input.allowed
  }).pipe(Effect.provideService(CiGitHub, ciGitHubStandIn({ given: input.given, kept: O.none() })))

const typesFailed: CiGitHubShape["jobAnnotations"] = () => Effect.succeed([failedTask("check")])
const named = JobReason.cases.Named.make({ tasks: ["check"] })

describe("reading the reasons from GitHub", () => {
  it.effect(
    "spends one call on each failed job and none on a passed one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const read = yield* reasonsWith({
        given: { jobAnnotations: typesFailed },
        allowed: 10,
        ids: [O.some(1), O.some(2)]
      })
      expect(read.made).toBe(2)
      expect(HashMap.get(read.reasons, 1)).toEqual(O.some(named))
      expect(HashMap.get(read.reasons, 2)).toEqual(O.some(named))
    })
  )

  it.effect(
    "finds the id of a job kept without one by listing its run again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const listed = failedJob({ id: O.some(41), name: `${packages} 0` })
      const later = WorkflowJob.make(
        Struct.assign(listed, {
          id: O.some(42),
          completed_at: O.some(at("2026-12-26T11:00:00Z"))
        })
      )
      const read = yield* reasonsWith({
        given: { jobAnnotations: typesFailed, jobsOf: () => Effect.succeed([later, listed]) },
        allowed: 10,
        ids: [O.none()]
      })
      expect(read.made).toBe(2)
      expect(A.map(read.jobs, (job) => job.id)).toEqual([O.some(41), O.none()])
      expect(HashMap.get(read.reasons, 41)).toEqual(O.some(named))
    })
  )

  it.effect(
    "stops at the allowance and leaves the other job without a reason",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const ids = [O.some(1), O.some(2)]
      const read = yield* reasonsWith({ given: { jobAnnotations: typesFailed }, allowed: 1, ids })
      expect(read.made).toBe(1)
      expect(HashMap.size(read.reasons)).toBe(1)
      const none = yield* reasonsWith({ given: {}, allowed: 0, ids })
      expect(none.made).toBe(0)
      expect(HashMap.size(none.reasons)).toBe(0)
    })
  )

  it.effect(
    "makes no further call after GitHub answers 403",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const refused: CiGitHubShape["jobAnnotations"] = ({ jobId }) =>
        Effect.fail(RepoError.make({ path: `job ${jobId}`, message: "HTTP 403: rate limit exceeded" }))
      const read = yield* reasonsWith({
        given: { jobAnnotations: refused },
        allowed: 100,
        ids: A.makeBy(20, (id) => O.some(id))
      })
      expect(HashMap.size(read.reasons)).toBe(0)
      expect(read.made).toBeLessThanOrEqual(4)
    })
  )
})
