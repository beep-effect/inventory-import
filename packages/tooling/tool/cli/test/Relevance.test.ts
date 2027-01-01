/**
 * `ci relevance`'s rules over fixed runs, jobs, pull requests and turbo times: which runs belong to a merged pull
 * request, what a job is to a change by the plan's partition rules, what a task is to it by what turbo hashed, how a
 * job's billed minutes are shared among its tasks, each pull request's minutes by event and cause, the window's totals
 * against the lines, and the plan of the calls the kept times cost. No test reaches GitHub.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import type * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo, toolAnswer } from "../src/Repo.service.ts"
import { ProfilePackage } from "../src/commands/Check/CheckProfile.schema.ts"
import {
  HistoryRun,
  RecordId,
  RunSubject,
  TurboNote,
  coveredPathsOf
} from "../src/commands/Check/CheckRecord.schema.ts"
import { CheckRecorder } from "../src/commands/Check/CheckRecorder.service.ts"
import { NO_RECORD_ENDING } from "../src/commands/Check/CheckSummary.task.ts"
import type { PartitionId } from "../src/commands/Check/CiPartition.schema.ts"
import { PartitionReach } from "../src/commands/Check/CiPartition.schema.ts"
import { partitions } from "../src/commands/Check/CiPartitions.data.ts"
import { TaskDep, TaskInputRule, TaskSpec } from "../src/commands/Check/TaskInputs.schema.ts"
import type { WorkflowRun } from "../src/commands/Ci/Census.schema.ts"
import { CensusSpan, RunRead, SpanListing, WorkflowJob } from "../src/commands/Ci/Census.schema.ts"
import type { CensusCacheShape } from "../src/commands/Ci/CensusCache.service.ts"
import { AttemptRef, CensusCache } from "../src/commands/Ci/CensusCache.service.ts"
import type { PullRequestRead, PullsQuery } from "../src/commands/Ci/CensusPulls.schema.ts"
import { CensusPullsGitHub } from "../src/commands/Ci/CensusPulls.service.ts"
import { CoreQuota } from "../src/commands/Ci/CensusQuota.schema.ts"
import { IssueComment, OpenIssue, RunnerLine } from "../src/commands/Ci/Ci.schema.ts"
import type { CiGitHubShape } from "../src/commands/Ci/CiGitHub.service.ts"
import { CiGitHub } from "../src/commands/Ci/CiGitHub.service.ts"
import { NightListingsLive } from "../src/commands/Ci/NightListings.service.ts"
import type { PullChanges, TaskReach } from "../src/commands/Ci/Relevance.rules.ts"
import {
  billedShares,
  causesTotal,
  changesOfPull,
  exceedsRelevanceLine,
  forcedJob,
  fromRoot,
  irrelevantSetupApart,
  isReportDayUtc,
  jobPart,
  jobVerdict,
  judgedChangeOf,
  mergeGroupPull,
  mergesBroughtWith,
  nearestRank,
  overlapShares,
  pathsWhole,
  pullBilled,
  pullIrrelevant,
  pullRelevanceOf,
  relevanceIssueBody,
  relevanceIssueLabel,
  relevanceIssueTitle,
  relevanceLines,
  relevanceReportOf,
  runsByPull,
  runsOfPull,
  sumNamedMinutes,
  taskFactsOf,
  taskReachOf,
  taskVerdicts,
  timesArtifactOf,
  timesPlanOf,
  verdictsBySources,
  weeklyReportDayUtc
} from "../src/commands/Ci/Relevance.rules.ts"
import {
  JobTimes,
  KeptSummary,
  LocalReport,
  NamedMinutes,
  RunTimes,
  TaskFacts,
  TaskVerdict,
  TurboGlobalInputs,
  TurboRunCommand,
  TurboRunTimes,
  TurboTaskCache,
  TurboTaskSpan,
  TurboTimedTask,
  runTimesVersion
} from "../src/commands/Ci/Relevance.schema.ts"
import { budgetedDownload, relevance, relevanceWeekly } from "../src/commands/Ci/Relevance.task.ts"
import {
  localLines,
  localPathsOf,
  localRelevanceOf,
  localRunOf,
  localRunsIn,
  ownWork,
  summariesByRun
} from "../src/commands/Ci/RelevanceLocal.rules.ts"
import type { RelevanceTimesShape } from "../src/commands/Ci/RelevanceTimes.service.ts"
import { RelevanceTimes, RelevanceTimesLive } from "../src/commands/Ci/RelevanceTimes.service.ts"
import { Runner } from "../src/commands/Ci/Runner.service.ts"
import { endedLine, note, at as recordAt, startedLine } from "./support/checkRecord.ts"
import { at, ciGitHubStandIn, jobOf, mergedPullOf, pullOf, runOf } from "./support/ciGitHub.ts"
import { consoleMark, linesSince } from "./support/console.ts"
import { inTree, json, repoRunLayer } from "./support/tree.ts"

/** A job that ran for the seconds given from ten o'clock. */
const jobFor = (fields: { readonly name: string; readonly seconds: number }): WorkflowJob =>
  jobOf({
    name: fields.name,
    started: "2026-12-01T10:00:00Z",
    completed: at("2026-12-01T10:00:00Z").pipe(DateTime.add({ seconds: fields.seconds }), DateTime.formatIso)
  })

/** Nothing is reached but through the tasks' own facts. */
const noReach: TaskReach = { unlisted: () => false, beyondInputs: () => false }

/** What the plan reads of a checkout with no workspace. */
const noWorkspaces = { packages: [], taskReads: [], taskSpecs: [], table: partitions }

/** How many partitions the plan allocates for a change that was not all read. */
const everyPartition = A.filter(partitions, ({ reach }) => !PartitionReach.guards.Night(reach)).length

/** The changes of a pull request whose push brought it alone, with the partitions given allocated for it. */
const aloneOf = (input: {
  readonly pull: PullRequestRead
  readonly allocated: ReadonlyArray<PartitionId>
}): PullChanges => {
  const { pull, allocated } = input
  const own = { paths: pull.paths, whole: pathsWhole(pull), allocated, reach: noReach }
  return { own, push: own, broughtWith: [] }
}

/** A timed task's facts, run from `start` to `end` milliseconds unless it never started. */
const taskOf = (fields: {
  readonly id: string
  readonly task?: string
  readonly touched?: ReadonlyArray<string>
  readonly globalTouched?: ReadonlyArray<string>
  readonly dependencies?: ReadonlyArray<string>
  readonly replayed?: boolean
  readonly forced?: boolean
  readonly span?: readonly [number, number]
}): TaskFacts =>
  TaskFacts.make({
    taskId: fields.id,
    task: O.getOrElse(O.fromUndefinedOr(fields.task), () => "test"),
    touched: O.getOrElse(O.fromUndefinedOr(fields.touched), () => []),
    globalTouched: O.getOrElse(O.fromUndefinedOr(fields.globalTouched), () => []),
    dependencies: O.getOrElse(O.fromUndefinedOr(fields.dependencies), () => []),
    replayed: O.getOrElse(O.fromUndefinedOr(fields.replayed), () => false),
    forced: O.getOrElse(O.fromUndefinedOr(fields.forced), () => false),
    span: O.map(O.fromUndefinedOr(fields.span), ([startTime, endTime]) => TurboTaskSpan.make({ startTime, endTime }))
  })

const tagOf = (verdict: TaskVerdict): string => {
  if (TaskVerdict.guards.Irrelevant(verdict)) return `Irrelevant:${verdict.cause}`
  if (TaskVerdict.guards.WholeTree(verdict)) return "WholeTree"
  return TaskVerdict.guards.Replayed(verdict) ? "Replayed" : "Reached"
}

const span = CensusSpan.make({ since: at("2026-12-01T00:00:00Z"), until: at("2026-12-02T00:00:00Z") })

