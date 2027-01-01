/**
 * `ci census`'s rules over fixture runs and jobs: the nearest-rank percentile, a window halved when its listing reaches
 * GitHub's cap, first attempts only, and the census each table prints. The program runs against a stand-in GitHub, so
 * no test reaches the network.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"
import * as TestConsole from "effect/testing/TestConsole"

import { CheckFailed, RepoError } from "../src/Cli.errors.ts"
import {
  answeredFloor,
  begunNoStep,
  ceilingProblems,
  censusLines,
  censusOf,
  firstAttempts,
  halves,
  notStarted,
  percentile,
  runListingCap,
  slowestJudged,
  spanFits,
  spanOverCap,
  spanQuery,
  toMeasure
} from "../src/commands/Ci/Census.rules.ts"
import type { Conclusion } from "../src/commands/Ci/Census.schema.ts"
import { Census, CensusSpan, RunRead, SpanListing, WorkflowJob } from "../src/commands/Ci/Census.schema.ts"
import { census, censusIn, ghAtOnce, jobsOfListed, listedWindow, runsWithJobs } from "../src/commands/Ci/Census.task.ts"
import type { AttemptRef, CensusCacheShape } from "../src/commands/Ci/CensusCache.service.ts"
import { CensusCache } from "../src/commands/Ci/CensusCache.service.ts"
import type { CensusTake } from "../src/commands/Ci/CensusQuota.schema.ts"
import { CoreQuota } from "../src/commands/Ci/CensusQuota.schema.ts"
import type { CiGitHubShape } from "../src/commands/Ci/CiGitHub.service.ts"
import { CiGitHub, RunsQuery } from "../src/commands/Ci/CiGitHub.service.ts"
import { timeLimit } from "../src/commands/Ci/TimeLimit.task.ts"
import { at, ciGitHubStandIn, jobOf, runOf } from "./support/ciGitHub.ts"

const seconds = (values: ReadonlyArray<number>): ReadonlyArray<Duration.Duration> => A.map(values, Duration.seconds)

const secondsOf = (time: O.Option<Duration.Duration>): O.Option<number> => O.map(time, Duration.toSeconds)

const span = CensusSpan.make({ since: at("2026-12-01T00:00:00Z"), until: at("2026-12-02T00:00:00Z") })

/** A cache that keeps nothing: every attempt is read fresh. */
const emptyCache = CensusCache.of({
  kept: Effect.fn("CensusCache.kept")(() => Effect.succeedNone),
  through: Effect.fn("CensusCache.through")((read: Parameters<CensusCacheShape["through"]>[0]) => read.fresh)
})

describe("percentile, by nearest rank", () => {
  it("is none for no times", () => {
    assertNone(percentile(A.empty<Duration.Duration>(), 50))
  })

  it("is the middle of three, whatever their order", () => {
    expect(secondsOf(percentile(seconds([30, 10, 20]), 50))).toEqual(O.some(20))
  })

  it("is the lower middle of four, never a mean of two", () => {
    expect(secondsOf(percentile(seconds([40, 10, 30, 20]), 50))).toEqual(O.some(20))
  })

  it("is the nineteenth of twenty at p95, and the twentieth at p100", () => {
    const twenty = seconds(A.makeBy(20, Num.increment))
    expect(secondsOf(percentile(twenty, 95))).toEqual(O.some(19))
    expect(secondsOf(percentile(twenty, 100))).toEqual(O.some(20))
  })

  it("is the one time there is, at any rank", () => {
    expect(secondsOf(percentile(seconds([7]), 95))).toEqual(O.some(7))
    expect(secondsOf(percentile(seconds([7]), 0))).toEqual(O.some(7))
  })

  it("pipes", () => {
    expect(secondsOf(pipe(seconds([1, 2, 3]), percentile(50)))).toEqual(O.some(2))
  })
})

describe("a window's listing", () => {
  const runs = (count: number) => A.makeBy(count, (index) => runOf({ id: index + 1, made: "2026-12-01T01:00:00Z" }))

  it("fits under the cap when it holds as many as GitHub counted", () => {
    expect(spanFits(SpanListing.make({ span, total: 999, runs: runs(999) }))).toBe(true)
  })

  it("does not fit at the cap", () => {
    expect(spanFits(SpanListing.make({ span, total: runListingCap, runs: runs(runListingCap) }))).toBe(false)
  })

  it("does not fit when GitHub counted more than it gave", () => {
    expect(spanFits(SpanListing.make({ span, total: 1500, runs: runs(900) }))).toBe(false)
  })

  it("is taken as it is when the window is under two seconds", () => {
    const short = CensusSpan.make({ since: at("2026-12-01T00:00:00Z"), until: at("2026-12-01T00:00:00Z") })
    expect(spanFits(SpanListing.make({ span: short, total: 1500, runs: runs(runListingCap) }))).toBe(true)
  })

  it("is over the cap by GitHub's count alone, unless it is too short to cut", () => {
    const short = CensusSpan.make({ since: at("2026-12-01T00:00:00Z"), until: at("2026-12-01T00:00:00Z") })
    expect(spanOverCap({ span, total: runListingCap - 1 })).toBe(false)
    expect(spanOverCap({ span, total: runListingCap })).toBe(true)
    expect(spanOverCap({ span: short, total: runListingCap })).toBe(false)
  })

  it("is halved at its middle second, the second half starting a second later", () => {
    expect(A.map(halves(span), spanQuery)).toEqual([
      "2026-12-01T00:00:00Z..2026-12-01T12:00:00Z",
      "2026-12-01T12:00:01Z..2026-12-02T00:00:00Z"
    ])
  })
})

