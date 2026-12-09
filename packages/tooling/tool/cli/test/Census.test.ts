/**
 * `ci census`'s rules over fixture runs and jobs: the nearest-rank percentile, a window halved when its listing reaches
 * GitHub's cap, first attempts only, and the census each table prints. The program runs against a stand-in GitHub, so
 * no test reaches the network.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import {
  censusLines,
  censusOf,
  firstAttempts,
  halves,
  percentile,
  runListingCap,
  spanFits,
  spanQuery,
  toMeasure
} from "../src/commands/Ci/Census.rules.ts"
import type { Conclusion } from "../src/commands/Ci/Census.schema.ts"
import { Census, CensusSpan, RunRead, SpanListing, WorkflowJob, WorkflowRun } from "../src/commands/Ci/Census.schema.ts"
import { censusIn, ghAtOnce, runsWithJobs } from "../src/commands/Ci/Census.task.ts"
import type { AttemptRef, CensusCacheShape } from "../src/commands/Ci/CensusCache.service.ts"
import { CensusCache } from "../src/commands/Ci/CensusCache.service.ts"
import type { CensusTake } from "../src/commands/Ci/CensusQuota.schema.ts"
import { CoreQuota } from "../src/commands/Ci/CensusQuota.schema.ts"
import type { CiGitHubShape } from "../src/commands/Ci/CiGitHub.service.ts"
import { CiGitHub, RunsQuery } from "../src/commands/Ci/CiGitHub.service.ts"

/** The stand-in was asked what the test gave it no answer for. */
class Unexpected extends S.TaggedError<Unexpected, { readonly brand: unique symbol }>()("Unexpected", {
  message: S.String
}) {}

const at = (iso: string): DateTime.Utc => DateTime.makeUnsafe(iso)

const seconds = (values: ReadonlyArray<number>): ReadonlyArray<Duration.Duration> => A.map(values, Duration.seconds)

const secondsOf = (time: O.Option<Duration.Duration>): O.Option<number> => O.map(time, Duration.toSeconds)

const span = CensusSpan.make({ since: at("2026-12-01T00:00:00Z"), until: at("2026-12-02T00:00:00Z") })

/** A run made at `made`, a first attempt of a pull request that passed unless the test says otherwise. */
const runOf = (fields: {
  readonly id: number
  readonly made: string
  readonly event?: string
  readonly conclusion?: Conclusion
  readonly branch?: string
  readonly attempt?: number
}): WorkflowRun =>
  WorkflowRun.make({
    id: fields.id,
    event: O.getOrElse(O.fromUndefinedOr(fields.event), () => "pull_request"),
    conclusion: O.fromUndefinedOr(fields.conclusion).pipe(
      O.getOrElse((): Conclusion => "success"),
      O.some
    ),
    head_branch: O.fromUndefinedOr(fields.branch),
    run_attempt: O.getOrElse(O.fromUndefinedOr(fields.attempt), () => 1),
    created_at: at(fields.made)
  })

/** A job made, started and completed at these times, which passed unless the test says otherwise. */
const jobOf = (fields: {
  readonly name: string
  readonly made: string
  readonly started?: string
  readonly completed?: string
  readonly conclusion?: Conclusion
}): WorkflowJob =>
  WorkflowJob.make({
    name: fields.name,
    conclusion: O.fromUndefinedOr(fields.conclusion).pipe(
      O.getOrElse((): Conclusion => "success"),
      O.some
    ),
    created_at: at(fields.made),
    started_at: O.map(O.fromUndefinedOr(fields.started), at),
    completed_at: O.map(O.fromUndefinedOr(fields.completed), at)
  })

/** A quota with far more left than any test's census needs. */
const plentyLeft = CoreQuota.make({ limit: 5000, remaining: 5000, resetsAt: at("2026-12-02T01:00:00Z") })