describe("the runs of a merged pull request", () => {
  it("reads a merge group's pull request from the queue's branch", () => {
    const group = runOf({
      id: 1,
      made: "2026-12-01T11:00:00Z",
      event: "merge_group",
      branch: "gh-readonly-queue/main/pr-1436-0123abcd"
    })
    expect(mergeGroupPull(group)).toStrictEqual(O.some(1436))
    expect(mergeGroupPull(runOf({ id: 2, made: "2026-12-01T11:00:00Z", event: "push", branch: "main" }))).toStrictEqual(
      O.none()
    )
  })

  it("takes the push run on main that checked the merge's own commit, whenever it was made", () => {
    const pull = mergedPullOf({ number: 7, paths: ["a.md"] })
    const push = { event: "push", branch: "main", commit: "merge-7" }
    const runs = [
      runOf({ ...push, id: 1, made: "2026-12-01T12:00:01Z", commit: "merge-6" }),
      runOf({ ...push, id: 2, made: "2026-12-01T12:20:00Z" }),
      runOf({ ...push, id: 3, made: "2026-12-01T12:00:05Z", branch: "release/1" }),
      runOf({ id: 4, made: "2026-12-01T12:00:02Z", event: "push", branch: "main" })
    ]
    expect(A.map(runsOfPull({ pull, runs, pulls: [pull] }), (run) => run.id)).toStrictEqual([2])
  })

  it("gives merges that land seconds apart each its own push run, and none to one whose push brought a later merge", () => {
    const pulls = [
      mergedPullOf({ number: 7, paths: ["a.md"], merged: "2026-12-01T12:00:00Z" }),
      mergedPullOf({ number: 8, paths: ["b.md"], merged: "2026-12-01T12:00:18Z" }),
      mergedPullOf({ number: 9, paths: ["c.md"], merged: "2026-12-01T12:01:02Z" })
    ]
    const runs = [
      runOf({ id: 3, made: "2026-12-01T12:01:03Z", event: "push", branch: "main", commit: "merge-9" }),
      runOf({ id: 2, made: "2026-12-01T12:00:18Z", event: "push", branch: "main", commit: "merge-8" })
    ]
    const index = runsByPull({ pulls, runs })
    const idsOf = (number: number) =>
      index.pipe(
        HashMap.get(number),
        O.getOrElse(() => A.empty<WorkflowRun>()),
        A.map((run) => run.id)
      )
    expect(A.map(pulls, (pull) => idsOf(pull.number))).toStrictEqual([[], [2], [3]])
  })

  describe("the merges one push brought", () => {
    const push = { event: "push", branch: "main" }
    const broughtBy = (input: {
      readonly pulls: ReadonlyArray<PullRequestRead>
      readonly runs: ReadonlyArray<WorkflowRun>
      readonly pushed?: ReadonlyArray<string>
    }) =>
      mergesBroughtWith({ pushed: [], ...input }).pipe(
        HashMap.toEntries,
        A.map(([last, others]) => [last, A.map(others, (pull) => pull.number)])
      )

    it("gives a merge with no push run of its own to the next push run on main, whatever order GitHub merged them in", () => {
      const pulls = [
        mergedPullOf({ number: 6, paths: ["z.md"], merged: "2026-12-01T11:59:50Z" }),
        mergedPullOf({ number: 7, paths: ["a.ts"], merged: "2026-12-01T12:00:05Z" }),
        mergedPullOf({ number: 8, paths: ["b.md"], merged: "2026-12-01T12:00:04Z" }),
        mergedPullOf({ number: 9, paths: ["c.md"], merged: "2026-12-01T12:01:02Z" })
      ]
      const runs = [
        runOf({ ...push, id: 3, made: "2026-12-01T12:01:03Z", commit: "merge-9" }),
        runOf({ ...push, id: 2, made: "2026-12-01T12:00:06Z", commit: "merge-8" }),
        runOf({ ...push, id: 4, made: "2026-12-01T12:00:05Z", branch: "release/1", commit: "merge-9" }),
        runOf({ ...push, id: 1, made: "2026-12-01T11:59:52Z", commit: "merge-6" })
      ]
      expect(broughtBy({ pulls, runs })).toStrictEqual([[8, [7]]])
    })

    it("joins no merge whose own push run has not ended, and none into another branch", () => {
      const pulls = [
        mergedPullOf({ number: 7, paths: ["a.ts"], merged: "2026-12-01T12:00:00Z" }),
        mergedPullOf({ number: 8, paths: ["b.md"], merged: "2026-12-01T12:00:30Z" }),
        mergedPullOf({ number: 9, paths: ["c.ts"], merged: "2026-12-01T12:00:10Z", into: "topic-8" })
      ]
      const runs = [runOf({ ...push, id: 2, made: "2026-12-01T12:00:32Z", commit: "merge-8" })]
      expect(broughtBy({ pulls, runs, pushed: ["merge-8", "merge-7"] })).toStrictEqual([])
      expect(broughtBy({ pulls, runs, pushed: ["merge-8"] })).toStrictEqual([[8, [7]]])
    })

    it("joins no merge to a later push while the one that may have brought it has not ended", () => {
      const pulls = [
        mergedPullOf({ number: 7, paths: ["a.ts"], merged: "2026-12-01T12:00:00Z" }),
        mergedPullOf({ number: 8, paths: ["b.md"], merged: "2026-12-01T12:00:05Z" }),
        mergedPullOf({ number: 9, paths: ["c.md"], merged: "2026-12-01T12:04:00Z" })
      ]
      const pushed = ["merge-9", "merge-8"]
      const nine = runOf({ ...push, id: 3, made: "2026-12-01T12:04:02Z", commit: "merge-9" })
      const eight = runOf({ ...push, id: 2, made: "2026-12-01T12:00:07Z", commit: "merge-8" })
      expect(broughtBy({ pulls, runs: [nine], pushed })).toStrictEqual([])
      expect(broughtBy({ pulls, runs: [nine, eight], pushed })).toStrictEqual([[8, [7]]])
    })

    it("joins no merge that landed long before the push, was never merged or whose push is not read", () => {
      const pulls = [
        mergedPullOf({ number: 5, paths: ["a.ts"], merged: "2026-12-01T11:49:00Z" }),
        pullOf({ number: 6, branch: "topic-6", opened: "2026-12-01T10:00:00Z", closed: "2026-12-01T11:59:59Z" }),
        mergedPullOf({ number: 7, paths: ["b.md"] }),
        mergedPullOf({ number: 8, paths: ["c.md"], merged: "2026-12-01T12:30:00Z" })
      ]
      const runs = [runOf({ ...push, id: 1, made: "2026-12-01T12:00:02Z", commit: "merge-7" })]
      expect(broughtBy({ pulls, runs })).toStrictEqual([])
    })
  })

  it("indexes the same runs as the per-pull rule across attempts, branch reuse and queued merges", () => {
    const pulls = [
      mergedPullOf({ number: 7, paths: ["a.md"] }),
      mergedPullOf({ number: 8, paths: ["b.md"], merged: "2026-12-01T12:01:00Z" }),
      mergedPullOf({ number: 9, paths: ["c.md"], merged: "2026-12-01T13:00:00Z" }),
      pullOf({ number: 10, branch: "topic-7", opened: "2026-12-01T10:00:00Z", closed: "2026-12-01T11:00:00Z" })
    ]
    const runs = [
      runOf({ id: 6, made: "2026-12-01T12:02:00Z", event: "push", branch: "main", commit: "merge-8" }),
      runOf({ id: 5, made: "2026-12-01T12:00:00Z", event: "push", branch: "main", commit: "merge-7" }),
      runOf({ id: 4, made: "2026-12-01T11:51:00Z", event: "merge_group", branch: "gh-readonly-queue/main/pr-8-abc" }),
      runOf({ id: 3, made: "2026-12-01T11:50:00Z", event: "merge_group", branch: "gh-readonly-queue/main/pr-7-abc" }),
      runOf({ id: 2, made: "2026-12-01T11:00:00Z", branch: "topic-7" }),
      runOf({ id: 1, made: "2026-12-01T09:00:00Z", branch: "topic-7", attempt: 2 }),
      runOf({ id: 1, made: "2026-12-01T09:00:00Z", branch: "topic-7", attempt: 1 })
    ]
    const index = runsByPull({ pulls, runs })
    for (const pull of pulls) {
      const actual = HashMap.get(index, pull.number).pipe(O.getOrElse(() => A.empty<WorkflowRun>()))
      expect(actual).toStrictEqual(runsOfPull({ pull, runs, pulls }))
    }
    expect(HashMap.has(index, 9)).toBe(false)
  })

  it("reads each branch a bounded number of times as pulls and runs grow together", () => {
    const branchReads = (size: number) => {
      let calls = 0
      const pulls = A.makeBy(size, (i) => mergedPullOf({ number: i + 1, paths: ["a.md"] }))
      const runs = A.map(pulls, (pull) => {
        const run = runOf({ id: pull.number, made: "2026-12-01T09:00:00Z", branch: pull.headRefName })
        return new Proxy(run, {
          get: (target, key, receiver) => {
            if (key === "head_branch") calls++
            return Reflect.get(target, key, receiver)
          }
        })
      })
      expect(HashMap.size(runsByPull({ pulls, runs }))).toBe(size)
      return calls
    }
    const small = branchReads(16)
    expect(small).toBeGreaterThan(0)
    expect(branchReads(64)).toBeLessThanOrEqual(4 * small)
  })

  it("gathers its own runs, its merge groups' and its push, and no other pull request's", () => {
    const pull = mergedPullOf({ number: 7, paths: ["a.md"] })
    const other = mergedPullOf({ number: 8, paths: ["b.md"] })
    const runs = [
      runOf({ id: 1, made: "2026-12-01T09:00:00Z", event: "pull_request", branch: "topic-7" }),
      runOf({ id: 2, made: "2026-12-01T09:30:00Z", event: "pull_request", branch: "topic-8" }),
      runOf({ id: 3, made: "2026-12-01T11:50:00Z", event: "merge_group", branch: "gh-readonly-queue/main/pr-7-abc" }),
      runOf({ id: 4, made: "2026-12-01T11:51:00Z", event: "merge_group", branch: "gh-readonly-queue/main/pr-8-abc" }),
      runOf({ id: 5, made: "2026-12-01T12:00:20Z", event: "push", branch: "main", commit: "merge-7" })
    ]
    expect(A.map(runsOfPull({ pull, runs, pulls: [pull, other] }), (run) => run.id)).toStrictEqual([1, 3, 5])
  })
})

describe("what a job is to a change", () => {
  const allocated = ["laws-root", "laws-documentation"] as const

  it("leaves the planning job out and counts a gate as reached", () => {
    expect(jobVerdict({ name: "The plan of this run", allocated, table: partitions })).toBe("Planning")
    expect(jobVerdict({ name: "Fleet / The plan of this run", allocated, table: partitions })).toBe("Planning")
    expect(jobVerdict({ name: "Check, test and build", allocated, table: partitions })).toBe("Gate")
    expect(jobVerdict({ name: "Fleet / Check, test and build", allocated, table: partitions })).toBe("Gate")
  })

  it("is reached when the plan allocates a partition its name holds, and not otherwise", () => {
    expect(jobVerdict({ name: "The root laws", allocated, table: partitions })).toBe("Reached")
    expect(jobVerdict({ name: "Fleet / The root laws", allocated, table: partitions })).toBe("Reached")
    expect(jobVerdict({ name: "The search of the catalog's model", allocated, table: partitions })).toBe("NotReached")
    expect(
      jobVerdict({
        name: "The root laws + The search of the catalog's model",
        allocated: ["verify"],
        table: partitions
      })
    ).toBe("Reached")
    expect(jobVerdict({ name: "Fleet / The root laws + The documentation laws", allocated, table: partitions })).toBe(
      "Reached"
    )
  })

  it("names a job the table does not hold", () => {
    expect(jobVerdict({ name: "Something new", allocated, table: partitions })).toBe("Unmapped")
  })

  it("keeps the old job names mapped across the shared-law change", () => {
    const ledgers = "Fleet / The root laws, the three longest"
    const scratch = "The root laws, the scratchpad's tests"
    expect(jobVerdict({ name: ledgers, allocated: ["laws-ledgers"], table: partitions })).toBe("Reached")
    expect(jobVerdict({ name: scratch, allocated: ["laws-root"], table: partitions })).toBe("NotReached")
    for (const name of ["The root laws, promises and the ledgers", "The root laws, the ledgers"])
      expect(jobVerdict({ name, allocated: ["laws-ledgers"], table: partitions }), name).toBe("Reached")
    expect(timesArtifactOf({ name: ledgers, table: partitions })).toEqual(O.some("turbo-runs-laws-ledgers"))
    expect(timesArtifactOf({ name: scratch, table: partitions })).toEqual(O.some("turbo-runs-laws-scratch"))
  })

  it("maps split historical job names to every target partition for verdict while keeping one primary artifact", () => {
    const cases: ReadonlyArray<readonly [string, PartitionId, O.Option<string>]> = [
      ["Check, test and build of the app and the longest tests", "rest-app-companions", O.some("turbo-runs-rest-app")],
      ["Check, test and build of the app and the longest tests", "rest-agent-record", O.some("turbo-runs-rest-app")],
      ["Check, test and build of the app and the longest tests", "app-tests-second", O.some("turbo-runs-rest-app")],
      ["Check, test and build of the app and the longest tests", "rest-short", O.some("turbo-runs-rest-app")],
      [
        "Check, test and build of the app's companions and github-actions",
        "rest-short",
        O.some("turbo-runs-rest-app-companions")
      ],
      [
        "Check, test and build of the data table and the config file reader",
        "rest-short",
        O.some("turbo-runs-rest-short")
      ],
      [
        "Check, test and build of the CLI and the catalog's domain",
        "rest-catalog-domain",
        O.some("turbo-runs-rest-longest")
      ],
      [
        "Check, test and build of the CLI and the catalog's domain",
        "cli-tests-third",
        O.some("turbo-runs-rest-longest")
      ],
      ["Check, test and build of the CLI", "cli-tests-third", O.some("turbo-runs-rest-longest")],
      ["The CLI's tests, the second set", "cli-tests-third", O.some("turbo-runs-cli-tests-second")],
      ["Check, test and build (all but the two longest)", "rest-modeling", O.some("turbo-runs-rest")],
      ["Slow tests and the data grid", "slow-app-map-attack", O.some("turbo-runs-slow")],
      ["Slow tests and the data grid", "rest-app", O.some("turbo-runs-slow")],
      ["Slow tests (app-map, small packages and the data grid)", "rest-app", O.some("turbo-runs-slow")],
      ["Username and import series", "two-reviewers", O.none()],
      ["The app's slow tests, the first half", "slow-app-third", O.some("turbo-runs-slow-2")],
      ["Check, test and build (all but the two longest)", "rest-short", O.some("turbo-runs-rest")],
      ["Check, test and build (all but the two longest)", "rest-app-companions", O.some("turbo-runs-rest")],
      ["Check, test and build (drivers)", "rest-app-companions", O.some("turbo-runs-rest-drivers")],
      ["Check, test and build (heaviest modeling)", "rest-drivers", O.some("turbo-runs-rest-modeling-heavy")],
      ["The search of the model", "verify", O.some("turbo-runs-verify")],
      ["The search of the model", "verify-access", O.some("turbo-runs-verify")],
      ["The search of the other models", "verify", O.some("turbo-runs-verify-others")],
      ["A sample of the models' mutants", "mutants-catalog", O.some("turbo-runs-mutants")]
    ]
    for (const [name, child, artifact] of cases) {
      expect(jobVerdict({ name, allocated: [child], table: partitions }), `${name} -> ${child}`).toBe("Reached")
      expect(jobVerdict({ name, allocated: ["prove"], table: partitions }), `${name} -> prove`).toBe("NotReached")
      expect(timesArtifactOf({ name, table: partitions }), `${name} artifact`).toEqual(artifact)
    }
  })

  it("finds the artifact a job's times are kept under", () => {
    expect(timesArtifactOf({ name: "The root laws", table: partitions })).toStrictEqual(O.some("turbo-runs-laws"))
    expect(
      timesArtifactOf({ name: "The model's proofs + The reasoner on the vocabulary", table: partitions })
    ).toStrictEqual(O.some("turbo-runs-prove"))
    expect(
      timesArtifactOf({ name: "A sample of the catalog model's mutants + The model's proofs", table: partitions })
    ).toStrictEqual(O.some("turbo-runs-mutants-catalog-prove"))
    // A run from before the small searches joined the catalog's kept its times under the ids of that day.
    expect(
      timesArtifactOf({ name: "The search of the other models + The model's proofs", table: partitions })
    ).toStrictEqual(O.some("turbo-runs-verify-others-prove"))
    expect(timesArtifactOf({ name: "Two reviewers on one draft", table: partitions })).toStrictEqual(O.none())
  })

  it("allocates `laws-root` alone for documents, and everything when the paths were not all read", () => {
    const docs = judgedChangeOf({ pulls: [mergedPullOf({ number: 1, paths: ["docs/a.md"] })], ...noWorkspaces })
    expect(docs.allocated).toStrictEqual(["laws-root"])
    const cut = judgedChangeOf({
      pulls: [mergedPullOf({ number: 1, paths: ["docs/a.md"], fileCount: 200 })],
      ...noWorkspaces
    })
    expect(cut.allocated).toHaveLength(everyPartition)
  })
})