describe("first attempts", () => {
  it("leaves a rerun out and counts each run once", () => {
    const listed = [
      runOf({ id: 1, made: "2026-12-01T01:00:00Z" }),
      runOf({ id: 1, made: "2026-12-01T01:00:00Z" }),
      runOf({ id: 2, made: "2026-12-01T02:00:00Z", attempt: 2 }),
      runOf({ id: 3, made: "2026-12-01T03:00:00Z", event: "workflow_dispatch" })
    ]
    const { first, reruns } = firstAttempts(listed)
    expect(A.map(first, (run) => run.id)).toEqual([1, 3])
    expect(A.map(reruns, (run) => run.id)).toEqual([2])
    expect(A.map(toMeasure("ci.yml")(listed), (run) => run.id)).toEqual([1])
  })
})

/** Two pull requests, a rerun, two pushes to main (one red), a release push and a run of another event. */
const fixture = () => {
  const passed = runOf({ id: 1, made: "2026-12-01T10:00:00Z" })
  const failed = runOf({ id: 2, made: "2026-12-01T11:00:00Z", conclusion: "failure" })
  const rerun = runOf({ id: 3, made: "2026-12-01T12:00:00Z", attempt: 2 })
  const mainGreen = runOf({ id: 4, made: "2026-12-01T13:00:00Z", event: "push", branch: "main" })
  const mainRed = runOf({ id: 5, made: "2026-12-01T14:00:00Z", event: "push", branch: "main", conclusion: "failure" })
  const release = runOf({ id: 6, made: "2026-12-01T15:00:00Z", event: "push", branch: "release/1.0" })
  const dispatched = runOf({ id: 7, made: "2026-12-01T16:00:00Z", event: "workflow_dispatch" })
  const listed = [passed, failed, rerun, mainGreen, mainRed, release, dispatched]
  const reads = [
    RunRead.make({
      run: passed,
      jobs: [
        jobOf({
          name: "The root laws",
          made: "2026-12-01T10:00:00Z",
          started: "2026-12-01T10:01:00Z",
          completed: "2026-12-01T10:09:00Z"
        }),
        jobOf({
          name: "Check, test and build",
          made: "2026-12-01T10:09:00Z",
          started: "2026-12-01T10:10:00Z",
          completed: "2026-12-01T10:10:05Z"
        })
      ]
    }),
    RunRead.make({
      run: failed,
      jobs: [
        jobOf({
          name: "The root laws",
          made: "2026-12-01T11:00:00Z",
          started: "2026-12-01T11:03:00Z",
          completed: "2026-12-01T11:13:00Z",
          conclusion: "failure"
        }),
        jobOf({ name: "Two reviewers on one draft", made: "2026-12-01T11:00:00Z", conclusion: "skipped" }),
        jobOf({
          name: "Check, test and build",
          made: "2026-12-01T11:13:00Z",
          started: "2026-12-01T11:20:00Z",
          completed: "2026-12-01T11:20:03Z",
          conclusion: "failure"
        })
      ]
    }),
    RunRead.make({
      run: mainGreen,
      jobs: [
        jobOf({
          name: "The root laws",
          made: "2026-12-01T13:00:00Z",
          started: "2026-12-01T13:00:00Z",
          completed: "2026-12-01T13:05:00Z",
          conclusion: "cancelled"
        })
      ]
    }),
    RunRead.make({ run: mainRed, jobs: A.empty() }),
    RunRead.make({ run: release, jobs: A.empty() })
  ]
  return { listed, reads }
}

