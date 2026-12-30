/**
 * `check replay`: how a job's check on a commit is read from GitHub's answer,
 * and how the runs the profile would skip are counted beside the red ones.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { ChangeRead, ProfileJob, ProfilePackage } from "../src/commands/Check/CheckProfile.schema.ts"
import {
  CheckRun,
  CheckRunsPage,
  FailedTasks,
  ReplayRow,
  commitReplayRows,
  failedTasksOf,
  jobCheckNames,
  lastConclusion,
  passesSameTarget,
  replayLines,
  replayPartitions,
  replaySentence
} from "../src/commands/Check/CheckReplay.schema.ts"
import { Allocation, CiPlan, PartitionWork } from "../src/commands/Check/CiPartition.schema.ts"
import { partitions } from "../src/commands/Check/CiPartitions.data.ts"
import { planFor } from "../src/commands/Check/CiPlan.rules.ts"
import { TaskDep, TaskSpec } from "../src/commands/Check/TaskInputs.schema.ts"

const run: {
  (conclusion: O.Option<string>, completed_at: O.Option<string>): (name: string) => CheckRun
  (name: string, conclusion: O.Option<string>, completed_at: O.Option<string>): CheckRun
} = dual(3, (name: string, conclusion: O.Option<string>, completed_at: O.Option<string>): CheckRun =>
  CheckRun.make({ id: 1, name, conclusion, completed_at: O.map(completed_at, DateTime.makeUnsafe) })
)
const row: {
  (pull: number, skips: boolean, conclusion: O.Option<string>): (job: ProfileJob) => ReplayRow
  (job: ProfileJob, pull: number, skips: boolean, conclusion: O.Option<string>): ReplayRow
} = dual(4, (job: ProfileJob, pull: number, skips: boolean, conclusion: O.Option<string>): ReplayRow =>
  ReplayRow.make({ pull, commit: `${pull}abcdef0123456789`, job, skips, conclusion })
)
const resolvedRow = (input: {
  readonly job: ProfileJob
  readonly pull: number
  readonly resolvedBy: string
}): ReplayRow =>
  ReplayRow.make({
    pull: input.pull,
    commit: `${input.pull}abcdef0123456789`,
    job: input.job,
    skips: true,
    conclusion: O.some("failure"),
    resolvedBy: O.some(input.resolvedBy)
  })

describe("a job's check on a commit", () => {
  it.effect(
    "is decoded from a page of GitHub's answer, a check still running among them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const page = yield* CheckRunsPage.FromJson.decodeEffect(
        '{"total_count":2,"check_runs":[{"name":"Preview","conclusion":"failure","completed_at":"2026-11-29T10:00:00Z","id":1},{"id":2,"name":"Fallow audit","conclusion":null,"completed_at":null}]}'
      )
      expect(A.map(page.check_runs, (each) => each.conclusion)).toEqual([O.some("failure"), O.none()])
    })
  )
  it("is the run of its name that ended latest: a run again that passed is a pass", () => {
    const runs = [
      run(jobCheckNames.web[0], O.some("failure"), O.some("2026-11-29T10:00:00Z")),
      run(jobCheckNames.web[0], O.some("success"), O.some("2026-11-29T11:00:00Z")),
      run(jobCheckNames.fold[0], O.some("failure"), O.some("2026-11-29T12:00:00Z")),
      run(jobCheckNames.web[0], O.none(), O.none())
    ]
    expect(lastConclusion({ runs, job: "web" })).toEqual(O.some("success"))
    expect(lastConclusion({ runs, job: "fold" })).toEqual(O.some("failure"))
    expect(lastConclusion({ runs, job: "prove" })).toEqual(O.none())
  })
  it("reports a failing partition even when another partition of the same job passed later", () => {
    const secondFold = "The model against the review region, the second set"
    expect(jobCheckNames.fold).toContain(secondFold)
    const runs = [
      run(secondFold, O.some("failure"), O.some("2026-11-29T10:00:00Z")),
      run(jobCheckNames.fold[0], O.some("success"), O.some("2026-11-29T11:00:00Z"))
    ]
    expect(lastConclusion({ runs, job: "fold" })).toEqual(O.some("failure"))
  })
  it("reads a run that CI's plan packed with another partition as the run of each it names", () => {
    const packed = `${jobCheckNames["two-reviewers"][0]} + ${jobCheckNames.web[0]}`
    const runs = [run(packed, O.some("failure"), O.some("2026-11-29T10:00:00Z"))]
    expect(lastConclusion({ runs, job: "web" })).toEqual(O.some("failure"))
    expect(lastConclusion({ runs, job: "two-reviewers" })).toEqual(O.some("failure"))
    expect(lastConclusion({ runs, job: "slow" })).toEqual(O.none())
    const fleetRuns = [run(`Fleet / ${jobCheckNames.rest[0]}`, O.some("success"), O.some("2026-11-29T10:30:00Z"))]
    expect(lastConclusion({ runs: fleetRuns, job: "rest" })).toEqual(O.some("success"))
  })
  it("has a name for every job, no two the same, and excludes laws partitions from rest", () => {
    const names = A.flatMap(ProfileJob.literals, (job) => jobCheckNames[job])
    expect(A.dedupe(names)).toHaveLength(names.length)
    const lawNames = A.map(
      A.filter(partitions, (partition) => PartitionWork.guards.Laws(partition.work)),
      (partition) => partition.name
    )
    for (const lawName of lawNames) {
      expect(jobCheckNames.rest).not.toContain(lawName)
    }
    expect(A.some(replayPartitions, (entry) => Str.startsWith("laws-")(entry.partition))).toBe(false)
  })
  it("reports a failing drivers row beside a passing rest row as a failure", () => {
    const runs = [
      run("Check, test and build (drivers)", O.some("failure"), O.some("2026-11-29T10:00:00Z")),
      run("Check, test and build (other workspaces)", O.some("success"), O.some("2026-11-29T11:00:00Z"))
    ]
    expect(lastConclusion({ runs, job: "rest" })).toEqual(O.some("failure"))
  })
  it("does not report a cancelled set beside a passed set as success or clear a failure on the cancelled set", () => {
    const runs = [
      run("The app's slow tests, the first set", O.some("cancelled"), O.some("2026-11-29T10:00:00Z")),
      run("The app's slow tests, the second set", O.some("success"), O.some("2026-11-29T11:00:00Z"))
    ]
    expect(lastConclusion({ runs, job: "slow" })).toEqual(O.some("cancelled"))
    const failedFirst = ReplayRow.make({
      pull: 42,
      commit: "42abcdef01234567",
      job: "slow",
      check: O.some("The app's slow tests, the first set"),
      skips: true,
      conclusion: O.some("failure")
    })
    expect(passesSameTarget({ row: failedFirst, runs })).toBe(false)
  })
  it("evaluates each partition against its own allocation so an app-only change with a red slow-app-first reports no skipped red", () => {
    const packages = [
      ProfilePackage.make({
        name: "@inventory/app",
        dir: "apps/inventory",
        scripts: ["check", "lint", "test", "build", "test:slow", "test:live"],
        dependencies: []
      }),
      ProfilePackage.make({
        name: "@beep/app-map",
        dir: "packages/tooling/tool/app-map",
        scripts: ["check", "lint", "test", "test:slow", "test:slow:second"],
        dependencies: []
      })
    ]
    const plan = planFor({
      event: "pull_request",
      change: ChangeRead.cases.Read.make({
        base: "0123456789abcdef",
        packages,
        taskReads: [],
        changedFiles: ["apps/inventory/test/server/WriteLimits.slow.test.ts"]
      }),
      table: partitions
    })
    const runs = [run("The app's slow tests, the first set", O.some("failure"), O.some("2026-11-29T10:00:00Z"))]
    const rows = commitReplayRows({ pull: 7, commit: "7abcdef012345678", plan, runs })
    const slowLine = A.findFirst(replayLines(rows), (each) => each.job === "slow")
    expect(O.map(slowLine, (each) => [each.ended, each.red, each.wouldSkip, each.skippedRed])).toEqual(
      O.some([1, 1, 0, []])
    )
  })
  it("still reads earlier split check names and skips them only when none of their target partitions is allocated", () => {
    const oldRest = "Check, test and build (all but the two longest)"
    const oldGrid = "Slow tests and the data grid"
    const oldFirst = "The app's slow tests, the first half"
    const runs = [
      run(oldRest, O.some("failure"), O.some("2026-11-29T10:00:00Z")),
      run(oldGrid, O.some("failure"), O.some("2026-11-29T10:00:00Z")),
      run(oldFirst, O.some("success"), O.some("2026-11-29T10:00:00Z"))
    ]
    expect(lastConclusion({ runs, job: "rest" })).toEqual(O.some("failure"))
    expect(lastConclusion({ runs, job: "slow" })).toEqual(O.some("failure"))
    const splitPlan = CiPlan.make({
      event: "pull_request",
      allocated: [
        Allocation.make({ partition: "rest-modeling", why: "modeling changed" }),
        Allocation.make({ partition: "slow-app-map-attack", why: "attack slow test changed" })
      ],
      leftOut: []
    })
    const rows = commitReplayRows({ pull: 9, commit: "9abcdef012345678", plan: splitPlan, runs })
    const skipsOf = (name: string) =>
      A.findFirst(rows, (entry) => O.contains(entry.check, name)).pipe(O.map((entry) => entry.skips))
    // rest-modeling is allocated so oldRest is not skipped even though rest-others is absent;
    // slow-app-map-attack is allocated so oldGrid is not skipped; none of slow-app-* is allocated so oldFirst skips.
    expect(skipsOf(oldRest)).toEqual(O.some(false))
    expect(skipsOf(oldGrid)).toEqual(O.some(false))
    expect(skipsOf(oldFirst)).toEqual(O.some(true))
  })
  it("counts a red under a job's earlier name as reached when only the partition cut from it is allocated", () => {
    const oldMutants = "A sample of the models' mutants"
    const catalogOnly = CiPlan.make({
      event: "pull_request",
      allocated: [Allocation.make({ partition: "mutants-catalog", why: "the catalog's model changed" })],
      leftOut: []
    })
    const runs = [run(oldMutants, O.some("failure"), O.some("2026-11-29T10:00:00Z"))]
    const rows = commitReplayRows({ pull: 11, commit: "11abcdef01234567", plan: catalogOnly, runs })
    expect(A.map(rows, (entry) => [entry.check, entry.skips])).toEqual([[O.some(oldMutants), false]])
  })
})

describe("a red check the plan runs a part of", () => {
  const oldMutants = "A sample of the models' mutants"
  const planOf = (kept: { readonly tasks?: ReadonlyArray<string>; readonly workspaces?: ReadonlyArray<string> }) =>
    CiPlan.make({
      event: "pull_request",
      allocated: [
        Allocation.make({
          partition: "mutants-catalog",
          why: "the catalog's model changed",
          tasks: O.fromUndefinedOr(kept.tasks),
          workspaces: O.fromUndefinedOr(kept.workspaces)
        })
      ],
      leftOut: []
    })
  const rowsOf = (input: { readonly plan: CiPlan; readonly conclusion: string }) =>
    commitReplayRows({
      pull: 12,
      commit: "12abcdef01234567",
      plan: input.plan,
      runs: [run(oldMutants, O.some(input.conclusion), O.some("2026-11-29T10:00:00Z"))]
    })
  const red = A.join(
    [
      "2026-12-29T14:30:04.1365844Z @inventory/catalog-domain:test: Failed:    @inventory/other#test",
      "2026-12-29T14:30:04.1365844Z  Failed:    @inventory/catalog-domain#mutants:sample, @beep/schema#test"
    ],
    "\n"
  )
  const packages = A.map(["@inventory/catalog-domain", "@inventory/catalog-web"], (name) =>
    ProfilePackage.make({ name, dir: `packages/${name}`, dependencies: [], scripts: ["mutants:sample", "test"] })
  )
  // `test` waits for the generated tests, as in the root's `turbo.json`.
  const specs = [
    TaskSpec.make({
      owner: O.none(),
      task: "test",
      inputs: [],
      dependsOn: [TaskDep.cases.Package.make({ workspace: "@inventory/catalog-web", task: "generated:write" })],
      hasExplicitInputs: true,
      hasExplicitDeps: true,
      extendsParent: false
    })
  ]
  const read = (plan: CiPlan) => failedTasksOf({ log: red, plan, packages, specs })

  it("asks for the job's log only when it was red and the plan leaves out some of what it held", () => {
    const narrowed = planOf({ workspaces: ["@inventory/catalog-domain"] })
    const asked = (input: { readonly plan: CiPlan; readonly conclusion: string }) =>
      A.map(rowsOf(input), (entry) => entry.narrowedJob)
    expect(asked({ plan: narrowed, conclusion: "failure" })).toEqual([O.some(1)])
    expect(asked({ plan: planOf({ tasks: ["test"] }), conclusion: "failure" })).toEqual([O.some(1)])
    expect(asked({ plan: narrowed, conclusion: "success" })).toEqual([O.none()])
    // The earlier job held the access model's mutants too, which this plan leaves out; the check of today holds none.
    expect(asked({ plan: planOf({}), conclusion: "failure" })).toEqual([O.some(1)])
    const today = run("A sample of the catalog model's mutants", O.some("failure"), O.some("2026-12-29T10:00:00Z"))
    const whole = commitReplayRows({ pull: 12, commit: "12abcdef01234567", plan: planOf({}), runs: [today] })
    expect(A.map(whole, (entry) => entry.narrowedJob)).toEqual([O.none()])
  })
  it("names each failed task whose workspace or task the part leaves out, from turbo's own line alone", () => {
    const both = planOf({
      tasks: ["mutants:sample", "test"],
      workspaces: ["@inventory/catalog-domain", "@beep/schema"]
    })
    expect(read(both)).toEqual(FailedTasks.cases.Read.make({ leftOut: [] }))
    expect(read(planOf({ workspaces: ["@inventory/catalog-domain"] }))).toEqual(
      FailedTasks.cases.Read.make({ leftOut: ["@beep/schema#test"] })
    )
    expect(read(planOf({ tasks: ["test"], workspaces: ["@inventory/catalog-domain", "@beep/schema"] }))).toEqual(
      FailedTasks.cases.Read.make({ leftOut: ["@inventory/catalog-domain#mutants:sample"] })
    )
    expect(read(planOf({ workspaces: [] }))).toEqual(
      FailedTasks.cases.Read.make({ leftOut: ["@inventory/catalog-domain#mutants:sample", "@beep/schema#test"] })
    )
  })
  it("asks where the plan keeps one partition of an earlier check whole and leaves out another, and finds the miss", () => {
    const plan = CiPlan.make({
      event: "pull_request",
      allocated: [Allocation.make({ partition: "verify-access", why: "the access model changed" })],
      leftOut: []
    })
    const rows = commitReplayRows({
      pull: 13,
      commit: "13abcdef01234567",
      plan,
      runs: [run("The search of the model", O.some("failure"), O.some("2026-12-23T10:00:00Z"))]
    })
    expect(A.map(rows, (entry) => [entry.skips, entry.narrowedJob])).toEqual([[false, O.some(1)]])
    const log = "2026-12-23T10:00:00.0000000Z  Failed:    @inventory/catalog-domain#verify"
    expect(failedTasksOf({ log, plan, packages, specs })).toEqual(
      FailedTasks.cases.Read.make({ leftOut: ["@inventory/catalog-domain#verify"] })
    )
  })
  it("counts a failure of another check on the same runner as run where the plan runs that check whole", () => {
    const kept = planOf({ workspaces: ["@inventory/catalog-domain"] })
    const plan = CiPlan.make({
      event: "pull_request",
      allocated: [...kept.allocated, Allocation.make({ partition: "web", why: "the screens changed" })],
      leftOut: []
    })
    const log = "2026-12-29T14:30:04.1365844Z  Failed:    @inventory/catalog-web#test"
    expect(failedTasksOf({ log, plan, packages, specs })).toEqual(FailedTasks.cases.Read.make({ leftOut: [] }))
    expect(failedTasksOf({ log, plan: kept, packages, specs })).toEqual(
      FailedTasks.cases.Read.make({ leftOut: ["@inventory/catalog-web#test"] })
    )
  })
  it("counts a failed task that another waits for as run where the plan runs that other", () => {
    const log = "2026-12-29T14:30:04.1365844Z  Failed:    @inventory/catalog-web#generated:write"
    const failedIn = (tasks: ReadonlyArray<string>) =>
      failedTasksOf({ log, plan: planOf({ tasks, workspaces: ["@inventory/catalog-domain"] }), packages, specs })
    expect(failedIn(["test"])).toEqual(FailedTasks.cases.Read.make({ leftOut: [] }))
    expect(failedIn(["mutants:sample"])).toEqual(
      FailedTasks.cases.Read.make({ leftOut: ["@inventory/catalog-web#generated:write"] })
    )
  })
  it("says it could not read a log that names no failed task", () => {
    expect(failedTasksOf({ log: "the setup step failed", plan: planOf({ tasks: ["test"] }), packages, specs })).toEqual(
      FailedTasks.cases.Unread.make({})
    )
  })
  it("shows a task left out and a log not read for a look, and counts the part that holds its failure", () => {
    const failedRow = (failed: FailedTasks) =>
      ReplayRow.make({
        pull: 12,
        commit: "12abcdef01234567",
        job: "slow",
        skips: false,
        conclusion: O.some("failure"),
        failed
      })
    const sentenceOf = (failed: FailedTasks) =>
      A.findFirst(replayLines([failedRow(failed)]), (each) => each.job === "slow").pipe(O.map(replaySentence))
    const base = "slow: 1 runs, 1 red; 0 would be skipped, 0 of them red"
    expect(sentenceOf(FailedTasks.cases.Read.make({ leftOut: [] }))).toEqual(
      O.some(`${base}; 1 red would run in part, with every task that failed`)
    )
    expect(sentenceOf(FailedTasks.cases.Read.make({ leftOut: ["@beep/schema#test"] }))).toEqual(
      O.some(`${base}; 1 failed tasks left out of the part that would run (#12@12abcdef @beep/schema#test)`)
    )
    expect(sentenceOf(FailedTasks.cases.Unread.make({}))).toEqual(
      O.some(`${base}; 1 red would run in part, their failed task not read (#12@12abcdef)`)
    )
  })
})

describe("the replay's lines", () => {
  const rows = [
    row("web", 1, false, O.some("success")),
    row("web", 2, true, O.some("success")),
    row("web", 3, true, O.some("failure")),
    row("web", 4, false, O.some("failure")),
    row("web", 5, true, O.some("skipped")),
    row("web", 6, true, O.some("cancelled")),
    row("web", 7, true, O.none()),
    row("fold", 3, true, O.some("timed_out"))
  ]
  const line = (job: ProfileJob) => A.findFirst(replayLines(rows), (each) => each.job === job)
  it("count only a run that passed or failed: skipped, cancelled and never run say nothing", () => {
    expect(O.map(line("web"), (each) => [each.ended, each.red, each.wouldSkip])).toEqual(O.some([4, 2, 2]))
  })
  it("name each commit the profile would skip on which the job was red, a timeout among them", () => {
    expect(O.map(line("web"), (each) => each.skippedRed)).toEqual(O.some(["#3@3abcdef0"]))
    expect(O.map(line("fold"), (each) => each.skippedRed)).toEqual(O.some(["#3@3abcdef0"]))
  })
  it("give a line for every job, one with no run among them", () => {
    expect(replayLines(rows)).toHaveLength(ProfileJob.literals.length)
    expect(O.map(line("prove"), replaySentence)).toEqual(
      O.some("prove: 0 runs, 0 red; 0 would be skipped, 0 of them red")
    )
    expect(O.map(line("web"), replaySentence)).toEqual(
      O.some("web: 4 runs, 2 red; 2 would be skipped, 1 of them red (#3@3abcdef0)")
    )
  })
  it("counts every red check the profile would skip and names their commit once", () => {
    const red = (check: string) =>
      ReplayRow.make({
        pull: 7,
        commit: "7abcdef012345678",
        job: "slow",
        check: O.some(check),
        skips: true,
        conclusion: O.some("failure")
      })
    const found = A.findFirst(
      replayLines([red("The app's slow tests, the first set"), red("The app's slow tests, the second set")]),
      (each) => each.job === "slow"
    )
    expect(O.map(found, replaySentence)).toEqual(
      O.some("slow: 2 runs, 2 red; 2 would be skipped, 2 of them red (#7@7abcdef0)")
    )
  })
  it("clears skipped reds resolved by a later passing commit into skippedFlake while leaving unresolved ones in skippedRed", () => {
    const withFlake = [
      ...rows,
      resolvedRow({
        job: "two-reviewers",
        pull: 1341,
        resolvedBy: "769ae892f217fdf73a7f749709f364af02b6d781"
      }),
      row("two-reviewers", 1341, true, O.some("success")),
      row("two-reviewers", 1342, true, O.some("failure"))
    ]
    const found = A.findFirst(replayLines(withFlake), (each) => each.job === "two-reviewers")
    expect(O.map(found, (each) => [each.ended, each.red, each.wouldSkip, each.skippedRed, each.skippedFlake])).toEqual(
      O.some([3, 2, 3, ["#1342@1342abcd"], ["#1341@1341abcd"]])
    )
    expect(O.map(found, replaySentence)).toEqual(
      O.some(
        "two-reviewers: 3 runs, 2 red; 3 would be skipped, 1 of them red (#1342@1342abcd); 1 flake cleared by a later pass (#1341@1341abcd)"
      )
    )
  })
})

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

layer(here)("on this repository", (it) => {
  it.effect(
    "each job's check name is a partition's name in the table or a job's name in a workflow, so a renamed job is not read as never run",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const repo = yield* Repo
      const texts = yield* Effect.forEach(
        ["fleet-deploy.yml", "fleet-fallow.yml"],
        (file) => repo.text(repo.join(repo.root, ".github/workflows", file)),
        { concurrency: 1 }
      )
      const all = A.join(texts, "\n")
      const partitionNames = A.map(partitions, (partition) => partition.name)
      for (const job of ProfileJob.literals) {
        for (const name of jobCheckNames[job]) {
          expect(A.contains(partitionNames, name) || Str.includes(`name: ${name}\n`)(all), `${job}: ${name}`).toBe(true)
        }
      }
    })
  )
})