describe("what a task is to a change", () => {
  it("resolves a task's input from its folder", () => {
    expect(fromRoot({ directory: "packages/tooling/tool/cli", path: "../../../../bunfig.toml" })).toBe("bunfig.toml")
    expect(fromRoot({ directory: "", path: "./turbo.json" })).toBe("turbo.json")
  })

  it("keeps only the changed paths among what turbo hashed, not one that shares its name, and reads a forced run", () => {
    const run = TurboRunTimes.make({
      execution: TurboRunCommand.make({ command: "turbo run test --force" }),
      globalCacheInputs: TurboGlobalInputs.make({ files: { ".gitattributes": "1" } }),
      tasks: [
        TurboTimedTask.make({
          taskId: "@x/a#test",
          task: "test",
          directory: "packages/a",
          inputs: { "src/a.ts": "1", "src/a.md": "2", "../../docs/a.md": "3" },
          dependencies: [],
          cache: TurboTaskCache.make({ status: "MISS" }),
          execution: O.some(TurboTaskSpan.make({ startTime: 0, endTime: 10 }))
        })
      ]
    })
    const [facts] = taskFactsOf({ run, changed: ["docs/a.md", ".gitattributes", "bun.lock"] })
    expect(facts?.touched).toStrictEqual(["docs/a.md"])
    expect(facts?.globalTouched).toStrictEqual([".gitattributes", "bun.lock"])
    expect(facts?.forced).toBe(true)
    expect(facts?.replayed).toBe(false)
  })

  it("tells each verdict and cause apart", () => {
    const tasks = [
      taskOf({ id: "a#build", touched: ["packages/a/src/a.ts"] }),
      taskOf({ id: "b#test", dependencies: ["a#build"] }),
      taskOf({ id: "cli#private-paths:check", task: "private-paths:check" }),
      taskOf({ id: "c#test", replayed: true }),
      taskOf({ id: "d#test", forced: true, globalTouched: [".gitattributes"] }),
      taskOf({ id: "e#test", globalTouched: ["bun.lock"] }),
      taskOf({ id: "f#test" })
    ]
    expect(A.map(taskVerdicts({ tasks, forced: false, reach: noReach }), tagOf)).toStrictEqual([
      "Reached",
      "Reached",
      "WholeTree",
      "Replayed",
      "Irrelevant:ForcedRun",
      "Irrelevant:WiderInputs",
      "Irrelevant:NoCacheResult"
    ])
  })

  it("counts every task not reached in a forced job as a forced run", () => {
    const tasks = [taskOf({ id: "a#test", touched: ["packages/a/x.ts"] }), taskOf({ id: "b#test" })]
    expect(A.map(taskVerdicts({ tasks, forced: true, reach: noReach }), tagOf)).toStrictEqual([
      "Reached",
      "Irrelevant:ForcedRun"
    ])
    expect(forcedJob({ name: "The root laws", event: "merge_group", table: partitions })).toBe(true)
    expect(forcedJob({ name: "The root laws", event: "pull_request", table: partitions })).toBe(false)
    expect(forcedJob({ name: "The search of the catalog's model", event: "merge_group", table: partitions })).toBe(
      false
    )
  })

  it("counts a task reached through one the summary leaves out, read from the workspaces and turbo.json", () => {
    const transit = TaskSpec.make({
      task: "transit",
      extendsParent: false,
      hasExplicitInputs: true,
      inputs: [
        TaskInputRule.make({ mode: "Include", scope: "Default", glob: "" }),
        TaskInputRule.make({ mode: "Exclude", scope: "Package", glob: "**/*.md" }),
        TaskInputRule.make({ mode: "Exclude", scope: "Package", glob: "test/**" })
      ],
      hasExplicitDeps: true,
      dependsOn: [TaskDep.cases.Dependencies.make({ task: "transit" })]
    })
    const workspace = (at: { readonly name: string; readonly dependencies: ReadonlyArray<string> }) =>
      ProfilePackage.make({
        name: `@x/${at.name}`,
        dir: `packages/${at.name}`,
        dependencies: at.dependencies,
        scripts: ["check"]
      })
    const packages = [workspace({ name: "a", dependencies: ["@x/b"] }), workspace({ name: "b", dependencies: [] })]
    const tasks = [taskOf({ id: "@x/a#check", dependencies: ["@x/a#transit"] }), taskOf({ id: "@x/c#check" })]
    const verdictsOver = ({
      changed,
      over
    }: {
      readonly changed: ReadonlyArray<string>
      readonly over: ReadonlyArray<TaskFacts>
    }) =>
      A.map(
        taskVerdicts({
          tasks: over,
          forced: false,
          reach: taskReachOf({ changed, packages, taskSpecs: [transit] })
        }),
        tagOf
      )
    const verdicts = (changed: ReadonlyArray<string>) => verdictsOver({ changed, over: tasks })
    expect(verdicts(["packages/a/src/a.ts"])).toStrictEqual(["Reached", "Irrelevant:NoCacheResult"])
    expect(verdicts(["packages/b/src/b.ts"])).toStrictEqual(["Reached", "Irrelevant:NoCacheResult"])
    expect(verdicts(["packages/b/test/b.test.ts", "packages/a/README.md"])).toStrictEqual([
      "Irrelevant:NoCacheResult",
      "Irrelevant:NoCacheResult"
    ])
    // A workspace this checkout does not hold cannot be ruled out.
    const gone = [taskOf({ id: "@x/gone#check", dependencies: ["@x/gone#transit"] })]
    expect(verdictsOver({ changed: ["docs/a.md"], over: gone })).toStrictEqual(["Reached"])
  })

  it("judges the task that writes the generated tests by its inputs, and by sources only where a task that waits ran", () => {
    const packages = [
      ProfilePackage.make({ name: "@x/a", dir: "packages/a", dependencies: [], scripts: ["check"] }),
      ProfilePackage.make({ name: "@x/a-web", dir: "packages/a/web", dependencies: [], scripts: ["check"] })
    ]
    const waiting = (replayed: boolean) => [
      taskOf({ id: "@inventory/patches#generated:write", task: "generated:write" }),
      taskOf({ id: "@x/b#check", dependencies: ["@inventory/patches#generated:write"], replayed }),
      taskOf({ id: "@x/c#check" })
    ]
    const needless = "Irrelevant:NoCacheResult"
    const read = ({ path, tasks }: { readonly path: string; readonly tasks: ReadonlyArray<TaskFacts> }) => {
      const reach = taskReachOf({ changed: [path], packages, taskSpecs: [] })
      const verdicts = taskVerdicts({ tasks, forced: false, reach })
      return {
        judged: A.map(verdicts, tagOf),
        bySources: A.map(verdictsBySources({ tasks, verdicts, reach }), tagOf)
      }
    }
    for (const path of [
      "packages/a/src/Item/Item.ts",
      "packages/a/web/src/Page.tsx",
      "packages/a/package.json",
      "packages/a/tsconfig.json",
      "packages/a/tsconfig.test.json"
    ]) {
      expect(read({ path, tasks: waiting(false) }), path).toStrictEqual({
        judged: [needless, needless, needless],
        bySources: ["Reached", needless, needless]
      })
      // Every task that waits for it was replayed, so nothing read what it wrote.
      expect(read({ path, tasks: waiting(true) }), path).toStrictEqual({
        judged: [needless, "Replayed", needless],
        bySources: [needless, "Replayed", needless]
      })
    }
    for (const path of [
      "docs/a.md",
      "packages/a/README.md",
      "packages/a/test/Item.test.ts",
      "packages/a/src/env.d.ts",
      "packages/a/src/notes.md",
      "vendor/a/src/a.ts",
      "tsconfig.base.json",
      "package.json"
    ])
      expect(read({ path, tasks: waiting(false) }).bySources, path).toStrictEqual([needless, needless, needless])
  })

  it("follows a reach through a chain of tasks waited for", () => {
    const tasks = [
      taskOf({ id: "c#test", dependencies: ["b#build"] }),
      taskOf({ id: "b#build", dependencies: ["a#build"] }),
      taskOf({ id: "a#build", touched: ["packages/a/x.ts"] })
    ]
    expect(A.map(taskVerdicts({ tasks, forced: false, reach: noReach }), tagOf)).toStrictEqual([
      "Reached",
      "Reached",
      "Reached"
    ])
  })
})