describe("the census", () => {
  const { listed, reads } = fixture()
  const found = censusOf({ workflow: "ci.yml", span, listed, reads })

  it("counts every run read, and the reruns and other events apart", () => {
    expect(found.runsRead).toBe(7)
    expect(found.rerunsLeftOut).toBe(1)
    expect(found.otherEventsLeftOut).toBe(1)
  })

  it("counts each event's first attempts by how they ended", () => {
    const byEvent = A.map(found.events, (tally) => [
      tally.event,
      tally.completed,
      tally.success,
      tally.failure,
      tally.cancelled,
      tally.other
    ])
    expect(byEvent).toEqual([
      ["pull_request", 2, 1, 1, 0, 0],
      ["merge_group", 0, 0, 0, 0, 0],
      ["push", 3, 2, 1, 0, 0]
    ])
  })

  it("names main's failed pushes, and not a release branch's", () => {
    expect([found.main.runs, found.main.failed]).toEqual([2, 1])
    expect(censusLines(found)).toContain("Push runs to main: 1 of 2 failed (50%): main was red in this window.")
  })

  it("times a required name from the run being made to its answer", () => {
    const pullRequest = A.findFirst(
      found.answers,
      (tally) => tally.event === "pull_request" && tally.name === "Check, test and build"
    )
    expect(O.map(pullRequest, (tally) => [tally.answered, tally.unanswered])).toEqual(O.some([2, 0]))
    // 10:00 to 10:10:05 is 605 s; 11:00 to 11:20:03 is 1203 s.
    expect(O.flatMap(pullRequest, (tally) => secondsOf(tally.time.p50))).toEqual(O.some(605))
    expect(O.flatMap(pullRequest, (tally) => secondsOf(tally.time.p95))).toEqual(O.some(1203))
    // A push to main starts neither name, so none of its runs is counted as one that did not answer.
    expect(A.dedupe(A.map(found.answers, (tally) => tally.event))).toEqual(["pull_request", "merge_group"])
  })

  it("measures a job's wait and work, leaving a cancelled or skipped job out of both", () => {
    const laws = A.findFirst(found.jobs, (tally) => tally.event === "pull_request" && tally.name === "The root laws")
    expect(O.map(laws, (tally) => [tally.runs, tally.leftOut])).toEqual(O.some([2, 0]))
    expect(O.flatMap(laws, (tally) => secondsOf(tally.wait.p50))).toEqual(O.some(60))
    expect(O.flatMap(laws, (tally) => secondsOf(tally.wait.p95))).toEqual(O.some(180))
    expect(O.flatMap(laws, (tally) => secondsOf(tally.work.p50))).toEqual(O.some(480))
    expect(O.flatMap(laws, (tally) => secondsOf(tally.work.p95))).toEqual(O.some(600))
    const skipped = A.findFirst(found.jobs, (tally) => tally.name === "Two reviewers on one draft")
    expect(O.map(skipped, (tally) => [tally.runs, tally.leftOut, tally.noRunner])).toEqual(O.some([1, 1, 1]))
    expect(O.flatMap(skipped, (tally) => tally.work.p95)).toEqual(O.none())
    const cancelled = A.findFirst(found.jobs, (tally) => tally.event === "push" && tally.name === "The root laws")
    expect(O.map(cancelled, (tally) => [tally.runs, tally.leftOut, tally.noRunner])).toEqual(O.some([1, 1, 1]))
  })

  it("prints jobs by name within each event", () => {
    expect(A.map(found.jobs, (tally) => `${tally.event} ${tally.name}`)).toEqual([
      "pull_request Check, test and build",
      "pull_request The root laws",
      "pull_request Two reviewers on one draft",
      "push The root laws"
    ])
  })

  it.effect(
    "is written as JSON and read back as itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const text = yield* Census.FromJson.encodeEffect(found)
      const back = yield* Census.FromJson.decodeEffect(text)
      const again = yield* Census.FromJson.encodeEffect(back)
      expect(again).toBe(text)
      expect(back.jobs.length).toBe(found.jobs.length)
    })
  )

  it("says a window with no failed push of main was green", () => {
    const green = censusOf({
      workflow: "ci.yml",
      span,
      listed: [runOf({ id: 9, made: "2026-12-01T01:00:00Z", event: "push", branch: "main" })],
      reads: A.empty()
    })
    expect(censusLines(green)).toContain("Push runs to main: 0 of 1 failed (0%): main was green in this window.")
  })

  it("combines Fleet-prefixed and unprefixed job names into one answer and job tally", () => {
    const unprefixed = runOf({ id: 10, made: "2026-12-01T10:00:00Z" })
    const fleet = runOf({ id: 11, made: "2026-12-01T11:00:00Z" })
    const mixed = censusOf({
      workflow: "ci.yml",
      span,
      listed: [unprefixed, fleet],
      reads: [
        RunRead.make({
          run: unprefixed,
          jobs: [
            jobOf({
              name: "The root laws",
              made: "2026-12-01T10:00:00Z",
              started: "2026-12-01T10:01:00Z",
              completed: "2026-12-01T10:05:00Z"
            }),
            jobOf({
              name: "Check, test and build",
              made: "2026-12-01T10:05:00Z",
              started: "2026-12-01T10:05:00Z",
              completed: "2026-12-01T10:06:00Z"
            })
          ]
        }),
        RunRead.make({
          run: fleet,
          jobs: [
            jobOf({
              name: "Fleet / The root laws",
              made: "2026-12-01T11:00:00Z",
              started: "2026-12-01T11:01:00Z",
              completed: "2026-12-01T11:07:00Z"
            }),
            jobOf({
              name: "Fleet / Check, test and build",
              made: "2026-12-01T11:07:00Z",
              started: "2026-12-01T11:07:00Z",
              completed: "2026-12-01T11:08:00Z"
            })
          ]
        })
      ]
    })
    const gate = A.findFirst(
      mixed.answers,
      (tally) => tally.event === "pull_request" && tally.name === "Check, test and build"
    )
    expect(O.map(gate, (tally) => tally.answered)).toEqual(O.some(2))
    const laws = A.findFirst(mixed.jobs, (tally) => tally.event === "pull_request" && tally.name === "The root laws")
    expect(O.map(laws, (tally) => tally.runs)).toEqual(O.some(2))
  })
})

