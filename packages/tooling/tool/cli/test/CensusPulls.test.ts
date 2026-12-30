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
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { requiredNames } from "../src/commands/Ci/Census.rules.ts"
import type { Conclusion } from "../src/commands/Ci/Census.schema.ts"
import { CensusSpan, RunRead, SpanListing, WorkflowJob } from "../src/commands/Ci/Census.schema.ts"
import { ghAtOnce } from "../src/commands/Ci/Census.task.ts"
import type { AttemptRef, CensusCacheShape } from "../src/commands/Ci/CensusCache.service.ts"
import { CensusCache } from "../src/commands/Ci/CensusCache.service.ts"
import {
  billedMinutes,
  bothGates,
  classOf,
  endsBefore,
  pullRequestOf,
  pullRequestRead,
  pullsCensusLines,
  pullsCensusOf,
  readsMoreFiles,
  runClass
} from "../src/commands/Ci/CensusPulls.rules.ts"
import type { FilesWanted } from "../src/commands/Ci/CensusPulls.schema.ts"
import {
  ChangedFile,
  FilesPage,
  PageInfo,
  PullRequestNode,
  PullRequestRead,
  PullsCensus,
  PullsQuery
} from "../src/commands/Ci/CensusPulls.schema.ts"
import type { CensusPullsGitHubShape } from "../src/commands/Ci/CensusPulls.service.ts"
import { CensusPullsGitHub, CensusPullsGitHubLive } from "../src/commands/Ci/CensusPulls.service.ts"
import { pullsCensusIn } from "../src/commands/Ci/CensusPulls.task.ts"
import type { CiGitHubShape } from "../src/commands/Ci/CiGitHub.service.ts"
import { CiGitHub, RunsQuery } from "../src/commands/Ci/CiGitHub.service.ts"
import { at, ciGitHubStandIn, jobOf, mergedPullOf, pullOf, runOf } from "./support/ciGitHub.ts"
import { inTree, json } from "./support/tree.ts"

const secondsOf = (time: O.Option<Duration.Duration>): O.Option<number> => O.map(time, Duration.toSeconds)