describe("the sharing of a job's billed minutes", () => {
  it("shares a moment equally among the tasks running in it", () => {
    const tasks = [taskOf({ id: "a", span: [0, 100] }), taskOf({ id: "b", span: [50, 150] }), taskOf({ id: "c" })]
    expect(overlapShares(tasks)).toStrictEqual([75, 75, 0])
  })

  it("shares every billed minute, the time outside the tasks in the same proportions", () => {
    const tasks = [taskOf({ id: "a", span: [0, 300] }), taskOf({ id: "b", span: [300, 400] })]
    const shares = billedShares({ billed: 8, tasks })
    expect(shares).toStrictEqual([6, 2])
    expect(Num.sumAll(shares)).toBe(8)
    expect(billedShares({ billed: 8, tasks: [taskOf({ id: "a" })] })).toStrictEqual([0])
  })

  it("counts a job the plan leaves out whole, and the planning job as billed, never irrelevant", () => {
    const job = jobFor({ name: "The search of the model", seconds: 150 })
    const left = jobPart({
      job,
      verdict: "NotReached",
      times: O.none(),
      timesWanted: true,
      forced: false,
      reach: noReach
    })
    expect(left.billed).toBe(3)
    expect(left.causes.jobNotReached).toBe(3)
    const plan = jobPart({
      job: jobFor({ name: "The plan of this run", seconds: 30 }),
      verdict: "Planning",
      times: O.none(),
      timesWanted: false,
      forced: false,
      reach: noReach
    })
    expect(plan.billed).toBe(1)
    expect(plan.planning).toBe(1)
    expect(causesTotal(plan.causes)).toBe(0)
  })

  it("shares a reached job among its tasks by cause, and counts a whole-tree law apart", () => {
    const times = JobTimes.make({
      artifact: "turbo-runs-laws",
      tasks: [
        taskOf({ id: "cli#docs:check", task: "docs:check", touched: ["docs/a.md"], span: [0, 1000] }),
        taskOf({ id: "cli#private-paths:check", task: "private-paths:check", span: [1000, 2000] }),
        taskOf({ id: "cli#cycles:check", task: "cycles:check", forced: true, span: [2000, 4000] })
      ]
    })
    const part = jobPart({
      job: jobFor({ name: "The root laws", seconds: 220 }),
      verdict: "Reached",
      times: O.some(times),
      timesWanted: true,
      forced: false,
      reach: noReach
    })
    expect(part.billed).toBe(4)
    expect(part.wholeTree).toBe(1)
    expect(part.causes.forcedRun).toBe(2)
    expect(causesTotal(part.causes)).toBe(2)
  })

  it("counts setup as waste, in the second reading, only when no task of the job was relevant", () => {
    const setupApart = ({
      tasks,
      billed = 4
    }: {
      readonly tasks: ReadonlyArray<TaskFacts>
      readonly billed?: number
    }) =>
      irrelevantSetupApart({
        billed,
        tasks,
        verdicts: taskVerdicts({ tasks, forced: false, reach: noReach })
      })
    const other = taskOf({ id: "b#check", span: [60_000, 120_000] })
    expect(
      setupApart({ tasks: [taskOf({ id: "a#check", touched: ["packages/a/a.ts"], span: [0, 60_000] }), other] })
    ).toBe(1)
    expect(setupApart({ tasks: [taskOf({ id: "a#check", span: [0, 60_000] }), other] })).toBe(4)
    expect(setupApart({ tasks: [taskOf({ id: "a#check", replayed: true, span: [0, 60_000] }), other] })).toBe(3)
    expect(
      setupApart({ tasks: [taskOf({ id: "a#check", touched: ["a.ts"], span: [0, 60_000] }), other], billed: 1 })
    ).toBe(0.5)
    expect(setupApart({ tasks: [] })).toBe(0)
  })

  it("judges no task of a change whose paths were not all read", () => {
    const cut = Struct.assign(mergedPullOf({ number: 7, paths: ["packages/a/src/a.ts"] }), { fileCount: O.some(167) })
    const times = JobTimes.make({ artifact: "turbo-runs-laws", tasks: [taskOf({ id: "a#check", span: [0, 1000] })] })
    const pull = pullRelevanceOf({
      pull: cut,
      changes: aloneOf({ pull: cut, allocated: ["laws-root"] }),
      table: partitions,
      runs: [
        {
          read: RunRead.make({
            run: runOf({ id: 10, made: "2026-12-01T09:00:00Z", event: "pull_request", branch: "topic-7" }),
            jobs: [jobFor({ name: "The root laws", seconds: 240 })]
          }),
          times: O.some(RunTimes.make({ jobs: [times], missing: [] }))
        }
      ]
    })
    expect([pullBilled(pull), pullIrrelevant(pull), pull.timesUnread]).toStrictEqual([4, 0, 0])
  })

  it("counts a reached job whose times were not found as reached, and says so", () => {
    const part = jobPart({
      job: jobFor({ name: "The root laws", seconds: 60 }),
      verdict: "Reached",
      times: O.none(),
      timesWanted: true,
      forced: false,
      reach: noReach
    })
    expect(causesTotal(part.causes)).toBe(0)
    expect(part.timesUnread).toBe(1)
  })
})

describe("a pull request's relevance and the window's totals", () => {
  const docs = mergedPullOf({ number: 1436, paths: ["goals/x/PLAN.md"] })
  const pullRun = runOf({ id: 10, made: "2026-12-01T09:00:00Z", event: "pull_request", branch: "topic-1436" })
  const group = runOf({
    id: 11,
    made: "2026-12-01T11:50:00Z",
    event: "merge_group",
    branch: "gh-readonly-queue/main/pr-1436-abc",
    conclusion: "cancelled"
  })
  const lawsTimes = RunTimes.make({
    jobs: [
      JobTimes.make({
        artifact: "turbo-runs-laws",
        tasks: [
          taskOf({ id: "cli#docs:check", task: "docs:check", touched: ["goals/x/PLAN.md"], span: [0, 1000] }),
          taskOf({ id: "cli#cycles:check", task: "cycles:check", span: [1000, 2000] })
        ]
      })
    ],
    missing: []
  })
  const relevance = pullRelevanceOf({
    pull: docs,
    changes: changesOfPull({ pull: docs, broughtWith: [], ...noWorkspaces }),
    table: partitions,
    runs: [
      {
        read: RunRead.make({
          run: pullRun,
          jobs: [
            jobFor({ name: "The plan of this run", seconds: 40 }),
            jobFor({ name: "The root laws", seconds: 240 }),
            jobFor({ name: "Check, test and build", seconds: 5 })
          ]
        }),
        times: O.some(lawsTimes)
      },
      {
        read: RunRead.make({
          run: group,
          jobs: [
            jobFor({ name: "The root laws", seconds: 600 }),
            jobFor({ name: "The search of the model", seconds: 700 })
          ]
        }),
        times: O.none()
      }
    ]
  })

  it("adds each event's billed minutes and the causes, the planning job's minute among them", () => {
    const byEvent = A.map(relevance.events, (event) => [event.event, event.billedMinutes, event.runs] as const)
    expect(byEvent).toStrictEqual([
      ["pull_request", 6, 1],
      ["merge_group", 22, 1],
      ["push", 0, 0]
    ])
    expect(relevance.changeClass).toBe("Documents")
    expect(pullBilled(relevance)).toBe(28)
    // The pull request run: 2 of the root laws' 4 minutes in a law no changed path reaches; the group's search, 12.
    expect(pullIrrelevant(relevance)).toBe(14)
    expect(A.map(relevance.events, (event) => event.planningMinutes)).toStrictEqual([1, 0, 0])
    expect(A.map(relevance.events, (event) => event.cancelledMinutes)).toStrictEqual([0, 22, 0])
    expect(relevance.timesUnread).toBe(1)
  })

  it("totals the window against the lines, documents at the median and p90", () => {
    const code = mergedPullOf({ number: 9, paths: ["packages/a/src/a.ts"] })
    const codeRelevance = pullRelevanceOf({
      pull: code,
      changes: aloneOf({ pull: code, allocated: ["laws-root"] }),
      table: partitions,
      runs: [
        {
          read: RunRead.make({ run: pullRun, jobs: [jobFor({ name: "The root laws", seconds: 3540 })] }),
          times: O.none()
        }
      ]
    })
    const local = localRelevanceOf({ file: "/h/test.ndjson", runs: [], finished: 0, pushes: 0, notEnded: 0 })
    const report = relevanceReportOf({ span, pulls: [relevance, codeRelevance], local })
    expect(report.totals.billedMinutes).toBe(87)
    expect(report.totals.irrelevantMinutes).toBe(14)
    expect(O.map(report.totals.share, (share) => Num.round(share, 3))).toStrictEqual(O.some(0.161))
    expect(report.totals.causes.jobNotReached).toBe(12)
    expect(report.totals.causes.noCacheResult).toBe(2)
    expect(report.totals.planningMinutes).toBe(1)
    expect(report.totals.cancelledMinutes).toBe(22)
    expect(report.documents.pulls).toBe(1)
    expect(report.documents.p50).toStrictEqual(O.some(28))
    const lines = relevanceLines(report)
    expect(A.some(lines, (line) => Str.includes("16.1% against the 10% line (over the line)")(line))).toBe(true)
    // The laws' minute outside the two seconds its tasks ran is no waste in the second reading: one of them was reached.
    expect(O.map(report.totals.shareSetupApart, (share) => Num.round(share, 3))).toStrictEqual(O.some(0.138))
    const at = (words: string) => A.findFirstIndex(lines, Str.includes(words))
    expect(O.map(at("against the 10% line"), Num.increment)).toStrictEqual(at("setup counted as waste only when none"))
    expect(O.map(report.totals.shareBySources, (share) => Num.round(share, 3))).toStrictEqual(O.some(0.161))
    expect(O.map(at("setup counted as waste only when none"), Num.increment)).toStrictEqual(at("For information only"))
    expect(report.unmappedRootFiles).toEqual([])
  })

  it("records unmapped root files from pull requests and the repository root", () => {
    const unmapped = mergedPullOf({ number: 12, paths: [".new-root-tool.json", "docs/ci.md", "tools/extra.ts"] })
    const item = pullRelevanceOf({
      pull: unmapped,
      changes: aloneOf({ pull: unmapped, allocated: ["laws-root"] }),
      table: partitions,
      runs: []
    })
    expect(item.unmappedRootFiles).toEqual([".new-root-tool.json"])
    const local = localRelevanceOf({ file: "/h/test.ndjson", runs: [], finished: 0, pushes: 0, notEnded: 0 })
    const report = relevanceReportOf({
      span,
      pulls: [item],
      local,
      repoUnmappedRootFiles: [".other-root.yml", ".new-root-tool.json"]
    })
    expect(report.unmappedRootFiles).toEqual([".new-root-tool.json", ".other-root.yml"])
    const lines = relevanceLines(report)
    expect(A.some(lines, (line) => Str.includes("unmapped root files: .new-root-tool.json")(line))).toBe(true)
    expect(
      A.some(lines, (line) =>
        Str.includes("Unmapped root files (still running everything): .new-root-tool.json, .other-root.yml.")(line)
      )
    ).toBe(true)
  })

  it("reads a percentile by nearest rank", () => {
    expect(nearestRank({ values: [5, 1, 3, 2, 4], at: 50 })).toStrictEqual(O.some(3))
    expect(nearestRank({ values: [5, 1, 3, 2, 4], at: 90 })).toStrictEqual(O.some(5))
    expect(nearestRank({ values: [], at: 50 })).toStrictEqual(O.none())
  })
})