describe("another workflow's census", () => {
  const pushed = runOf({ id: 20, made: "2026-12-01T10:00:00Z", event: "workflow_run", branch: "main" })
  const asked = runOf({ id: 21, made: "2026-12-01T11:00:00Z", event: "workflow_dispatch", branch: "main" })
  const moved = jobOf({
    name: "Move the reference point",
    started: "2026-12-01T10:00:00Z",
    completed: "2026-12-01T10:02:00Z"
  })
  const found = censusOf({
    workflow: "reference.yml",
    span,
    listed: [pushed, asked],
    reads: [RunRead.make({ run: pushed, jobs: [moved] })]
  })

  it("counts the events that workflow runs on, and no other", () => {
    expect(A.map(found.events, (tally) => [tally.event, tally.completed])).toEqual([["workflow_run", 1]])
    expect(found.otherEventsLeftOut).toBe(1)
    expect(A.map(found.jobs, (tally) => tally.name)).toEqual(["Move the reference point"])
  })

  it("names its workflow and leaves out main's pushes and the required names, which are ci.yml's", () => {
    const printed = A.join(censusLines(found), "\n")
    expect(printed).toContain("reference.yml runs made from")
    expect(printed).not.toContain("Push runs to main")
    expect(printed).not.toContain("required name")
  })
})

// One day of runs of one job on every event, with the job's work in seconds for each run of a merge group.
const dayOf = (input: { readonly merges: ReadonlyArray<number>; readonly answered: number }) => {
  const runs = (event: string) => (work: ReadonlyArray<number>) =>
    A.map(work, (took, index) =>
      RunRead.make({
        run: runOf({ id: Str.length(event) * 1000 + index, made: "2026-12-01T01:00:00Z", event, branch: "main" }),
        jobs: [
          jobOf({
            name: "Fleet / The root laws",
            started: "2026-12-01T01:00:00Z",
            completed: at("2026-12-01T01:00:00Z").pipe(DateTime.add({ seconds: took }), DateTime.formatIso)
          })
        ]
      })
    )
  const steady = A.makeBy(input.answered, () => 60)
  const reads = [...runs("pull_request")(steady), ...runs("push")(steady), ...runs("merge_group")(input.merges)]
  return { reads, listed: A.map(reads, (read) => read.run) }
}

// The same day, each merge group's run holding these jobs too.
const besideMerges =
  (day: ReturnType<typeof dayOf>) =>
  (jobsOf: (index: number) => ReadonlyArray<WorkflowJob>): ReturnType<typeof dayOf> => ({
    listed: day.listed,
    reads: A.map(day.reads, (read) =>
      read.run.event === "merge_group"
        ? RunRead.make({ run: read.run, jobs: [...read.jobs, ...jobsOf(read.run.id % 1000)] })
        : read
    )
  })

