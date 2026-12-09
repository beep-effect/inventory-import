/**
 * `ci census-pulls`'s rules over fixture runs, jobs and pull requests: a job's billed minutes, a pull request's class
 * of change, the pull request a run belongs to, each event's cost over the merged pull requests, the time to both
 * required gates, and the paging of the GraphQL read. The program runs against stand-ins for both GitHub services, so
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
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { RepoError } from "../src/Cli.errors.ts"
import { requiredNames } from "../src/commands/Ci/Census.rules.ts"
import type { Conclusion } from "../src/commands/Ci/Census.schema.ts"
import { CensusSpan, RunRead, SpanListing, WorkflowJob, WorkflowRun } from "../src/commands/Ci/Census.schema.ts"
import { ghAtOnce } from "../src/commands/Ci/Census.task.ts"
import type { AttemptRef, CensusCacheShape } from "../src/commands/Ci/CensusCache.service.ts"
import { CensusCache } from "../src/commands/Ci/CensusCache.service.ts"
import {
  billedMinutes,
  classOf,
  endsBefore,
  pullRequestOf,
  pullRequestRead,
  pullsCensusLines,
  pullsCensusOf,
  readsMoreFiles,
  runClass
} from "../src/commands/Ci/CensusPulls.rules.ts"
import type { PullsQuery } from "../src/commands/Ci/CensusPulls.schema.ts"
import {
  ChangedFile,
  FilesPage,
  PageInfo,
  PullRequestNode,
  PullRequestRead,
  PullsCensus
} from "../src/commands/Ci/CensusPulls.schema.ts"
import type { CensusPullsGitHubShape } from "../src/commands/Ci/CensusPulls.service.ts"
import { CensusPullsGitHub } from "../src/commands/Ci/CensusPulls.service.ts"
import { pullsCensusIn } from "../src/commands/Ci/CensusPulls.task.ts"
import { CoreQuota } from "../src/commands/Ci/CensusQuota.schema.ts"
import type { CiGitHubShape } from "../src/commands/Ci/CiGitHub.service.ts"
import { CiGitHub, RunsQuery } from "../src/commands/Ci/CiGitHub.service.ts"

/** The stand-in was asked what the test gave it no answer for. */
class Unexpected extends S.TaggedError<Unexpected, { readonly brand: unique symbol }>()("Unexpected", {
  message: S.String
}) {}

const at = (iso: string): DateTime.Utc => DateTime.makeUnsafe(iso)

const secondsOf = (time: O.Option<Duration.Duration>): O.Option<number> => O.map(time, Duration.toSeconds)

const span = CensusSpan.make({ since: at("2026-12-01T00:00:00Z"), until: at("2026-12-02T00:00:00Z") })

/** A run made at `made`, a first attempt of a pull request on `topic` that passed unless the test says otherwise. */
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
    head_branch: O.fromUndefinedOr(fields.branch).pipe(
      O.getOrElse(() => "topic"),
      O.some
    ),
    run_attempt: O.getOrElse(O.fromUndefinedOr(fields.attempt), () => 1),
    created_at: at(fields.made)
  })

/** A job started and completed at these times, which passed unless the test says otherwise. */
const jobOf = (fields: {
  readonly name: string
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
    created_at: O.fromUndefinedOr(fields.started).pipe(
      O.map(at),
      O.getOrElse(() => at("2026-12-01T00:00:00Z"))
    ),
    started_at: O.map(O.fromUndefinedOr(fields.started), at),
    completed_at: O.map(O.fromUndefinedOr(fields.completed), at)
  })

/** A pull request on `branch`, open from `opened`, with these paths, whole unless the test says otherwise. */
const pullOf = (fields: {
  readonly number: number
  readonly branch?: string
  readonly opened?: string
  readonly closed?: string
  readonly merged?: string
  readonly paths?: ReadonlyArray<string>
  readonly fileCount?: number
}): PullRequestRead => {
  const paths = O.getOrElse(O.fromUndefinedOr(fields.paths), () => ["src/a.ts"])
  return PullRequestRead.make({
    number: fields.number,
    headRefName: O.getOrElse(O.fromUndefinedOr(fields.branch), () => "topic"),
    createdAt: O.fromUndefinedOr(fields.opened).pipe(
      O.getOrElse(() => "2026-11-30T00:00:00Z"),
      at
    ),
    closedAt: O.map(O.fromUndefinedOr(fields.closed), at),
    mergedAt: O.map(O.fromUndefinedOr(fields.merged), at),
    paths,
    fileCount: O.fromUndefinedOr(fields.fileCount).pipe(
      O.getOrElse(() => paths.length),
      O.some
    )
  })
}