describe("the run of a push that brought a code merge and then a documents merge", () => {
  const code = mergedPullOf({ number: 7, paths: ["packages/a/src/a.ts"], merged: "2026-12-04T12:00:00Z" })
  const docs = mergedPullOf({ number: 8, paths: ["docs/a.md"], merged: "2026-12-04T12:00:00Z" })
  const push = runOf({
    id: 21,
    made: "2026-12-04T12:00:02Z",
    event: "push",
    branch: "main",
    commit: O.getOrThrow(docs.mergeCommit)
  })
  const own = runOf({ id: 20, made: "2026-12-04T09:00:00Z", branch: "topic-8" })
  const jobs = [
    jobFor({ name: "The root laws", seconds: 120 }),
    jobFor({ name: "Check, test and build of the app", seconds: 600 })
  ]
  const relevanceOf = (input: { readonly pull: PullRequestRead; readonly brought: ReadonlyArray<PullRequestRead> }) => {
    const { pull, brought } = input
    const index = runsByPull({ runs: [push, own], pulls: [code, docs] })
    const runs = index.pipe(
      HashMap.get(pull.number),
      O.getOrElse(() => A.empty<WorkflowRun>()),
      A.map((run) => ({ read: RunRead.make({ run, jobs }), times: O.none() }))
    )
    const changes = changesOfPull({ pull, broughtWith: brought, ...noWorkspaces })
    return pullRelevanceOf({ pull, changes, table: partitions, runs })
  }
  const notReached = (pull: ReturnType<typeof relevanceOf>) =>
    A.map(pull.events, (event) => [event.event, event.billedMinutes, event.causes.jobNotReached])

  it("judges the push by the paths of both, its own run by its own, and counts the push's minutes once", () => {
    const last = relevanceOf({ pull: docs, brought: [code] })
    expect(notReached(last)).toStrictEqual([
      ["pull_request", 12, 10],
      ["merge_group", 0, 0],
      ["push", 12, 0]
    ])
    expect(last.changeClass).toBe("Documents")
    expect(last.pathsWhole).toBe(true)
    expect(last.broughtWith).toStrictEqual([{ number: 7, pathsWhole: true }])
    // The run is the last merge's alone, and a job it now reaches says that its times were not found.
    expect(last.timesUnread).toBe(3)
    expect(pullBilled(relevanceOf({ pull: code, brought: [] }))).toBe(0)
  })

  it("leaves a push that brought one merge judged by that merge's paths", () => {
    const alone = relevanceOf({ pull: docs, brought: [] })
    expect(notReached(alone)).toStrictEqual([
      ["pull_request", 12, 10],
      ["merge_group", 0, 0],
      ["push", 12, 10]
    ])
    expect(alone.broughtWith).toStrictEqual([])
  })

  it("counts every job of the push as reached, and says so, when the paths of one merge were cut short", () => {
    const cut = mergedPullOf({ number: 7, paths: ["docs/b.md"], fileCount: 200 })
    const changes = changesOfPull({ pull: docs, broughtWith: [cut], ...noWorkspaces })
    expect([changes.own.whole, changes.push.whole]).toStrictEqual([true, false])
    expect(changes.push.allocated).toHaveLength(everyPartition)
    const last = relevanceOf({ pull: docs, brought: [cut] })
    expect(notReached(last)).toStrictEqual([
      ["pull_request", 12, 10],
      ["merge_group", 0, 0],
      ["push", 12, 0]
    ])
    const local = localRelevanceOf({ file: "/h/test.ndjson", runs: [], finished: 0, pushes: 0, notEnded: 0 })
    const lines = A.join(relevanceLines(relevanceReportOf({ span, pulls: [last], local })), "\n")
    expect(lines).toContain(
      "its push also brought #7; paths of #7 not all read: every job of the push counted reached; 1 reached jobs without kept times"
    )
  })
})

describe("the calls the kept times cost", () => {
  it.effect(
    "charges transient retries to the same download budget and never retries a 403",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | O.Option<RunTimes>> {
      const spent = yield* Ref.make(0)
      const times = RunTimes.make({ jobs: [], missing: [] })
      const tries = yield* Ref.make(0)
      const read = Ref.updateAndGet(tries, Num.increment).pipe(
        Effect.flatMap((attempt) => {
          if (attempt === 1) return Effect.fail(RepoError.make({ path: "gh", message: "error connecting to storage" }))
          if (attempt === 2) return Effect.fail(RepoError.make({ path: "gh", message: "HTTP 503: unavailable" }))
          return Effect.succeed(times)
        })
      )
      const ask = { read, spent, allowed: 6, cost: 2 }
      const fiber = yield* Effect.forkChild(budgetedDownload(ask))
      yield* TestClock.adjust("10 seconds")
      const downloaded = yield* Fiber.join(fiber)
      expect(downloaded).toStrictEqual(O.some(times))
      const exhausted = yield* budgetedDownload(ask)
      expect(exhausted).toStrictEqual(O.none())
      const attempts = yield* Ref.get(tries)
      expect(attempts).toBe(3)
      const charged = yield* Ref.get(spent)
      expect(charged).toBe(6)

      const forbidden = RepoError.make({ path: "gh", message: "HTTP 403: error connecting to storage" })
      const denied = yield* Effect.flip(budgetedDownload({ ...ask, allowed: 20, read: Effect.fail(forbidden) }))
      expect(denied).toEqual(forbidden)
      const afterDenial = yield* Ref.get(spent)
      expect(afterDenial).toBe(8)
    })
  )

  it.effect(
    "stops after two retries even when more calls are available",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, O.Option<RunTimes>> {
      const spent = yield* Ref.make(0)
      const unavailable = RepoError.make({ path: "gh", message: "HTTP 503: unavailable" })
      const read = Effect.fail(unavailable)
      const fiber = yield* budgetedDownload({ read, spent, allowed: 20, cost: 2 }).pipe(Effect.flip, Effect.forkChild)
      yield* TestClock.adjust("10 seconds")
      const failure = yield* Fiber.join(fiber)
      expect(failure).toEqual(unavailable)
      const charged = yield* Ref.get(spent)
      expect(charged).toBe(6)
    })
  )

  it("refuses more than half of what remains without a budget", () => {
    const plan = timesPlanOf({ calls: [3, 3, 3], remaining: 10, budget: O.none(), spent: 0 })
    expect(plan.refused).toBe(true)
    expect(plan.reads).toBe(0)
  })

  it("reads the oldest that fit in a budget, less what the jobs took", () => {
    const plan = timesPlanOf({ calls: [3, 3, 3], remaining: 4000, budget: O.some(10), spent: 3 })
    expect(plan.refused).toBe(false)
    expect([plan.allowed, plan.reads, plan.left]).toStrictEqual([7, 2, 1])
  })

  it("reads every run when they fit", () => {
    const plan = timesPlanOf({ calls: [3, 3], remaining: 4000, budget: O.none(), spent: 0 })
    expect([plan.reads, plan.left, plan.refused]).toStrictEqual([2, 0, false])
  })
})

describe("the local runs", () => {
  /** A finished run of the record, from `from` to `to` minutes, with one turbo run unless told none. */
  const finishedOf = (fields: {
    readonly id: string
    readonly from: number
    readonly to: number
    readonly subject?: RunSubject
    readonly worktree?: string
    readonly covered?: ReadonlyArray<string>
    readonly turbo?: boolean
  }): HistoryRun.Finished =>
    HistoryRun.cases.Finished.make({
      started: startedLine({
        id: fields.id,
        minute: fields.from,
        subject: fields.subject ?? RunSubject.cases.Changed.make({ base: O.none() }),
        worktree: fields.worktree ?? "/w/baseline-1"
      }),
      ended: endedLine({
        id: fields.id,
        minute: fields.to,
        ...(fields.covered === undefined ? {} : { covered: fields.covered }),
        ...(fields.turbo === false ? { turbo: [] } : {})
      })
    })

  /** A summary of a worktree written at a minute. */
  const summaryAt = (fields: { readonly file: string; readonly minute: number; readonly worktree?: string }) =>
    KeptSummary.make({
      worktree: fields.worktree ?? "/w/baseline-1",
      file: fields.file,
      written: recordAt(fields.minute)
    })

  const none = () => O.none()

  it("takes the runs that started in the window, on this workstation", () => {
    const window = CensusSpan.make({ since: recordAt(10), until: recordAt(20) })
    const runs = [finishedOf({ id: "a-1", from: 5, to: 12 }), finishedOf({ id: "b-1", from: 15, to: 30 })]
    expect(A.map(localRunsIn({ runs, span: window }), (run) => run.started.id)).toStrictEqual(["b-1"])
  })

  it("judges a run only when its record kept every path of its change", () => {
    const kept = localPathsOf({ run: finishedOf({ id: "a-1", from: 0, to: 1, covered: ["docs/a.md"] }), covered: none })
    expect(kept.paths).toBe("Kept")
    const many = A.makeBy(101, (index) => `docs/${index}.md`)
    expect(localPathsOf({ run: finishedOf({ id: "b-1", from: 0, to: 1, covered: many }), covered: none }).paths).toBe(
      "NotAllKept"
    )
    expect(localPathsOf({ run: finishedOf({ id: "c-1", from: 0, to: 1 }), covered: none }).paths).toBe("NotRecorded")
    const tier = finishedOf({ id: "d-1", from: 0, to: 1, subject: RunSubject.cases.Tier.make({ tier: "loop" }) })
    expect(localPathsOf({ run: tier, covered: none }).paths).toBe("WholeTree")
  })

  it("leaves a push's own row out, its steps' turbo runs being its notes", () => {
    const push = finishedOf({
      id: "p-1",
      from: 0,
      to: 1,
      subject: RunSubject.cases.Push.make({ via: "Hook", destination: "refs/heads/x", head: "b", base: "a" })
    })
    const runs = A.filter([push, finishedOf({ id: "c-1", from: 0, to: 1 })], ownWork)
    expect(A.map(runs, (run) => run.started.id)).toStrictEqual(["c-1"])
  })

  it("gives a push's step its push's paths", () => {
    const step = finishedOf({
      id: "s-1",
      from: 0,
      to: 1,
      subject: RunSubject.cases.PushStep.make({
        push: RecordId.make("p-1"),
        step: "check",
        index: 1,
        of: 1,
        checkout: "Merge"
      })
    })
    const read = localPathsOf({
      run: step,
      covered: (id) => (id === "p-1" ? O.some(coveredPathsOf(["a.ts"])) : O.none())
    })
    expect(read.paths).toBe("Kept")
    expect(O.map(read.covered, (covered) => covered.paths)).toStrictEqual(O.some(["a.ts"]))
  })

  it("gives a summary to the run of its worktree that ran when it was written, the innermost of two", () => {
    const outer = finishedOf({ id: "outer-1", from: 0, to: 30 })
    const inner = finishedOf({ id: "inner-1", from: 10, to: 20 })
    const quiet = finishedOf({ id: "quiet-1", from: 0, to: 30, turbo: false })
    const byRun = summariesByRun({
      runs: [outer, inner, quiet],
      kept: [
        summaryAt({ file: "one.json", minute: 5 }),
        summaryAt({ file: "two.json", minute: 15 }),
        summaryAt({ file: "elsewhere.json", minute: 5, worktree: "/w/other" }),
        summaryAt({ file: "late.json", minute: 40 })
      ]
    })
    const filesOf = (id: string) =>
      A.map(
        byRun.pipe(
          HashMap.get(id),
          O.getOrElse((): ReadonlyArray<KeptSummary> => [])
        ),
        (summary) => summary.file
      )
    expect(filesOf("outer-1")).toStrictEqual(["one.json"])
    expect(filesOf("inner-1")).toStrictEqual(["two.json"])
    expect(filesOf("quiet-1")).toStrictEqual([])
  })

  it("counts the task time a change could not fail, and the runs it cannot judge apart, with no line", () => {
    const tasks = [
      taskOf({ id: "@x/a#test", touched: ["packages/a/src/a.ts"], span: [0, 120_000] }),
      taskOf({ id: "@x/b#test", span: [0, 120_000] }),
      taskOf({ id: "@beep/repo-cli#configs:check", task: "configs:check", span: [120_000, 180_000] })
    ]
    const judged = localRunOf({
      run: finishedOf({ id: "a-1", from: 0, to: 4, covered: ["packages/a/src/a.ts"] }),
      paths: "Kept",
      pathCount: 1,
      timesFound: 1,
      tasks,
      reach: noReach
    })
    // Two tasks share the first two minutes; the whole-tree law has the third alone.
    expect(judged.taskMinutes).toBe(3)
    expect(judged.causes.noCacheResult).toBe(1)
    expect(judged.wholeTree).toBe(1)
    expect(judged.wallMinutes).toBe(4)
    const unrecorded = localRunOf({
      run: finishedOf({ id: "b-1", from: 0, to: 2 }),
      paths: "NotRecorded",
      pathCount: 0,
      timesFound: 0,
      tasks,
      reach: noReach
    })
    expect(causesTotal(unrecorded.causes)).toBe(0)
    const local = localRelevanceOf({
      file: "/h/test.ndjson",
      runs: [judged, unrecorded],
      finished: 3,
      pushes: 1,
      notEnded: 1
    })
    expect(local.totals.judged.runs).toBe(1)
    expect(local.totals.irrelevantMinutes).toBe(1)
    expect(O.map(local.totals.share, (share) => Num.round(share, 3))).toStrictEqual(O.some(0.333))
    expect([local.totals.notRecorded.runs, local.totals.notRecorded.taskMinutes]).toStrictEqual([1, 3])
    expect(local.totals.timesNotFound).toBe(1)
    expect(local.totals.stoppedUntimed).toBe(0)
    const lines = localLines({ span, local })
    expect(A.some(lines, (line) => Str.includes("1 min, 33.3% (no line is set)")(line))).toBe(true)
    expect(A.some(lines, (line) => Str.includes("paths not recorded 1 run, 3 task min")(line))).toBe(true)
    expect(A.some(lines, (line) => Str.includes("Pushes: 1, their turbo runs counted in their steps")(line))).toBe(true)
  })

  it("counts a run stopped while turbo ran, its time from a kept summary, and says how many had none", () => {
    const stoppedNote = Struct.assign(note, { counts: O.none(), stopped: true })
    const stoppedRun = (id: string) =>
      HistoryRun.cases.Finished.make({
        started: startedLine({ id, minute: 0 }),
        ended: endedLine({ id, minute: 2, covered: ["a.ts"], turbo: [TurboNote.make(stoppedNote)] })
      })
    const tasks = [taskOf({ id: "@x/b#test", span: [0, 60_000] })]
    const timed = localRunOf({
      run: stoppedRun("t-1"),
      paths: "Kept",
      pathCount: 1,
      timesFound: 1,
      tasks,
      reach: noReach
    })
    const untimed = localRunOf({
      run: stoppedRun("u-1"),
      paths: "Kept",
      pathCount: 1,
      timesFound: 0,
      tasks: [],
      reach: noReach
    })
    expect([timed.stopped, timed.taskMinutes, timed.causes.noCacheResult]).toStrictEqual([1, 1, 1])
    const local = localRelevanceOf({
      file: "/h/test.ndjson",
      runs: [timed, untimed],
      finished: 2,
      pushes: 0,
      notEnded: 0
    })
    expect([local.totals.timesNotFound, local.totals.stoppedUntimed]).toStrictEqual([1, 1])
    expect(A.some(localLines({ span, local }), (line) => Str.includes("1 of them stopped while turbo ran")(line))).toBe(
      true
    )
  })
})