describe("the ceiling on a job's work", () => {
  const problems = (day: ReturnType<typeof dayOf>) =>
    ceilingProblems({ census: censusOf({ workflow: "ci.yml", span, ...day }), ceiling: Duration.seconds(300) })
  const merges = (slow: ReadonlyArray<number>) => [...A.makeBy(answeredFloor - slow.length, () => 200), ...slow]

  it("lets one run in twenty be slow, and a job take exactly the ceiling", () => {
    expect(problems(dayOf({ merges: merges([300, 900]), answered: answeredFloor }))).toEqual([])
  })

  it("names the job and the event over it", () => {
    expect(problems(dayOf({ merges: merges([301, 900]), answered: answeredFloor }))).toEqual([
      "merge_group: The root laws takes 301 s at p95 over 20 runs, more than 300 s."
    ])
  })

  it("does not judge an event on too few answered runs, or on none", () => {
    expect(problems(dayOf({ merges: [], answered: answeredFloor - 1 }))).toEqual([
      "pull_request: 19 answered runs in this window; a p95 needs 20.",
      "merge_group: 0 answered runs in this window; a p95 needs 20.",
      "push: 19 answered runs in this window; a p95 needs 20."
    ])
  })

  const whole = dayOf({ merges: merges([]), answered: answeredFloor })
  const took = (name: string) => jobOf({ name, started: "2026-12-01T01:00:00Z", completed: "2026-12-01T01:01:00Z" })
  const notStartedOn = (day: ReturnType<typeof dayOf>) => notStarted(censusOf({ workflow: "ci.yml", span, ...day }))

  const slowestOn = (day: ReturnType<typeof dayOf>) => slowestJudged(censusOf({ workflow: "ci.yml", span, ...day }))

  it("judges a job measured fewer than 20 times by its slowest run, over every runner that held it, and names it", () => {
    const reasoner = (input: { readonly name: string; readonly completed: string }) =>
      jobOf({ ...input, started: "2026-12-01T01:00:00Z" })
    const thin = (completed: string) =>
      besideMerges(whole)((index) =>
        index < 18
          ? [reasoner({ name: "Fleet / The reasoner", completed: "2026-12-01T01:01:00Z" })]
          : index === 18
            ? [reasoner({ name: "Fleet / The reasoner + The model's proofs", completed })]
            : A.empty()
      )
    expect(problems(thin("2026-12-01T01:05:00Z"))).toEqual([])
    expect(slowestOn(thin("2026-12-01T01:05:00Z"))).toEqual([
      "merge_group: judged by the slowest run, with fewer than 20 measured (measured runs, slowest): The model's proofs (1 of 1 started, 300 s), The reasoner (19 of 19 started, 300 s)."
    ])
    expect(problems(thin("2026-12-01T01:05:01Z"))).toEqual([
      "merge_group: The reasoner + The model's proofs takes 301 s at p95 over 1 runs, more than 300 s."
    ])
    expect(slowestOn(whole)).toEqual([])
  })

  it("refuses a job stopped after it held its runner for longer than the ceiling, whatever its measured runs say", () => {
    const reasoner = "Fleet / The reasoner"
    const stoppedAt = (input: { readonly made: string; readonly completed: string }) =>
      besideMerges(whole)((index) =>
        index === 0
          ? [took(reasoner)]
          : [jobOf({ name: reasoner, started: "2026-12-01T01:00:00Z", conclusion: "cancelled", ...input })]
      )
    const waited = "2026-12-01T00:59:00Z"
    const atItsLimit = stoppedAt({ made: waited, completed: "2026-12-01T01:15:00Z" })
    expect(problems(atItsLimit)).toEqual([
      "merge_group: The reasoner was cancelled after 900 s on its runner, more than 300 s, so it takes longer than that."
    ])
    expect(slowestOn(atItsLimit)).toEqual([
      "merge_group: judged by the slowest run, with fewer than 20 measured (measured runs, slowest): The reasoner (1 of 20 started, 60 s)."
    ])
    // Stopped sooner, it says nothing of its length; and one that never held a runner only waited.
    expect(problems(stoppedAt({ made: waited, completed: "2026-12-01T01:05:00Z" }))).toEqual([])
    const waitedOnly = stoppedAt({ made: "2026-12-01T01:00:00Z", completed: "2026-12-01T01:15:00Z" })
    expect(problems(waitedOnly)).toEqual([])
    expect(slowestOn(waitedOnly)).toEqual([
      "merge_group: judged by the slowest run, with fewer than 20 measured (measured runs, slowest): The reasoner (1 of 1 started, 60 s)."
    ])
    const neverHeld = besideMerges(whole)(() => [jobOf({ name: reasoner, conclusion: "cancelled" })])
    expect(problems(neverHeld)).toEqual([])
    expect(notStartedOn(neverHeld)).toEqual(["merge_group: not started in this window, so not judged: The reasoner."])
  })

  it("names a job cancelled on its runner before a step began, with its run, and does not judge it", () => {
    const reasoner = "Fleet / The reasoner"
    const beside = (fields: { readonly conclusion: Conclusion; readonly begun?: boolean }) =>
      besideMerges(whole)((index) =>
        index === 0
          ? [
              jobOf({
                name: reasoner,
                made: "2026-12-01T00:59:00Z",
                started: "2026-12-01T01:00:00Z",
                completed: "2026-12-01T01:05:01Z",
                ...fields
              })
            ]
          : [took(reasoner)]
      )
    const namedOn = (day: ReturnType<typeof dayOf>) => begunNoStep(censusOf({ workflow: "ci.yml", span, ...day }))
    const over =
      "merge_group: The reasoner was cancelled after 301 s on its runner, more than 300 s, so it takes longer than that."
    const idle = beside({ conclusion: "cancelled", begun: false })
    expect(problems(idle)).toEqual([])
    expect(namedOn(idle)).toEqual([
      "merge_group: cancelled on a runner before a step began, so not judged: The reasoner (run 11000, 301 s)."
    ])
    expect(slowestOn(idle)).toEqual([
      "merge_group: judged by the slowest run, with fewer than 20 measured (measured runs, slowest): The reasoner (19 of 19 started, 60 s)."
    ])
    // Once a step began it is judged, and so is a job an older cache says nothing about.
    expect(problems(beside({ conclusion: "cancelled", begun: true }))).toEqual([over])
    expect(problems(beside({ conclusion: "cancelled" }))).toEqual([over])
    expect(namedOn(beside({ conclusion: "cancelled", begun: true }))).toEqual([])
    expect(namedOn(beside({ conclusion: "cancelled" }))).toEqual([])
  })

  it("judges a job that failed or timed out before a step began", () => {
    const ended = (conclusion: Conclusion) =>
      besideMerges(whole)((index) =>
        index < 2
          ? [
              jobOf({
                name: "Fleet / The reasoner",
                started: "2026-12-01T01:00:00Z",
                completed: "2026-12-01T01:05:01Z",
                conclusion,
                begun: false
              })
            ]
          : [took("Fleet / The reasoner")]
      )
    A.forEach(["failure", "timed_out"] satisfies ReadonlyArray<Conclusion>, (conclusion) => {
      expect(problems(ended(conclusion))).toEqual([
        "merge_group: The reasoner takes 301 s at p95 over 20 runs, more than 300 s."
      ])
      expect(begunNoStep(censusOf({ workflow: "ci.yml", span, ...ended(conclusion) }))).toEqual([])
    })
  })

  it("names a job every run cancelled before a step began once, not as never started", () => {
    const never = besideMerges(whole)((index) =>
      index < 2
        ? [
            jobOf({
              name: "Fleet / The reasoner",
              made: "2026-12-01T00:59:00Z",
              started: "2026-12-01T01:00:00Z",
              completed: "2026-12-01T01:00:10Z",
              conclusion: "cancelled",
              begun: false
            })
          ]
        : A.empty()
    )
    expect(problems(never)).toEqual([])
    expect(notStartedOn(never)).toEqual([])
    expect(begunNoStep(censusOf({ workflow: "ci.yml", span, ...never }))).toEqual([
      "merge_group: cancelled on a runner before a step began, so not judged: The reasoner (run 11000, 10 s; run 11001, 10 s)."
    ])
  })

  it("names a job that ran every time and never gave its times", () => {
    const untimed = besideMerges(whole)(() => [jobOf({ name: "Fleet / The reasoner" })])
    expect(problems(untimed)).toEqual([
      "merge_group: The reasoner was measured in none of the 20 runs that started it, so nothing says how long it takes."
    ])
    expect(notStartedOn(untimed)).toEqual([])
    expect(slowestOn(untimed)).toEqual([])
  })

  it("does not judge a job the event only skipped, and lists it", () => {
    const skipped = besideMerges(whole)(() => [jobOf({ name: "Fleet / Preview", conclusion: "skipped" })])
    expect(problems(skipped)).toEqual([])
    expect(notStartedOn(skipped)).toEqual(["merge_group: not started in this window, so not judged: Preview."])
    expect(notStartedOn(whole)).toEqual([])
  })

  it("counts a job over every runner that held it, however the plan packed it", () => {
    const packed = besideMerges(whole)((index) =>
      index % 2 === 0
        ? [took("Fleet / The model's proofs + The search of the model")]
        : [took("Fleet / The model's proofs"), took("Fleet / The search of the model")]
    )
    expect(problems(packed)).toEqual([])
  })
})