const span = CensusSpan.make({ since: at("2026-12-01T00:00:00Z"), until: at("2026-12-02T00:00:00Z") })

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

  it("excludes unassigned cancellations even when GitHub supplies a start and end", () => {
    const queued = jobOf({
      name: "The plan of this run",
      made: "2026-12-16T00:38:06Z",
      started: "2026-12-16T00:38:06Z",
      completed: "2026-12-16T00:39:39Z",
      conclusion: "cancelled"
    })
    expect(billedMinutes(queued)).toBe(0)
    expect(billedMinutes(WorkflowJob.make(Struct.assign(queued, { runner_id: O.some(O.some(0)) })))).toBe(0)
    expect(billedMinutes(WorkflowJob.make(Struct.assign(queued, { runner_id: O.some(O.some(42)) })))).toBe(2)
  })

  it("excludes a cached cancellation whose start precedes creation by one second", () => {
    const queued = jobOf({
      name: "Fleet / The reasoner on the vocabulary",
      made: "2026-12-16T11:53:11Z",
      started: "2026-12-16T11:53:10Z",
      completed: "2026-12-16T11:54:33Z",
      conclusion: "cancelled"
    })
    expect(billedMinutes(queued)).toBe(0)
    expect(billedMinutes(WorkflowJob.make(Struct.assign(queued, { runner_id: O.some(O.some(42)) })))).toBe(2)
  })

  it("counts a cancelled job that started, since it held a runner", () => {
    expect(
      billedMinutes(
        jobOf({
          name: "x",
          started: "2026-12-01T00:00:00Z",
          made: "2026-11-30T23:59:59Z",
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
  const run = runOf({ id: 1, made: "2026-12-01T10:00:00Z", branch: "topic" })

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

  it("holds a merged pull request's runs up to the instant it merged, and none after", () => {
    const pull = mergedPullOf({ number: 7, paths: ["src/a.ts"] })
    const atMerge = runOf({ id: 2, made: "2026-12-01T12:00:00Z", branch: "topic-7" })
    const after = runOf({ id: 3, made: "2026-12-01T12:00:01Z", branch: "topic-7" })
    expect(O.map(pullRequestOf({ run: atMerge, pulls: [pull] }), (found) => found.number)).toEqual(O.some(7))
    assertNone(pullRequestOf({ run: after, pulls: [pull] }))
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
    jobOf({ ...job, made: "2026-11-30T23:59:59Z", started: "2026-12-01T00:00:00Z", completed: "2026-12-01T00:01:00Z" })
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

  it("matches Fleet-prefixed required gate names in bothGates", () => {
    const run = runOf({ id: 99, made: "2026-12-01T10:00:00Z" })
    const result = bothGates(
      RunRead.make({
        run,
        jobs: [
          jobOf({
            name: "Fleet / Check, test and build",
            started: "2026-12-01T10:00:00Z",
            completed: "2026-12-01T10:05:00Z"
          }),
          jobOf({
            name: "Fleet / Proofs and search of the model",
            started: "2026-12-01T10:00:00Z",
            completed: "2026-12-01T10:12:00Z"
          })
        ]
      })
    )
    expect(O.map(result, (gates) => [Duration.toSeconds(gates.time), gates.green])).toEqual(O.some([720, true]))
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
      baseRefName: "main",
      createdAt: at("2026-11-01T00:00:00Z"),
      updatedAt: at(updated),
      closedAt: O.none(),
      mergedAt: O.none(),
      mergeCommit: O.none(),
      files: O.some(filesOf({ paths: ["docs/a.md"], more: true }))
    })

  it("reads further files only while every path read is a document and more follow", () => {
    expect(
      readsMoreFiles({ paths: ["docs/a.md"], page: filesOf({ paths: ["docs/a.md"], more: true }), files: "UntilCode" })
    ).toBe(true)
    expect(
      readsMoreFiles({ paths: ["src/a.ts"], page: filesOf({ paths: ["src/a.ts"], more: true }), files: "UntilCode" })
    ).toBe(false)
    expect(
      readsMoreFiles({ paths: ["src/a.ts"], page: filesOf({ paths: ["src/a.ts"], more: true }), files: "Every" })
    ).toBe(true)
    expect(
      readsMoreFiles({ paths: ["docs/a.md"], page: filesOf({ paths: ["docs/a.md"], more: false }), files: "Every" })
    ).toBe(false)
  })

  it.effect(
    "joins the pages of a pull request's files, to the end when every file is wanted, else to the first code file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const pageOf = ({ path, next }: { readonly path: string; readonly next: string | null }) => ({
        totalCount: 3,
        pageInfo: { hasNextPage: P.isNotNull(next), endCursor: next },
        nodes: [{ path }]
      })
      const listing = {
        pageInfo: { hasNextPage: false, endCursor: null },
        nodes: [
          {
            number: 7,
            headRefName: "topic",
            baseRefName: "main",
            createdAt: "2026-12-01T00:00:00Z",
            updatedAt: "2026-12-02T00:00:00Z",
            closedAt: null,
            mergedAt: null,
            mergeCommit: null,
            files: pageOf({ path: "docs/a.md", next: "second" })
          }
        ]
      }
      const further = {
        second: pageOf({ path: "src/b.ts", next: "third" }),
        third: pageOf({ path: "src/c.ts", next: null })
      }
      const answer = (args: ReadonlyArray<string>) =>
        A.findFirst(R.toEntries(further), ([cursor]) => A.contains(args, `after=${cursor}`)).pipe(
          O.match({
            onNone: () => ({ data: { repository: { pullRequests: listing } } }),
            onSome: ([, files]) => ({ data: { repository: { pullRequest: { files } } } })
          })
        )
      const pathsRead = (files: FilesWanted) =>
        inTree(
          {},
          Effect.gen(function* () {
            const repo = yield* Repo
            const github = Repo.of({
              ...repo,
              run: dual(
                (args) => P.isString(args[0]),
                (_: string, args: ReadonlyArray<string>) =>
                  Effect.succeed(
                    toolAnswer({ code: 0, stdout: json(answer(args)), stderr: "", bytes: new Uint8Array() })
                  )
              )
            })
            const built = yield* Layer.build(CensusPullsGitHubLive).pipe(Effect.provideService(Repo, github))
            const reader = Context.get(built, CensusPullsGitHub)
            const read = yield* reader.pullRequestsSince(
              PullsQuery.make({ repository: "owner/name", since: span.since, files })
            )
            return A.map(read, (pull) => pull.paths)
          })
        )
      const every = yield* pathsRead("Every")
      const untilCode = yield* pathsRead("UntilCode")
      expect(every).toEqual([["docs/a.md", "src/b.ts", "src/c.ts"]])
      expect(untilCode).toEqual([["docs/a.md", "src/b.ts"]])
    })
  )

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
      branch: "topic",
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
        Effect.provideService(CiGitHub, ciGitHubStandIn({ given: { runsIn, attemptJobs }, kept: O.none() })),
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
      expect([take.read.made, take.read.plan.left]).toEqual([12, 0])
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
        Effect.provideService(CiGitHub, ciGitHubStandIn({ given: { runsIn, attemptJobs }, kept: O.none() })),
        Effect.provideService(CensusCache, emptyCache),
        Effect.provideService(CensusPullsGitHub, CensusPullsGitHub.of({ pullRequestsSince }))
      )
      const readIds = yield* Ref.get(read)
      const asked = yield* Ref.get(askedSince)
      assertNone(take.census)
      expect(readIds.length).toBe(1)
      expect([take.read.plan.reads, take.read.plan.left]).toEqual([1, 9])
      expect(asked).toBe(0)
    })
  )
})