describe("ci relevance --local", () => {
  it.effect("reads this host's record and kept summaries, and asks GitHub nothing", () =>
    inTree(
      {},
      Effect.gen(function* () {
        // Each read of GitHub, of the census cache or of CI's kept times dies, so one call fails the test.
        const asked = (name: string) =>
          Effect.fn(name)(function* (): Effect.fn.Return<never> {
            return yield* Effect.die(
              RepoError.make({ path: name, message: "A local read asked GitHub or a cache of CI" })
            )
          })
        const github = ciGitHubStandIn({
          given: { coreQuota: asked("coreQuota")(), runsCount: asked("runsCount") },
          kept: O.none()
        })
        const silentContext = yield* Layer.build(CheckRecorder.layerNone)
        const silent = Context.get(silentContext, CheckRecorder)
        const record = CheckRecorder.of({
          recorded: silent.recorded,
          lines: Effect.succeed({
            lines: [
              startedLine({
                id: "a-1",
                minute: 0,
                worktree: "/w/x",
                subject: RunSubject.cases.Changed.make({ base: O.none() })
              }),
              endedLine({ id: "a-1", minute: 3, covered: ["packages/a/src/a.ts"] })
            ],
            unread: 0,
            file: "/h/test.ndjson",
            archives: 0
          })
        })
        const times = RelevanceTimes.of({
          kept: asked("kept"),
          read: asked("read"),
          summaries: Effect.fn("summaries")(function* (): Effect.fn.Return<ReadonlyArray<KeptSummary>> {
            return [KeptSummary.make({ worktree: "/w/x", file: "/w/x/.turbo/runs/s.json", written: recordAt(2) })]
          }),
          local: Effect.fn("local")(function* (): Effect.fn.Return<O.Option<ReadonlyArray<TaskFacts>>> {
            return O.some([
              taskOf({ id: "@x/a#test", touched: ["packages/a/src/a.ts"], span: [0, 60_000] }),
              taskOf({ id: "@x/b#test", span: [0, 60_000] })
            ])
          })
        })
        const mark = yield* consoleMark
        yield* relevance({
          since: O.some(recordAt(-60)),
          until: O.some(recordAt(60)),
          repo: O.none(),
          budget: O.none(),
          lookback: 7,
          json: true,
          local: true
        }).pipe(
          Effect.provideService(CiGitHub, github),
          Effect.provideService(
            CensusPullsGitHub,
            CensusPullsGitHub.of({ pullRequestsSince: asked("pullRequestsSince") })
          ),
          Effect.provideService(CensusCache, CensusCache.of({ kept: asked("kept"), through: asked("through") })),
          Effect.provideService(RelevanceTimes, times),
          Effect.provideService(CheckRecorder, record)
        )
        const [printed] = yield* linesSince(mark)
        expect(printed).toHaveLength(1)
        const report = yield* LocalReport.FromJson.decodeEffect(String(A.getUnsafe(printed, 0)))
        expect(report.local.totals.judged).toStrictEqual({ runs: 1, taskMinutes: 1 })
        expect(report.local.totals.irrelevantMinutes).toBe(0.5)
        expect(A.map(report.local.runs, (run) => run.id)).toStrictEqual(["a-1"])
      })
    )
  )
})

describe("job and task attribution and weekly line rules", () => {
  it("sums irrelevant minutes by job and task name, largest first", () => {
    const merged = sumNamedMinutes([
      NamedMinutes.make({ name: "@beep/a#test", minutes: 1 }),
      NamedMinutes.make({ name: "The search of the model", minutes: 4 }),
      NamedMinutes.make({ name: "@beep/a#test", minutes: 3 }),
      NamedMinutes.make({ name: "zero", minutes: 0 })
    ])
    expect(A.map(merged, (one) => [one.name, one.minutes])).toStrictEqual([
      ["@beep/a#test", 4],
      ["The search of the model", 4]
    ])
  })

  it("attributes irrelevant jobs and tasks on pull requests and totals, and checks weekly lines", () => {
    const docs = mergedPullOf({ number: 14, paths: ["docs/a.md"], merged: "2026-12-04T12:00:00Z" })
    const run = runOf({ id: 21, made: "2026-12-04T09:00:00Z", event: "pull_request", branch: "topic-14" })
    const times = RunTimes.make({
      jobs: [
        JobTimes.make({
          artifact: "turbo-runs-laws",
          tasks: [
            taskOf({ id: "cli#docs:check", task: "docs:check", touched: ["docs/a.md"], span: [0, 1000] }),
            taskOf({ id: "cli#cycles:check", task: "cycles:check", span: [1000, 3000] })
          ]
        })
      ],
      missing: []
    })
    const pull = pullRelevanceOf({
      pull: docs,
      changes: aloneOf({ pull: docs, allocated: ["laws-root"] }),
      table: partitions,
      runs: [
        {
          read: RunRead.make({
            run,
            jobs: [
              jobFor({ name: "The root laws", seconds: 180 }),
              jobFor({ name: "The search of the model", seconds: 300 })
            ]
          }),
          times: O.some(times)
        }
      ]
    })
    expect(pull.irrelevantJobs).toStrictEqual([
      NamedMinutes.make({ name: "The search of the model", minutes: 5 }),
      NamedMinutes.make({ name: "The root laws", minutes: 2 })
    ])
    expect(pull.irrelevantTasks).toStrictEqual([NamedMinutes.make({ name: "cli#cycles:check", minutes: 2 })])
    const local = localRelevanceOf({ file: "/h/test.ndjson", runs: [], finished: 0, pushes: 0, notEnded: 0 })
    const report = relevanceReportOf({ span, pulls: [pull], local })
    expect(report.irrelevantJobs).toStrictEqual(pull.irrelevantJobs)
    expect(report.irrelevantTasks).toStrictEqual(pull.irrelevantTasks)
    expect(exceedsRelevanceLine(report)).toBe(true)
    const body = relevanceIssueBody({
      report,
      address: O.some("https://github.com/o/r/actions/runs/99"),
      rehearse: true
    })
    expect(body).toContain("https://github.com/o/r/actions/runs/99")
    expect(body).toContain("`rehearse_relevance=true`")
    expect(body).toContain("| `The search of the model` | 5 |")
    expect(body).toContain("| `cli#cycles:check` | 2 |")
    expect(weeklyReportDayUtc).toBe(1)
    expect(isReportDayUtc(at("2026-12-14T03:17:00Z"))).toBe(true)
    expect(isReportDayUtc(at("2026-12-15T03:17:00Z"))).toBe(false)
  })
})

const defaultWeeklyOptions = {
  since: O.none<DateTime.Utc>(),
  until: O.none<DateTime.Utc>(),
  repo: O.some("o/r"),
  within: O.none<Duration.Duration>(),
  lookback: 7,
  emit: false,
  rehearse: false,
  dryRun: false
}