layer(TestConsole.layer)("the ceiling through the command's program", (it) => {
  const judged = (day: ReturnType<typeof dayOf>) => (budget: O.Option<number>) => {
    const runsIn: CiGitHubShape["runsIn"] = (query) =>
      Effect.succeed(SpanListing.make({ span: query.span, total: day.listed.length, runs: day.listed }))
    const attemptJobs: CiGitHubShape["attemptJobs"] = (attempt) =>
      Effect.succeed(
        A.flatMap(
          A.filter(day.reads, (read) => read.run.id === attempt.id),
          (read: RunRead) => read.jobs
        )
      )
    return census({
      since: O.some(span.since),
      until: O.some(span.until),
      repo: O.some("owner/name"),
      budget,
      json: false,
      workflow: "ci.yml",
      ceiling: O.some(Duration.seconds(300))
    }).pipe(
      Effect.provideService(CiGitHub, ciGitHubStandIn({ given: { runsIn, attemptJobs }, kept: O.none() })),
      Effect.provideService(CensusCache, emptyCache)
    )
  }
  const twenty = (took: number) => dayOf({ merges: A.makeBy(answeredFloor, () => took), answered: answeredFloor })

  it.effect(
    "passes, fails after printing the job over it, and gives no verdict on a window read in part",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CheckFailed | RepoError | void> {
      yield* judged(twenty(299))(O.none())
      const passed = yield* TestConsole.logLines
      expect(A.last(passed)).toEqual(
        O.some("Every job's work is at or under 300 s at p95 on each event that starts it.")
      )
      const passing = twenty(299)
      const beganNoStep = besideMerges(passing)((index) =>
        index === 0
          ? [
              jobOf({
                name: "Not held",
                made: "2026-12-01T00:59:00Z",
                started: "2026-12-01T01:00:00Z",
                completed: "2026-12-01T01:05:01Z",
                conclusion: "cancelled",
                begun: false
              })
            ]
          : [jobOf({ name: "Not held", started: "2026-12-01T01:00:00Z", completed: "2026-12-01T01:01:00Z" })]
      )
      yield* judged(beganNoStep)(O.none())
      const listed = yield* Effect.map(TestConsole.logLines, A.map(String))
      expect(A.some(listed, Str.includes("so not judged: Not held (run "))).toBe(true)
      expect(A.last(listed)).toEqual(A.last(passed))
      const failed = yield* O.none().pipe(judged(twenty(420)), Effect.flip)
      expect(CheckFailed.is(failed)).toBe(true)
      const said = yield* TestConsole.errorLines
      expect(A.join(A.map(said, String), "\n")).toContain("merge_group: The root laws takes 420 s at p95")
      const part = yield* O.some(5).pipe(judged(twenty(299)), Effect.flip)
      expect(RepoError.is(part) ? part.message : "another failure").toContain("No verdict")
    })
  )
})

describe("a limit on a command's whole time", () => {
  it.effect(
    "lets a read start until the last 15% of the time, and none after",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const limit = yield* timeLimit(Duration.seconds(100))
      const read = limit.run(Effect.succeed("read"))
      yield* TestClock.adjust("84 seconds")
      const before = yield* read
      assertSome(before, "read")
      yield* TestClock.adjust("1 second")
      const after = yield* read
      assertNone(after)
    })
  )
})