/** Both required names, ended at these times with these conclusions. */
const gatesOf = (ends: {
  readonly made: string
  readonly first: string
  readonly second: string
  readonly firstAs?: Conclusion
  readonly secondAs?: Conclusion
}): ReadonlyArray<WorkflowJob> => {
  const [first, second] = [
    O.getOrElse(A.get(requiredNames, 0), () => ""),
    O.getOrElse(A.get(requiredNames, 1), () => "")
  ]
  return [
    jobOf({
      name: first,
      started: ends.made,
      completed: ends.first,
      conclusion: O.getOrElse(O.fromUndefinedOr(ends.firstAs), (): Conclusion => "success")
    }),
    jobOf({
      name: second,
      started: ends.made,
      completed: ends.second,
      conclusion: O.getOrElse(O.fromUndefinedOr(ends.secondAs), (): Conclusion => "success")
    })
  ]
}

/** A quota with far more left than any test's census needs. */
const plentyLeft = CoreQuota.make({ limit: 5000, remaining: 5000, resetsAt: at("2026-12-02T01:00:00Z") })

/** A GitHub that answers only what the test gives it, with plenty of its quota left. */
const ciStandIn = (given: Partial<CiGitHubShape>) => {
  const unexpected = (name: string) => () => Effect.die(Unexpected.make({ message: `${name} was not expected` }))
  const passingPushHeads: CiGitHubShape["passingPushHeads"] = unexpected("passingPushHeads")
  const greenNightHead: CiGitHubShape["greenNightHead"] = unexpected("greenNightHead")
  const pullRequestLabels: CiGitHubShape["pullRequestLabels"] = unexpected("pullRequestLabels")
  const comments: CiGitHubShape["comments"] = unexpected("comments")
  const editComment: CiGitHubShape["editComment"] = unexpected("editComment")
  const addComment: CiGitHubShape["addComment"] = unexpected("addComment")
  const openWithLabel: CiGitHubShape["openWithLabel"] = unexpected("openWithLabel")
  const openIssue: CiGitHubShape["openIssue"] = unexpected("openIssue")
  const repository: CiGitHubShape["repository"] = unexpected("repository")()
  const runsIn: CiGitHubShape["runsIn"] = O.getOrElse(O.fromUndefinedOr(given.runsIn), () => unexpected("runsIn"))
  const jobsOf: CiGitHubShape["jobsOf"] = unexpected("jobsOf")
  const attemptJobs: CiGitHubShape["attemptJobs"] = O.getOrElse(O.fromUndefinedOr(given.attemptJobs), () =>
    unexpected("attemptJobs")
  )
  const coreQuota: CiGitHubShape["coreQuota"] = Effect.succeed(plentyLeft)
  return CiGitHub.of({
    passingPushHeads,
    greenNightHead,
    pullRequestLabels,
    comments,
    editComment,
    addComment,
    openWithLabel,
    openIssue,
    repository,
    runsIn,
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

describe("a job's billed minutes", () => {
  it("rounds a job's length up to a whole minute", () => {
    expect(
      billedMinutes(jobOf({ name: "x", started: "2026-12-01T00:00:00Z", completed: "2026-12-01T00:01:00Z" }))
    ).toBe(1)
    expect(
      billedMinutes(jobOf({ name: "x", started: "2026-12-01T00:00:00Z", completed: "2026-12-01T00:01:01Z" }))
    ).toBe(2)
    expect(
      billedMinutes(jobOf({ name: "x", started: "2026-12-01T00:00:00Z", completed: "2026-12-01T00:00:01Z" }))
    ).toBe(1)
  })

  it("is 0 for a zero or negative length, a skipped job and one that never started", () => {
    expect(
      billedMinutes(jobOf({ name: "x", started: "2026-12-01T00:00:00Z", completed: "2026-12-01T00:00:00Z" }))
    ).toBe(0)
    expect(
      billedMinutes(jobOf({ name: "x", started: "2026-12-01T00:01:00Z", completed: "2026-12-01T00:00:00Z" }))
    ).toBe(0)
    expect(
      billedMinutes(
        jobOf({
          name: "x",
          started: "2026-12-01T00:00:00Z",
          completed: "2026-12-01T00:05:00Z",
          conclusion: "skipped"
        })
      )
    ).toBe(0)
    expect(billedMinutes(jobOf({ name: "x", conclusion: "cancelled" }))).toBe(0)
  })

  it("counts a cancelled job that started, since it held a runner", () => {
    expect(
      billedMinutes(
        jobOf({
          name: "x",
          started: "2026-12-01T00:00:00Z",
          completed: "2026-12-01T00:02:30Z",
          conclusion: "cancelled"
        })
      )
    ).toBe(3)
  })
})

describe("a pull request's class of change", () => {
  it("is code when any path is not a document", () => {
    expect(classOf(pullOf({ number: 1, paths: ["docs/a.md", "src/b.ts"] }))).toBe("Code")
    expect(classOf(pullOf({ number: 1, paths: ["packages/x/README.md"], fileCount: 900 }))).toBe("Code")
  })

  it("is documents when every path is one and the list is whole", () => {
    expect(classOf(pullOf({ number: 1, paths: ["goals/x/PLAN.md", "README.md"] }))).toBe("Documents")
  })

  it("is unread when every path read is a document but more were not read, or no list was given", () => {
    expect(classOf(pullOf({ number: 1, paths: ["docs/a.md"], fileCount: 101 }))).toBe("Unread")
    const noList = PullRequestRead.make(Struct.assign(pullOf({ number: 1, paths: A.empty() }), { fileCount: O.none() }))
    expect(classOf(noList)).toBe("Unread")
  })
})

describe("a run's pull request", () => {
  const run = runOf({ id: 1, made: "2026-12-01T10:00:00Z" })

  it("is the one of its branch whose life holds the run, open-ended while open", () => {
    const pulls = [
      pullOf({ number: 1, closed: "2026-11-30T12:00:00Z" }),
      pullOf({ number: 2, opened: "2026-11-30T13:00:00Z" }),
      pullOf({ number: 3, branch: "other" })
    ]
    expect(O.map(pullRequestOf({ run, pulls }), (pull) => pull.number)).toEqual(O.some(2))
  })

  it("is none, and the run unread, when two match or none does", () => {
    const two = [pullOf({ number: 1 }), pullOf({ number: 2 })]
    assertNone(pullRequestOf({ run, pulls: two }))
    expect(runClass({ run, pulls: two })).toBe("Unread")
    expect(runClass({ run, pulls: [pullOf({ number: 3, opened: "2026-12-01T11:00:00Z" })] })).toBe("Unread")
  })
})

/**
 * Pull requests of code merged, documents merged, code still open, and one merged before the window; their runs, a
 * cancelled run of a branch no pull request names, a rerun, a merge group, a push and a run of another event.
 */
const fixture = () => {
  const pulls = [
    pullOf({ number: 1, branch: "code", merged: "2026-12-01T20:00:00Z", closed: "2026-12-01T20:00:00Z" }),
    pullOf({
      number: 2,
      branch: "docs",
      paths: ["docs/a.md"],
      merged: "2026-12-01T21:00:00Z",
      closed: "2026-12-01T21:00:00Z"
    }),
    pullOf({ number: 3, branch: "open" }),
    pullOf({
      number: 4,
      branch: "old",
      opened: "2026-11-01T00:00:00Z",
      merged: "2026-11-30T00:00:00Z",
      closed: "2026-11-30T00:00:00Z"
    })
  ]
  const green = runOf({ id: 1, made: "2026-12-01T10:00:00Z", branch: "code" })
  const red = runOf({ id: 2, made: "2026-12-01T11:00:00Z", branch: "code", conclusion: "failure" })
  const cancelled = runOf({ id: 3, made: "2026-12-01T12:00:00Z", branch: "gone", conclusion: "cancelled" })
  const docs = runOf({ id: 4, made: "2026-12-01T13:00:00Z", branch: "docs" })
  const rerun = runOf({ id: 5, made: "2026-12-01T14:00:00Z", branch: "code", attempt: 3 })
  const group = runOf({ id: 6, made: "2026-12-01T15:00:00Z", event: "merge_group", branch: "gh-readonly-queue/main" })
  const push = runOf({ id: 7, made: "2026-12-01T16:00:00Z", event: "push", branch: "main" })
  const dispatched = runOf({ id: 8, made: "2026-12-01T17:00:00Z", event: "workflow_dispatch", branch: "main" })
  const minuteJob = (job: { readonly name: string; readonly conclusion?: Conclusion }) =>
    jobOf({ ...job, started: "2026-12-01T00:00:00Z", completed: "2026-12-01T00:01:00Z" })
  const reads = [
    // 10:00 to the later end, 10:12: 720 s, green; 17 billed minutes (5 and 12).
    RunRead.make({
      run: green,
      jobs: gatesOf({ made: "2026-12-01T10:00:00Z", first: "2026-12-01T10:05:00Z", second: "2026-12-01T10:12:00Z" })
    }),
    // 11:00 to 11:20: 1,200 s, answered and not green; 30 billed minutes.
    RunRead.make({
      run: red,
      jobs: gatesOf({
        made: "2026-12-01T11:00:00Z",
        first: "2026-12-01T11:20:00Z",
        second: "2026-12-01T11:10:00Z",
        firstAs: "failure"
      })
    }),
    // Cancelled: one gate cancelled, so not answered; 2 minutes billed inside a cancelled run.
    RunRead.make({
      run: cancelled,
      jobs: [
        minuteJob({ name: "The root laws" }),
        minuteJob({ name: "Check, test and build", conclusion: "cancelled" })
      ]
    }),
    // 13:00 to 13:03: 180 s, green; 5 billed minutes.
    RunRead.make({
      run: docs,
      jobs: gatesOf({ made: "2026-12-01T13:00:00Z", first: "2026-12-01T13:03:00Z", second: "2026-12-01T13:02:00Z" })
    }),
    RunRead.make({ run: rerun, jobs: [minuteJob({ name: "The root laws" })] }),
    RunRead.make({
      run: group,
      jobs: [minuteJob({ name: "The root laws" }), minuteJob({ name: "Skipped", conclusion: "skipped" })]
    }),
    RunRead.make({ run: push, jobs: [minuteJob({ name: "The root laws" })] }),
    RunRead.make({ run: dispatched, jobs: [minuteJob({ name: "The root laws" })] })
  ]
  const listed = [green, green, red, cancelled, docs, rerun, group, push, dispatched]
  return { pulls, listed, reads }
}

describe("the census of cost for each merged pull request", () => {
  const { pulls, listed, reads } = fixture()
  const found = pullsCensusOf({ span, listed, reads, pulls })
  const costOf = (event: string) => A.findFirst(found.events, (row) => row.event === event)

  it("counts every run once, and the earlier attempts not read apart", () => {
    expect(found.runsRead).toBe(8)
    expect(found.earlierAttemptsUnread).toBe(2)
    expect(found.pullRequestsRead).toBe(4)
  })

  it("counts as merged only the pull requests merged in the window", () => {
    expect(found.merged).toBe(2)
  })

  it("counts each event's runs, cancellations and billed minutes, and divides them by the merged", () => {
    const pullRequest = costOf("pull_request")
    expect(
      O.map(pullRequest, (row) => [
        row.cost.runs,
        row.cost.cancelled,
        row.cost.billedMinutes,
        row.cost.cancelledMinutes
      ])
    ).toEqual(O.some([5, 1, 55, 2]))
    expect(O.flatMap(pullRequest, (row) => O.map(row.cost.perMerged, (per) => [per.runs, per.billedMinutes]))).toEqual(
      O.some([2.5, 27.5])
    )
    expect(O.map(costOf("merge_group"), (row) => [row.cost.runs, row.cost.billedMinutes])).toEqual(O.some([1, 1]))
    expect([found.otherEvents.runs, found.otherEvents.billedMinutes]).toEqual([1, 1])
    expect([found.total.runs, found.total.cancelled, found.total.billedMinutes]).toEqual([8, 1, 58])
  })

  it("has no ratio when no pull request merged", () => {
    const none = pullsCensusOf({ span, listed, reads, pulls: A.empty() })
    assertNone(none.total.perMerged)
    expect(pullsCensusLines(none)).toContain(
      "0 pull requests read; none merged in this window, so no ratio per merged pull request."
    )
  })

  it("times a push to both gates at the later of the two ends, by class of change", () => {
    const code = A.findFirst(found.gates, (row) => row.changeClass === "Code")
    expect(O.map(code, (row) => [row.gates.runs, row.gates.answered, row.gates.green])).toEqual(O.some([2, 2, 1]))
    expect(O.flatMap(code, (row) => secondsOf(row.gates.answeredTime.p50))).toEqual(O.some(720))
    expect(O.flatMap(code, (row) => secondsOf(row.gates.answeredTime.p90))).toEqual(O.some(1200))
    expect(O.flatMap(code, (row) => secondsOf(row.gates.greenTime.p90))).toEqual(O.some(720))
    const documents = A.findFirst(found.gates, (row) => row.changeClass === "Documents")
    expect(O.flatMap(documents, (row) => secondsOf(row.gates.greenTime.p50))).toEqual(O.some(180))
    const unread = A.findFirst(found.gates, (row) => row.changeClass === "Unread")
    expect(O.map(unread, (row) => [row.gates.runs, row.gates.answered])).toEqual(O.some([1, 0]))
    assertNone(unread.pipe(O.flatMap((row) => row.gates.answeredTime.p50)))
  })

  it("leaves reruns out of the gate times and counts them apart", () => {
    expect(found.gateRerunsLeftOut).toBe(1)
    expect([found.allGates.runs, found.allGates.answered, found.allGates.green]).toEqual([4, 3, 2])
  })

  it("says the ratios are over the window", () => {
    expect(pullsCensusLines(found)).toContain(
      '4 pull requests read; 2 merged in this window. Each "per merged" figure is a ratio over the window: every run in it, whether its pull request merged or not, over the 2 merged.'
    )
  })

  it.effect(
    "is written as JSON and read back as itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const text = yield* S.encodeEffect(S.fromJsonString(PullsCensus))(found)
      const back = yield* S.decodeEffect(S.fromJsonString(PullsCensus))(text)
      const again = yield* S.encodeEffect(S.fromJsonString(PullsCensus))(back)
      expect(again).toBe(text)
      expect(back.merged).toBe(2)
    })
  )
})

describe("the paging of the GraphQL read", () => {
  const filesOf = (input: { readonly paths: ReadonlyArray<string>; readonly more: boolean }) =>
    FilesPage.make({
      totalCount: input.more ? 150 : input.paths.length,
      pageInfo: PageInfo.make({ hasNextPage: input.more, endCursor: O.some("c") }),
      nodes: A.map(input.paths, (path) => ChangedFile.make({ path }))
    })
  const nodeOf = (updated: string) =>
    PullRequestNode.make({
      number: 1,
      headRefName: "topic",
      createdAt: at("2026-11-01T00:00:00Z"),
      updatedAt: at(updated),
      closedAt: O.none(),
      mergedAt: O.none(),
      files: O.some(filesOf({ paths: ["docs/a.md"], more: true }))
    })

  it("reads further files only while every path read is a document and more follow", () => {
    expect(readsMoreFiles({ paths: ["docs/a.md"], page: filesOf({ paths: ["docs/a.md"], more: true }) })).toBe(true)
    expect(readsMoreFiles({ paths: ["src/a.ts"], page: filesOf({ paths: ["src/a.ts"], more: true }) })).toBe(false)
    expect(readsMoreFiles({ paths: ["docs/a.md"], page: filesOf({ paths: ["docs/a.md"], more: false }) })).toBe(false)
  })

  it("stops at a page whose last pull request was updated before the window", () => {
    const since = at("2026-12-01T00:00:00Z")
    expect(endsBefore({ nodes: [nodeOf("2026-12-02T00:00:00Z"), nodeOf("2026-12-01T00:00:00Z")], since })).toBe(false)
    expect(endsBefore({ nodes: [nodeOf("2026-12-02T00:00:00Z"), nodeOf("2026-11-30T23:59:59Z")], since })).toBe(true)
    expect(endsBefore({ nodes: A.empty(), since })).toBe(false)
  })

  it("keeps GitHub's file count beside the paths read", () => {
    const read = pullRequestRead({ node: nodeOf("2026-12-02T00:00:00Z"), paths: ["docs/a.md"] })
    expect([read.paths, read.fileCount]).toEqual([["docs/a.md"], O.some(150)])
    expect(classOf(read)).toBe("Unread")
  })
})

describe("the census program, against stand-in GitHubs", () => {
  /** Ten runs, half of another event, the first a rerun. */
  const listed = A.makeBy(10, (index) =>
    runOf({
      id: index + 1,
      made: "2026-12-01T01:00:00Z",
      event: index % 2 === 0 ? "pull_request" : "workflow_dispatch",
      attempt: index === 0 ? 2 : 1
    })
  )
  const runsIn: CiGitHubShape["runsIn"] = (query) =>
    Effect.succeed(SpanListing.make({ span: query.span, total: listed.length, runs: listed }))

  it.effect(
    "reads every run's jobs once, never more than four at once, and the pull requests since the window began",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const going = yield* Ref.make(0)
      const most = yield* Ref.make(0)
      const read = yield* Ref.make<ReadonlyArray<number>>(A.empty())
      const askedSince = yield* Ref.make<ReadonlyArray<string>>(A.empty())
      const attemptJobs: CiGitHubShape["attemptJobs"] = Effect.fnUntraced(function* (
        attempt: AttemptRef
      ): Effect.fn.Return<ReadonlyArray<WorkflowJob>> {
        const now = yield* Ref.updateAndGet(going, Num.increment)
        yield* Ref.update(most, (seen) => Math.max(seen, now))
        yield* Effect.yieldNow
        yield* Effect.yieldNow
        yield* Ref.update(going, Num.decrement)
        yield* Ref.update(read, A.append(attempt.id))
        return A.empty<WorkflowJob>()
      })
      const pullRequestsSince: CensusPullsGitHubShape["pullRequestsSince"] = (query: PullsQuery) =>
        Ref.update(askedSince, A.append(DateTime.formatIso(query.since))).pipe(Effect.as([pullOf({ number: 1 })]))
      const take = yield* pullsCensusIn({
        query: RunsQuery.make({ repository: "owner/name", span }),
        budget: O.none()
      }).pipe(
        Effect.provideService(CiGitHub, ciStandIn({ runsIn, attemptJobs })),
        Effect.provideService(CensusCache, emptyCache),
        Effect.provideService(CensusPullsGitHub, CensusPullsGitHub.of({ pullRequestsSince }))
      )
      const readIds = yield* Ref.get(read)
      const mostAtOnce = yield* Ref.get(most)
      const since = yield* Ref.get(askedSince)
      expect(A.sort(readIds, Order.Number)).toEqual(A.makeBy(10, Num.increment))
      expect(mostAtOnce).toBeLessThanOrEqual(ghAtOnce)
      expect(since).toEqual(["2026-12-01T00:00:00.000Z"])
      expect(
        O.map(take.census, (found) => [found.runsRead, found.earlierAttemptsUnread, found.otherEvents.runs])
      ).toEqual(O.some([10, 1, 5]))
      expect([take.read.made, take.read.plan.left]).toEqual([11, 0])
    })
  )

  it.effect(
    "under a budget too small for every run, makes no census and asks for no pull request",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const read = yield* Ref.make<ReadonlyArray<number>>(A.empty())
      const askedSince = yield* Ref.make(0)
      const attemptJobs: CiGitHubShape["attemptJobs"] = (attempt) =>
        Ref.update(read, A.append(attempt.id)).pipe(Effect.as(A.empty<WorkflowJob>()))
      const pullRequestsSince: CensusPullsGitHubShape["pullRequestsSince"] = () =>
        Ref.update(askedSince, Num.increment).pipe(Effect.as(A.empty<PullRequestRead>()))
      const take = yield* pullsCensusIn({
        query: RunsQuery.make({ repository: "owner/name", span }),
        budget: O.some(3)
      }).pipe(
        Effect.provideService(CiGitHub, ciStandIn({ runsIn, attemptJobs })),
        Effect.provideService(CensusCache, emptyCache),
        Effect.provideService(CensusPullsGitHub, CensusPullsGitHub.of({ pullRequestsSince }))
      )
      const readIds = yield* Ref.get(read)
      const asked = yield* Ref.get(askedSince)
      assertNone(take.census)
      expect(readIds.length).toBe(2)
      expect([take.read.plan.reads, take.read.plan.left]).toEqual([2, 8])
      expect(asked).toBe(0)
    })
  )
})