const runWeeklyCase = Effect.fn("RelevanceTest.runWeeklyCase")(function* (input: {
  readonly now: string
  readonly vars: R.ReadonlyRecord<string, string>
  readonly runs: ReadonlyArray<WorkflowRun>
  readonly pulls: ReadonlyArray<PullRequestRead>
  readonly jobsByRun: R.ReadonlyRecord<string, ReadonlyArray<WorkflowJob>>
  readonly timesByRun: R.ReadonlyRecord<string, RunTimes>
  readonly openIssues: ReadonlyArray<OpenIssue>
  readonly options: Partial<typeof defaultWeeklyOptions>
  /** What the stand-in GitHub answers in place of the case's own runs, jobs and issues. */
  readonly github?: Partial<CiGitHubShape>
  /** What answers a read of kept times that is not in `timesByRun`; such a read fails the test when not given. */
  readonly readTimes?: RelevanceTimesShape["read"]
  /** The jobs kept before the case; none kept, and none kept by it, when not given. */
  readonly cache?: CensusCacheShape
}): Effect.fn.Return<
  {
    readonly out: ReadonlyArray<unknown>
    readonly err: ReadonlyArray<unknown>
    readonly writes: ReadonlyArray<string>
    readonly summaries: ReadonlyArray<string>
    readonly outputs: ReadonlyArray<RunnerLine>
  },
  RepoError,
  Repo | Scope.Scope | FileSystem.FileSystem | Path.Path
> {
  yield* at(input.now).pipe(DateTime.toEpochMillis, TestClock.setTime)
  const provider = ConfigProvider.fromUnknown(input.vars)
  const outputs = yield* Ref.make<ReadonlyArray<RunnerLine>>(A.empty())
  const writes = yield* Ref.make<ReadonlyArray<string>>(A.empty())
  const summaries = yield* Ref.make<ReadonlyArray<string>>(A.empty())
  const github = ciGitHubStandIn({
    given: {
      runsCount: () => Effect.succeed(input.runs.length),
      runsIn: (query) =>
        Effect.succeed(SpanListing.make({ span: query.span, total: input.runs.length, runs: input.runs })),
      attemptJobs: (attempt) =>
        Effect.succeed(R.get(input.jobsByRun, `${attempt.id}`).pipe(O.getOrElse(() => A.empty<WorkflowJob>()))),
      openWithLabel: () => Effect.succeed(input.openIssues),
      ...input.github
    },
    kept: O.some((line) => Ref.update(writes, A.append(line)))
  })
  const silentContext = yield* Layer.build(CheckRecorder.layerNone)
  const recorder = Context.get(silentContext, CheckRecorder)
  const pullsService = CensusPullsGitHub.of({
    pullRequestsSince: Effect.fn("CensusPullsGitHub.pullRequestsSince")((query: PullsQuery) =>
      Effect.succeed(
        A.filter(
          input.pulls,
          (pull) => O.isNone(pull.closedAt) || DateTime.isGreaterThanOrEqualTo(pull.closedAt.value, query.since)
        )
      )
    )
  })
  const timesService = RelevanceTimes.of({
    kept: Effect.fn("RelevanceTimes.kept")((attempt: AttemptRef) =>
      Effect.succeed(R.get(input.timesByRun, `${attempt.id}`))
    ),
    read: O.getOrElse(O.fromUndefinedOr(input.readTimes), () =>
      Effect.fn("RelevanceTimes.read")(() =>
        Effect.die(RepoError.make({ path: "read", message: "unexpected times read" }))
      )
    ),
    summaries: Effect.fn("RelevanceTimes.summaries")(() => Effect.succeed([])),
    local: Effect.fn("RelevanceTimes.local")(() => Effect.succeedNone)
  })
  const runner = Runner.of({
    output: Effect.fn("Runner.output")((lines: ReadonlyArray<RunnerLine>) => Ref.update(outputs, A.appendAll(lines))),
    env: Effect.fn("Runner.env")(() => Effect.void),
    summary: Effect.fn("Runner.summary")((text: string) => Ref.update(summaries, A.append(text)))
  })
  const cache = O.getOrElse(O.fromUndefinedOr(input.cache), () =>
    CensusCache.of({
      kept: Effect.fn("CensusCache.kept")(() => Effect.succeedNone),
      through: Effect.fn("CensusCache.through")((read: Parameters<CensusCacheShape["through"]>[0]) => read.fresh)
    })
  )
  const nights = yield* Layer.build(NightListingsLive).pipe(
    Effect.provideService(ConfigProvider.ConfigProvider, provider)
  )
  const mark = yield* consoleMark
  yield* relevanceWeekly({ ...defaultWeeklyOptions, ...input.options }).pipe(
    Effect.provideService(CiGitHub, github),
    Effect.provideService(CensusPullsGitHub, pullsService),
    Effect.provideService(CensusCache, cache),
    Effect.provideService(RelevanceTimes, timesService),
    Effect.provideService(CheckRecorder, recorder),
    Effect.provideService(Runner, runner),
    Effect.provideContext(nights),
    Effect.provideService(ConfigProvider.ConfigProvider, provider)
  )
  const [out, err] = yield* linesSince(mark)
  return {
    out,
    err,
    writes: yield* Ref.get(writes),
    summaries: yield* Ref.get(summaries),
    outputs: yield* Ref.get(outputs)
  }
})

describe("ci relevance-weekly", () => {
  const samplePull = mergedPullOf({ number: 7, paths: ["docs/a.md"], merged: "2026-12-04T12:00:00Z" })
  const sampleRun = runOf({ id: 10, made: "2026-12-04T09:00:00Z", event: "pull_request", branch: "topic-7" })
  const sampleJobs: ReadonlyArray<WorkflowJob> = [
    jobFor({ name: "The plan of this run", seconds: 60 }),
    jobFor({ name: "The search of the model", seconds: 420 })
  ]

  it.effect("warms the cache on a non-Monday night without opening an issue", () =>
    inTree(
      { "package.json": json({ name: "root", workspaces: [] }) },
      Effect.gen(function* () {
        const result = yield* runWeeklyCase({
          now: "2026-12-05T03:17:00Z",
          vars: {},
          runs: [sampleRun],
          pulls: [samplePull],
          jobsByRun: { "10": sampleJobs },
          timesByRun: {},
          openIssues: [],
          options: {}
        })
        expect(result.writes).toEqual([])
        expect(A.join(result.summaries, "\n")).toContain(
          "Every run is read; Monday's run evaluates the weekly issue line."
        )
      })
    )
  )

  it.effect("opens or comments on the ci-relevance issue when Monday UTC exceeds the line", () =>
    inTree(
      { "package.json": json({ name: "root", workspaces: [] }) },
      Effect.gen(function* () {
        const opened = yield* runWeeklyCase({
          now: "2026-12-07T03:17:00Z",
          vars: { GITHUB_SERVER_URL: "https://github.com", GITHUB_REPOSITORY: "o/r", GITHUB_RUN_ID: "55" },
          runs: [sampleRun],
          pulls: [samplePull],
          jobsByRun: { "10": sampleJobs },
          timesByRun: {},
          openIssues: [OpenIssue.make({ number: 3, pullRequest: true })],
          options: {}
        })
        expect(opened.writes).toHaveLength(1)
        expect(opened.writes[0]).toContain(`open "${relevanceIssueTitle}" labelled ${relevanceIssueLabel} in o/r:`)
        expect(opened.writes[0]).toContain("| `The search of the model` | 7 |")
        const commented = yield* runWeeklyCase({
          now: "2026-12-07T03:17:00Z",
          vars: {},
          runs: [sampleRun],
          pulls: [samplePull],
          jobsByRun: { "10": sampleJobs },
          timesByRun: {},
          openIssues: [OpenIssue.make({ number: 19, pullRequest: false })],
          options: {}
        })
        expect(commented.writes).toHaveLength(1)
        expect(commented.writes[0]).toContain("comment on #19 in o/r:")
      })
    )
  )

  it.effect(
    "skips opening an issue when within the line, and honors rehearsal env inputs even when within the line",
    () =>
      inTree(
        { "package.json": json({ name: "root", workspaces: [] }) },
        Effect.gen(function* () {
          const cleanJobs = [jobFor({ name: "The plan of this run", seconds: 60 })]
          const within = yield* runWeeklyCase({
            now: "2026-12-07T03:17:00Z",
            vars: {},
            runs: [sampleRun],
            pulls: [samplePull],
            jobsByRun: { "10": cleanJobs },
            timesByRun: {},
            openIssues: [],
            options: {}
          })
          expect(within.writes).toEqual([])
          const rehearsed = yield* runWeeklyCase({
            now: "2026-12-05T03:17:00Z",
            vars: {
              REHEARSE_RELEVANCE: "true",
              RELEVANCE_SINCE: "2026-12-01T00:00:00Z",
              RELEVANCE_UNTIL: "2026-12-05T00:00:00Z"
            },
            runs: [sampleRun],
            pulls: [samplePull],
            jobsByRun: { "10": cleanJobs },
            timesByRun: {},
            openIssues: [],
            options: {}
          })
          expect(rehearsed.writes).toHaveLength(1)
          expect(rehearsed.writes[0]).toContain("`rehearse_relevance=true`")
        })
      )
  )

  it.effect("asks for the times of every job a push's merges reach, with the paths of them all", () =>
    inTree(
      { "package.json": json({ name: "root", workspaces: [] }) },
      Effect.gen(function* () {
        const asked = yield* Ref.make<ReadonlyArray<Parameters<RelevanceTimesShape["read"]>[0]>>(A.empty())
        // The code merge landed a second before the window, so only the read before the window's start finds it.
        const code = mergedPullOf({ number: 7, paths: ["packages/a/src/a.ts"], merged: "2026-12-04T11:59:59Z" })
        const docs = mergedPullOf({ number: 8, paths: ["docs/a.md"], merged: "2026-12-04T12:00:00Z" })
        const push = runOf({ id: 21, made: "2026-12-04T12:00:02Z", event: "push", branch: "main", commit: "merge-8" })
        const reported = (pushed: ReadonlyArray<string>) =>
          runWeeklyCase({
            github: { pushedCommits: () => Effect.succeed(pushed) },
            now: "2026-12-05T03:17:00Z",
            vars: {},
            runs: [push],
            pulls: [docs, code],
            jobsByRun: { "21": [jobFor({ name: "Check, test and build of the app", seconds: 600 })] },
            timesByRun: {},
            openIssues: [],
            options: { since: O.some(at("2026-12-04T12:00:00Z")) },
            readTimes: Effect.fn("RelevanceTimes.read")((ask: Parameters<RelevanceTimesShape["read"]>[0]) =>
              Ref.update(asked, A.append(ask)).pipe(
                Effect.as(RunTimes.make({ jobs: [], missing: A.map(ask.jobs, (one) => one.artifact) }))
              )
            )
          }).pipe(Effect.map(({ out }) => A.join(A.map(out, String), "\n")))
        const printed = yield* reported(["merge-8"])
        const asks = yield* Ref.get(asked)
        const app = { job: "Check, test and build of the app", artifact: "turbo-runs-rest-app" }
        expect(A.map(asks, (ask) => [ask.attempt.id, ask.jobs, ask.changed])).toStrictEqual([
          [21, [app], ["docs/a.md", "packages/a/src/a.ts"]]
        ])
        expect(printed).toContain("its push also brought #7; 1 reached jobs without kept times")
        expect(printed).not.toContain("| #7 ")
        // The code merge's own push run has not ended, so nothing of it is listed yet, and no other push brought it.
        yield* Ref.set(asked, A.empty())
        const early = yield* reported(["merge-8", "merge-7"])
        expect(early).not.toContain("also brought")
        const askedEarly = yield* Ref.get(asked)
        expect(askedEarly).toStrictEqual([])
      })
    )
  )

  const secondPull = mergedPullOf({ number: 8, paths: ["docs/b.md"], merged: "2026-12-04T13:00:00Z" })
  const secondRun = runOf({ id: 11, made: "2026-12-04T10:00:00Z", event: "pull_request", branch: "topic-8" })
  const printedLine = RunnerLine.cases.Plain.make({ name: "report", value: "printed" })

  /** A Monday night's step over two merged pull requests, a run each, in the workflow run and cache home given. */
  const nightStep = (fields: { readonly run: string; readonly home: string; readonly now: string }) => ({
    now: fields.now,
    vars: {
      GITHUB_SERVER_URL: "https://github.com",
      GITHUB_REPOSITORY: "o/r",
      GITHUB_RUN_ID: fields.run,
      XDG_CACHE_HOME: fields.home
    },
    runs: [sampleRun, secondRun],
    pulls: [samplePull, secondPull],
    jobsByRun: { "10": sampleJobs, "11": sampleJobs },
    timesByRun: {},
    openIssues: [],
    options: { within: O.some(Duration.seconds(200)) }
  })

  /** A listing that counts how often it is asked for. */
  const countedListing =
    (asked: Ref.Ref<number>): CiGitHubShape["runsIn"] =>
    (query) =>
      Ref.update(asked, Num.increment).pipe(
        Effect.as(SpanListing.make({ span: query.span, total: 2, runs: [sampleRun, secondRun] }))
      )

  it.effect("stops at half of the quota that remains, says how many runs are left and prints no report", () =>
    inTree(
      { "package.json": json({ name: "root", workspaces: [] }) },
      Effect.gen(function* () {
        const quota = CoreQuota.make({ limit: 5000, remaining: 6, resetsAt: at("2026-12-07T04:00:00Z") })
        const stopped = yield* runWeeklyCase({
          ...nightStep({ run: "55", home: "", now: "2026-12-07T03:17:00Z" }),
          github: { coreQuota: Effect.succeed(quota) }
        })
        expect(stopped.writes).toEqual([])
        expect(stopped.outputs).toEqual([])
        expect(A.join(stopped.summaries, "\n")).toContain("### Weekly CI relevance: unfinished after this step")
        expect(A.join(stopped.summaries, "\n")).toContain("Runs left whose jobs are not read: 1 (read now: 1).")
        expect(A.join(A.map(stopped.out, String), "\n")).not.toContain("irrelevant")
      })
    )
  )

  it.effect("goes on in the next step from what a stopped one kept, on one listing, and reports once", () =>
    inTree(
      { "package.json": json({ name: "root", workspaces: [] }) },
      Effect.gen(function* () {
        const repo = yield* Repo
        const home = repo.join(repo.root, "cache")
        const listings = yield* Ref.make(0)
        const read = yield* Ref.make<ReadonlyArray<number>>(A.empty())
        const keptJobs = yield* Ref.make(HashMap.empty<number, ReadonlyArray<WorkflowJob>>())
        const cache = CensusCache.of({
          kept: Effect.fn("CensusCache.kept")((attempt: AttemptRef) =>
            Effect.map(Ref.get(keptJobs), HashMap.get(attempt.id))
          ),
          through: Effect.fn("CensusCache.through")((asked: Parameters<CensusCacheShape["through"]>[0]) => asked.fresh)
        })
        /** Reads a run's jobs and keeps them, as the cache does when a read ends. */
        const attemptJobs: CiGitHubShape["attemptJobs"] = Effect.fnUntraced(function* (
          attempt: AttemptRef
        ): Effect.fn.Return<ReadonlyArray<WorkflowJob>> {
          yield* Ref.update(read, A.append(attempt.id))
          yield* Ref.update(keptJobs, HashMap.set(attempt.id, sampleJobs))
          return sampleJobs
        })
        const hanging = yield* Deferred.make<void>()
        const runsIn = countedListing(listings)

        const first = yield* Effect.forkChild(
          runWeeklyCase({
            ...nightStep({ run: "55", home, now: "2026-12-07T03:17:00Z" }),
            cache,
            github: {
              runsIn,
              attemptJobs: (attempt) =>
                attempt.id === sampleRun.id
                  ? attemptJobs(attempt)
                  : Deferred.succeed(hanging, undefined).pipe(Effect.andThen(Effect.never))
            }
          })
        )
        yield* Deferred.await(hanging)
        yield* TestClock.adjust("200 seconds")
        const stopped = yield* Fiber.join(first)
        expect(stopped.writes).toEqual([])
        expect(stopped.outputs).toEqual([])
        expect(A.join(stopped.summaries, "\n")).toContain("Runs left whose jobs are not read: 1 (read now: 1).")

        const second = yield* runWeeklyCase({
          ...nightStep({ run: "55", home, now: "2026-12-07T03:22:00Z" }),
          cache,
          github: { runsIn, attemptJobs }
        })
        const readIds = yield* Ref.get(read)
        expect(readIds).toEqual([sampleRun.id, secondRun.id])
        expect(second.writes).toHaveLength(1)
        // The window is the first step's, not one that ends when this step started.
        expect(second.writes[0]).toContain("to 2026-12-07T03:17:00Z")
        expect(second.outputs).toEqual([printedLine])

        const third = yield* runWeeklyCase({
          ...nightStep({ run: "55", home, now: "2026-12-07T03:27:00Z" }),
          cache,
          github: { runsIn, attemptJobs }
        })
        expect(third.writes).toEqual([])
        expect(third.summaries).toEqual([])
        expect(third.outputs).toEqual([printedLine])
        const listedOnce = yield* Ref.get(listings)
        expect(listedOnce).toBe(1)
      })
    )
  )

  it.effect("lists again for another workflow run and for another window", () =>
    inTree(
      { "package.json": json({ name: "root", workspaces: [] }) },
      Effect.gen(function* () {
        const repo = yield* Repo
        const home = repo.join(repo.root, "cache")
        const listings = yield* Ref.make(0)
        const github = { runsIn: countedListing(listings) }
        const night = nightStep({ run: "55", home, now: "2026-12-05T03:17:00Z" })
        yield* runWeeklyCase({ ...night, github })
        const otherRun = nightStep({ run: "56", home, now: "2026-12-05T03:17:00Z" })
        yield* runWeeklyCase({ ...otherRun, github })
        const afterRun = yield* Ref.get(listings)
        expect(afterRun).toBe(2)
        const since = O.some(at("2026-12-01T00:00:00Z"))
        yield* runWeeklyCase({ ...otherRun, github, options: { since } })
        const afterWindow = yield* Ref.get(listings)
        expect(afterWindow).toBe(3)
      })
    )
  )

  it.effect("writes no second comment when the issue already names the run", () =>
    inTree(
      { "package.json": json({ name: "root", workspaces: [] }) },
      Effect.gen(function* () {
        const said = "Run: https://github.com/o/r/actions/runs/55"
        const night = nightStep({ run: "55", home: "", now: "2026-12-07T03:17:00Z" })
        const opened = yield* runWeeklyCase({
          ...night,
          openIssues: [OpenIssue.make({ number: 19, pullRequest: false, body: O.some(said) })]
        })
        expect(opened.writes).toEqual([])
        expect(opened.outputs).toEqual([printedLine])
        const commented = yield* runWeeklyCase({
          ...night,
          openIssues: [OpenIssue.make({ number: 19, pullRequest: false })],
          github: { comments: () => Effect.succeed([IssueComment.make({ id: 1, body: said })]) }
        })
        expect(commented.writes).toEqual([])
      })
    )
  )
})