describe("the census program, against a stand-in GitHub", () => {
  it.effect(
    "halves a window whose listing reached the cap and reads each half",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const asked = yield* Ref.make<ReadonlyArray<string>>(A.empty())
      const workflows = yield* Ref.make<ReadonlyArray<string>>(A.empty())
      const runsIn: CiGitHubShape["runsIn"] = (query) =>
        Ref.update(asked, A.append(spanQuery(query.span))).pipe(
          Effect.andThen(Ref.update(workflows, A.append(query.workflow))),
          Effect.as(
            spanQuery(query.span) === spanQuery(span)
              ? SpanListing.make({
                  span: query.span,
                  total: 1400,
                  runs: A.makeBy(runListingCap, (index) => runOf({ id: index + 1, made: "2026-12-01T01:00:00Z" }))
                })
              : SpanListing.make({
                  span: query.span,
                  total: 1,
                  runs: [
                    runOf({
                      id: Str.startsWith("2026-12-01T00")(spanQuery(query.span)) ? 1 : 2,
                      made: "2026-12-01T01:00:00Z",
                      event: "workflow_dispatch"
                    })
                  ]
                })
          )
        )
      const found = yield* censusIn({
        query: RunsQuery.make({ repository: "owner/name", workflow: "hold.yml", span }),
        budget: O.none()
      }).pipe(
        Effect.provideService(CiGitHub, ciGitHubStandIn({ given: { runsIn }, kept: O.none() })),
        Effect.provideService(CensusCache, emptyCache)
      )
      const listedSpans = yield* Ref.get(asked)
      const workflowsAsked = yield* Ref.get(workflows)
      expect(workflowsAsked).toEqual(["hold.yml", "hold.yml", "hold.yml"])
      expect(listedSpans).toEqual([
        "2026-12-01T00:00:00Z..2026-12-02T00:00:00Z",
        "2026-12-01T00:00:00Z..2026-12-01T12:00:00Z",
        "2026-12-01T12:00:01Z..2026-12-02T00:00:00Z"
      ])
      expect(O.map(found.census, (census) => census.runsRead)).toEqual(O.some(2))
      expect(O.map(found.census, (census) => census.otherEventsLeftOut)).toEqual(O.some(2))
      expect(found.read.made).toBe(13)
    })
  )

  it.effect(
    "cuts a window GitHub counts over the cap before it lists any page, and counts each call",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const asked = yield* Ref.make<ReadonlyArray<string>>(A.empty())
      const early = "2026-12-01T00:00:00Z..2026-12-01T12:00:00Z"
      const late = "2026-12-01T12:00:01Z..2026-12-02T00:00:00Z"
      const runsCount: CiGitHubShape["runsCount"] = (query) =>
        Effect.succeed(spanQuery(query.span) === spanQuery(span) ? 1400 : 700)
      const runsIn: CiGitHubShape["runsIn"] = (query) =>
        Ref.update(asked, A.append(spanQuery(query.span))).pipe(
          Effect.as(
            SpanListing.make({
              span: query.span,
              total: 1,
              runs: [runOf({ id: spanQuery(query.span) === early ? 1 : 2, made: "2026-12-01T01:00:00Z" })]
            })
          )
        )
      const listing = yield* listedWindow({
        query: RunsQuery.make({ repository: "owner/name", span }),
        budget: O.none()
      }).pipe(Effect.provideService(CiGitHub, ciGitHubStandIn({ given: { runsCount, runsIn }, kept: O.none() })))
      const listedSpans = yield* Ref.get(asked)
      expect(A.sort(listedSpans, Order.String)).toEqual([early, late])
      expect(A.map(listing.runs, (run) => run.id)).toEqual([1, 2])
      expect(listing.calls).toBe(5)
    })
  )

  it.effect(
    "starts no read once the time is nearly spent, stops the ones running at its end, and counts what is left",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const asked = yield* Ref.make<ReadonlyArray<number>>(A.empty())
      const hanging = yield* Deferred.make<void>()
      const runs = A.makeBy(8, (index) => runOf({ id: index + 1, made: `2026-12-01T0${index}:00:00Z` }))
      const attemptJobs: CiGitHubShape["attemptJobs"] = Effect.fnUntraced(function* (
        attempt: AttemptRef
      ): Effect.fn.Return<ReadonlyArray<WorkflowJob>> {
        yield* Ref.update(asked, A.append(attempt.id))
        if (attempt.id < 4) return A.empty<WorkflowJob>()
        yield* Deferred.succeed(hanging, undefined)
        return yield* Effect.never
      })
      const limit = yield* timeLimit(Duration.seconds(10))
      const github = ciGitHubStandIn({ given: { attemptJobs }, kept: O.none() })
      const quota = yield* github.coreQuota
      const reading = yield* jobsOfListed({
        repository: "owner/name",
        listing: { runs, calls: 0, quota },
        chosen: runs,
        budget: O.none(),
        limit
      }).pipe(Effect.provideService(CiGitHub, github), Effect.provideService(CensusCache, emptyCache), Effect.forkChild)
      yield* Deferred.await(hanging)
      yield* TestClock.adjust("10 seconds")
      const read = yield* Fiber.join(reading)
      const askedIds = yield* Ref.get(asked)
      expect(askedIds.length).toBeLessThan(runs.length)
      expect(A.map(read.reads, (one) => one.run.id)).toEqual([1, 2, 3])
      expect(read.plan.reads).toBe(3)
      expect(read.plan.left).toBe(5)
      expect(read.made).toBe(askedIds.length)
    })
  )

  it.effect(
    "reads each measured run's jobs, never more than four at once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const going = yield* Ref.make(0)
      const most = yield* Ref.make(0)
      const read = yield* Ref.make<ReadonlyArray<number>>(A.empty())
      const listed = A.makeBy(12, (index) => runOf({ id: index + 1, made: "2026-12-01T01:00:00Z" }))
      const runsIn: CiGitHubShape["runsIn"] = (query) =>
        Effect.succeed(SpanListing.make({ span: query.span, total: listed.length, runs: listed }))
      const attemptJobs: CiGitHubShape["attemptJobs"] = Effect.fnUntraced(function* (
        run: AttemptRef
      ): Effect.fn.Return<ReadonlyArray<WorkflowJob>> {
        const now = yield* Ref.updateAndGet(going, Num.increment)
        yield* Ref.update(most, (seen) => Math.max(seen, now))
        yield* Effect.yieldNow
        yield* Effect.yieldNow
        yield* Ref.update(going, Num.decrement)
        yield* Ref.update(read, A.append(run.id))
        return A.empty<WorkflowJob>()
      })
      const found = yield* censusIn({
        query: RunsQuery.make({ repository: "owner/name", span }),
        budget: O.none()
      }).pipe(
        Effect.provideService(CiGitHub, ciGitHubStandIn({ given: { runsIn, attemptJobs }, kept: O.none() })),
        Effect.provideService(CensusCache, emptyCache)
      )
      const readIds = yield* Ref.get(read)
      const mostAtOnce = yield* Ref.get(most)
      expect(A.sort(readIds, Order.Number)).toEqual(A.makeBy(12, Num.increment))
      expect(mostAtOnce).toBeLessThanOrEqual(ghAtOnce)
      expect(
        found.census.pipe(
          O.flatMap((census) => A.head(census.events)),
          O.map((tally) => tally.completed)
        )
      ).toEqual(O.some(12))
    })
  )

  it.effect(
    "under a budget, reads the oldest runs not in the cache that fit, leaves the rest, and makes no census",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const read = yield* Ref.make<ReadonlyArray<number>>(A.empty())
      const listed = A.map([5, 1, 3, 2, 4], (hour) => runOf({ id: hour * 10, made: `2026-12-01T0${hour}:00:00Z` }))
      const runsIn: CiGitHubShape["runsIn"] = (query) =>
        Effect.succeed(SpanListing.make({ span: query.span, total: listed.length, runs: listed }))
      const attemptJobs: CiGitHubShape["attemptJobs"] = (attempt) =>
        Ref.update(read, A.append(attempt.id)).pipe(Effect.as(A.empty<WorkflowJob>()))
      const found = yield* runsWithJobs({
        query: RunsQuery.make({ repository: "owner/name", span }),
        choose: toMeasure("ci.yml"),
        budget: O.some(3)
      }).pipe(
        Effect.provideService(CiGitHub, ciGitHubStandIn({ given: { runsIn, attemptJobs }, kept: O.none() })),
        Effect.provideService(CensusCache, emptyCache)
      )
      const readIds = yield* Ref.get(read)
      expect(A.sort(readIds, Order.Number)).toEqual([10])
      expect(found.plan.reads).toBe(1)
      expect(found.plan.left).toBe(4)
      expect(found.made).toBe(3)
      const take = yield* censusIn({
        query: RunsQuery.make({ repository: "owner/name", span }),
        budget: O.some(3)
      }).pipe(
        Effect.provideService(CiGitHub, ciGitHubStandIn({ given: { runsIn, attemptJobs }, kept: O.none() })),
        Effect.provideService(CensusCache, emptyCache)
      )
      assertNone(take.census)
    })
  )

  it.effect(
    "refuses, in words and before listing, a window whose listing alone would take more than half of what remains",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CensusTake> {
      const runsCount: CiGitHubShape["runsCount"] = () => Effect.succeed(4285)
      const coreQuota: CiGitHubShape["coreQuota"] = Effect.succeed(
        CoreQuota.make({ limit: 5000, remaining: 60, resetsAt: at("2026-12-02T01:00:00Z") })
      )
      const refused = yield* censusIn({
        query: RunsQuery.make({ repository: "owner/name", span }),
        budget: O.none()
      }).pipe(
        Effect.provideService(CiGitHub, ciGitHubStandIn({ given: { runsCount, coreQuota }, kept: O.none() })),
        Effect.provideService(CensusCache, emptyCache),
        Effect.flip
      )
      expect(refused.message).toContain("Listing the window's 4,285 completed runs needs 44 calls to GitHub")
      expect(refused.message).toContain("No run was listed")
    })
  )

  it.effect(
    "refuses, in words, a census that would take more than half of what remains",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CensusTake> {
      const listed = A.makeBy(5, (index) => runOf({ id: index + 1, made: "2026-12-01T01:00:00Z" }))
      const runsIn: CiGitHubShape["runsIn"] = (query) =>
        Effect.succeed(SpanListing.make({ span: query.span, total: listed.length, runs: listed }))
      const coreQuota: CiGitHubShape["coreQuota"] = Effect.succeed(
        CoreQuota.make({ limit: 5000, remaining: 4, resetsAt: at("2026-12-02T01:00:00Z") })
      )
      const refused = yield* censusIn({
        query: RunsQuery.make({ repository: "owner/name", span }),
        budget: O.none()
      }).pipe(
        Effect.provideService(CiGitHub, ciGitHubStandIn({ given: { runsIn, coreQuota }, kept: O.none() })),
        Effect.provideService(CensusCache, emptyCache),
        Effect.flip
      )
      expect(refused.message).toContain("The census needs 7 calls to GitHub")
      expect(refused.message).toContain("4 of 5,000 remain until 2026-12-02T01:00:00Z")
      expect(refused.message).toContain("0 runs are already in the cache")
    })
  )
})