/** A GitHub that answers only what the test gives it. */
const standIn = (given: Partial<CiGitHubShape>) => {
  const unexpected = (name: string) => () => Effect.die(Unexpected.make({ message: `${name} was not expected` }))
  const passingPushHeads: CiGitHubShape["passingPushHeads"] = unexpected("passingPushHeads")
  const pullRequestLabels: CiGitHubShape["pullRequestLabels"] = unexpected("pullRequestLabels")
  const comments: CiGitHubShape["comments"] = unexpected("comments")
  const editComment: CiGitHubShape["editComment"] = unexpected("editComment")
  const addComment: CiGitHubShape["addComment"] = unexpected("addComment")
  const openWithLabel: CiGitHubShape["openWithLabel"] = unexpected("openWithLabel")
  const openIssue: CiGitHubShape["openIssue"] = unexpected("openIssue")
  const repository: CiGitHubShape["repository"] = O.getOrElse(O.fromUndefinedOr(given.repository), () =>
    unexpected("repository")()
  )
  const runsIn: CiGitHubShape["runsIn"] = O.getOrElse(O.fromUndefinedOr(given.runsIn), () => unexpected("runsIn"))
  const runsCount: CiGitHubShape["runsCount"] = O.getOrElse(
    O.fromUndefinedOr(given.runsCount),
    () => () => Effect.succeed(0)
  )
  const jobsOf: CiGitHubShape["jobsOf"] = O.getOrElse(O.fromUndefinedOr(given.jobsOf), () => unexpected("jobsOf"))
  const attemptJobs: CiGitHubShape["attemptJobs"] = O.getOrElse(O.fromUndefinedOr(given.attemptJobs), () =>
    unexpected("attemptJobs")
  )
  const coreQuota: CiGitHubShape["coreQuota"] = O.getOrElse(O.fromUndefinedOr(given.coreQuota), () =>
    Effect.succeed(plentyLeft)
  )
  return CiGitHub.of({
    passingPushHeads,
    pullRequestLabels,
    comments,
    editComment,
    addComment,
    openWithLabel,
    openIssue,
    repository,
    runsIn,
    runsCount,
    jobsOf,
    attemptJobs,
    coreQuota
  })
}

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
    expect(A.map(toMeasure(listed), (run) => run.id)).toEqual([1])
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
  const found = censusOf({ span, listed, reads })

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
    const push = A.findFirst(found.answers, (tally) => tally.event === "push" && tally.name === "Check, test and build")
    expect(O.map(push, (tally) => [tally.answered, tally.unanswered])).toEqual(O.some([0, 3]))
    expect(O.flatMap(push, (tally) => tally.time.p50)).toEqual(O.none())
  })

  it("measures a job's wait and work, leaving a cancelled or skipped job out of both", () => {
    const laws = A.findFirst(found.jobs, (tally) => tally.event === "pull_request" && tally.name === "The root laws")
    expect(O.map(laws, (tally) => [tally.runs, tally.leftOut])).toEqual(O.some([2, 0]))
    expect(O.flatMap(laws, (tally) => secondsOf(tally.wait.p50))).toEqual(O.some(60))
    expect(O.flatMap(laws, (tally) => secondsOf(tally.wait.p95))).toEqual(O.some(180))
    expect(O.flatMap(laws, (tally) => secondsOf(tally.work.p50))).toEqual(O.some(480))
    expect(O.flatMap(laws, (tally) => secondsOf(tally.work.p95))).toEqual(O.some(600))
    const skipped = A.findFirst(found.jobs, (tally) => tally.name === "Two reviewers on one draft")
    expect(O.map(skipped, (tally) => [tally.runs, tally.leftOut])).toEqual(O.some([1, 1]))
    expect(O.flatMap(skipped, (tally) => tally.work.p95)).toEqual(O.none())
    const cancelled = A.findFirst(found.jobs, (tally) => tally.event === "push" && tally.name === "The root laws")
    expect(O.map(cancelled, (tally) => [tally.runs, tally.leftOut])).toEqual(O.some([1, 1]))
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
      span,
      listed: [runOf({ id: 9, made: "2026-12-01T01:00:00Z", event: "push", branch: "main" })],
      reads: A.empty()
    })
    expect(censusLines(green)).toContain("Push runs to main: 0 of 1 failed (0%): main was green in this window.")
  })
})

describe("the census program, against a stand-in GitHub", () => {
  it.effect(
    "halves a window whose listing reached the cap and reads each half",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const asked = yield* Ref.make<ReadonlyArray<string>>(A.empty())
      const runsIn: CiGitHubShape["runsIn"] = (query) =>
        Ref.update(asked, A.append(spanQuery(query.span))).pipe(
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
        query: RunsQuery.make({ repository: "owner/name", span }),
        budget: O.none()
      }).pipe(Effect.provideService(CiGitHub, standIn({ runsIn })), Effect.provideService(CensusCache, emptyCache))
      const listedSpans = yield* Ref.get(asked)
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
        Effect.provideService(CiGitHub, standIn({ runsIn, attemptJobs })),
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
        choose: toMeasure,
        budget: O.some(3)
      }).pipe(
        Effect.provideService(CiGitHub, standIn({ runsIn, attemptJobs })),
        Effect.provideService(CensusCache, emptyCache)
      )
      const readIds = yield* Ref.get(read)
      expect(A.sort(readIds, Order.Number)).toEqual([10, 20])
      expect(found.plan.reads).toBe(2)
      expect(found.plan.left).toBe(3)
      expect(found.made).toBe(4)
      const take = yield* censusIn({
        query: RunsQuery.make({ repository: "owner/name", span }),
        budget: O.some(3)
      }).pipe(
        Effect.provideService(CiGitHub, standIn({ runsIn, attemptJobs })),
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
        Effect.provideService(CiGitHub, standIn({ runsCount, coreQuota })),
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
        Effect.provideService(CiGitHub, standIn({ runsIn, coreQuota })),
        Effect.provideService(CensusCache, emptyCache),
        Effect.flip
      )
      expect(refused.message).toContain("The census needs 6 calls to GitHub")
      expect(refused.message).toContain("4 of 5,000 remain until 2026-12-02T01:00:00Z")
      expect(refused.message).toContain("0 runs are already in the cache")
    })
  )
})