describe("the facts kept of a run's turbo times", () => {
  it.effect(
    "are given while their version is the computation's, and read again when another version or none is named",
    () =>
      inTree(
        {
          "cache/beep/ci-relevance/o/r/1-1.json": json({ jobs: [], missing: ["turbo-runs-laws"] }),
          "cache/beep/ci-relevance/o/r/2-1.json": json({ version: runTimesVersion + 1, jobs: [], missing: [] }),
          "cache/beep/ci-relevance/o/r/3-1.json": json({ version: runTimesVersion, jobs: [], missing: ["a"] })
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const built = yield* Layer.build(RelevanceTimesLive).pipe(
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromUnknown({ XDG_CACHE_HOME: repo.join(repo.root, "cache") })
            )
          )
          const times = Context.get(built, RelevanceTimes)
          const first = yield* times.kept(AttemptRef.make({ repository: "o/r", id: 1, attempt: 1 }))
          assertNone(first)
          const other = yield* times.kept(AttemptRef.make({ repository: "o/r", id: 2, attempt: 1 }))
          assertNone(other)
          const own = yield* times.kept(AttemptRef.make({ repository: "o/r", id: 3, attempt: 1 }))
          assertSome(own, RunTimes.make({ version: runTimesVersion, jobs: [], missing: ["a"] }))
        })
      )
  )

  it.effect("are read from the artifact a rerun's own attempt uploaded, and kept under the job's usual name", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const asked = yield* Ref.make(A.empty<string>())
        const artifact = "turbo-runs-web"
        const job = "Fleet / Check and test the catalog's screens"
        const said = (stdout: string) =>
          toolAnswer({ code: 0, stdout, stderr: "", bytes: new TextEncoder().encode(stdout) })
        const minute = (at: number) => `2026-12-29T10:${at}:00Z`
        const gh = repoRunLayer((_, args) => {
          const line = A.join(args, " ")
          const answer = Str.includes("/jobs?")(line)
            ? json({ name: job, started_at: minute(20), completed_at: minute(30) })
            : Str.includes("/artifacts?")(line)
              ? json({ name: `${artifact}-attempt-2`, created_at: minute(29) })
              : ""
          return Ref.update(asked, A.append(line)).pipe(Effect.as(said(answer)))
        })
        const built = yield* Layer.build(RelevanceTimesLive.pipe(Layer.provide(gh))).pipe(
          Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromUnknown({ XDG_CACHE_HOME: repo.join(repo.root, "cache") })
          )
        )
        const read = yield* Context.get(built, RelevanceTimes).read({
          attempt: AttemptRef.make({ repository: "o/r", id: 9, attempt: 2 }),
          jobs: [{ job, artifact }],
          changed: []
        })
        const lines = yield* Ref.get(asked)
        expect(A.filter(lines, Str.startsWith("run download 9"))).toEqual([
          expect.stringMatching(new RegExp(`--name ${artifact}-attempt-2$`, "u"))
        ])
        expect(lines[0]).toContain("repos/o/r/actions/runs/9/attempts/2/jobs")
        expect(read).toEqual(RunTimes.make({ jobs: [JobTimes.make({ artifact, tasks: [] })], missing: [] }))
      })
    )
  )

  it.effect("are the summaries beside the file of a check that left none, and missing where that file is alone", () =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const some = { job: "Fleet / One + Another", artifact: "turbo-runs-web" }
        const none = { job: "Fleet / A third", artifact: "turbo-runs-laws" }
        const gh = repoRunLayer(
          Effect.fnUntraced(function* (
            _: string,
            args: ReadonlyArray<string>
          ): Effect.fn.Return<ReturnType<typeof toolAnswer>, RepoError> {
            const dir = args[A.findFirstIndex(args, (arg) => arg === "--dir").pipe(O.getOrThrow) + 1] ?? ""
            const files = [
              [some.artifact, "3a.json", json({ execution: { command: "turbo run lint" }, tasks: [] })],
              [some.artifact, `web${NO_RECORD_ENDING}`, "{}"],
              [none.artifact, `laws${NO_RECORD_ENDING}`, "{}"]
            ]
            yield* Effect.forEach(
              files,
              ([folder = "", name = "", text = ""]) => repo.write(repo.join(dir, folder, name), text),
              {
                concurrency: 1,
                discard: true
              }
            )
            return toolAnswer({ code: 0, stdout: "", stderr: "", bytes: new Uint8Array() })
          }, Effect.orDie)
        )
        const built = yield* Layer.build(RelevanceTimesLive.pipe(Layer.provide(gh))).pipe(
          Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromUnknown({ XDG_CACHE_HOME: repo.join(repo.root, "cache") })
          )
        )
        const read = yield* Context.get(built, RelevanceTimes).read({
          attempt: AttemptRef.make({ repository: "o/r", id: 9, attempt: 1 }),
          jobs: [some, none],
          changed: []
        })
        expect(read).toEqual(
          RunTimes.make({ jobs: [JobTimes.make({ artifact: some.artifact, tasks: [] })], missing: [none.artifact] })
        )
      })
    )
  )
})
