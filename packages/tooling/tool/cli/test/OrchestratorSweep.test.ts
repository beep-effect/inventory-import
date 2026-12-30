/**
 * The orchestrator's sweep: a red job also red on main's last push run is inherited and any other is introduced, a
 * cancelled run is superseded and never red, a conflict and open review threads are named, a register unit past its
 * lease is listed, the open pull requests are counted per goal, and the sweep reads GitHub a bounded number of times.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import { RepoError } from "../src/Cli.errors.ts"
import type { Conclusion, WorkflowJob } from "../src/commands/Ci/Census.schema.ts"
import { RegisterUnit, RoleHolder, RoleRecord, RoleTip } from "../src/commands/Orchestrator/Role.schema.ts"
import type { RoleStoreShape } from "../src/commands/Orchestrator/RoleStore.service.ts"
import { RoleStore } from "../src/commands/Orchestrator/RoleStore.service.ts"
import {
  goalsNamed,
  jobReadsOf,
  mainRedJobs,
  ownerWords,
  sweepLines,
  sweepOf
} from "../src/commands/Orchestrator/Sweep.rules.ts"
import type { SweepMergeable, SweepRow } from "../src/commands/Orchestrator/Sweep.schema.ts"
import {
  SweepHead,
  SweepHeadRef,
  SweepLabel,
  SweepPull,
  SweepRun,
  SweepThreads
} from "../src/commands/Orchestrator/Sweep.schema.ts"
import { orchestratorSweep } from "../src/commands/Orchestrator/Sweep.task.ts"
import type { SweepGitHubShape } from "../src/commands/Orchestrator/SweepGitHub.service.ts"
import { SweepGitHub } from "../src/commands/Orchestrator/SweepGitHub.service.ts"
import type { MergeGitHubShape } from "../src/commands/Pr/MergeGitHub.service.ts"
import { MergeGitHub } from "../src/commands/Pr/MergeGitHub.service.ts"
import type { JobState } from "../src/commands/Pr/PrMerge.schema.ts"
import { CiJob, MainRun } from "../src/commands/Pr/PrMerge.schema.ts"
import { SessionFacts } from "../src/commands/Pr/Provenance.schema.ts"
import { at, jobOf } from "./support/ciGitHub.ts"

const now = at("2026-12-10T12:00:00Z")

/** An open pull request on its own head, with no body and no label unless the test gives them. */
const pullOf = (fields: {
  readonly number: number
  readonly title?: string
  readonly body?: string
  readonly labels?: ReadonlyArray<string>
}): SweepPull =>
  SweepPull.make({
    number: fields.number,
    title: O.fromUndefinedOr(fields.title).pipe(O.getOrElse(() => `Change ${fields.number}`)),
    body: O.fromUndefinedOr(fields.body),
    draft: false,
    head: SweepHeadRef.make({ sha: Str.padStart(`${fields.number}`, 40, "a"), ref: `topic-${fields.number}` }),
    labels: O.fromUndefinedOr(fields.labels).pipe(
      O.getOrElse(() => A.empty<string>()),
      A.map((name) => SweepLabel.make({ name }))
    )
  })

/** A finished run of a workflow on a head, `ci.yml` and passed unless the test says otherwise. */
const runOf = (fields: {
  readonly id: number
  readonly name?: string
  readonly path?: string
  readonly conclusion?: Conclusion
  readonly running?: boolean
}): SweepRun =>
  SweepRun.make({
    id: fields.id,
    name: O.fromUndefinedOr(fields.name).pipe(O.getOrElse(() => "CI")),
    path: O.fromUndefinedOr(fields.path).pipe(O.getOrElse(() => ".github/workflows/ci.yml")),
    status: fields.running === true ? "in_progress" : "completed",
    conclusion:
      fields.running === true
        ? O.none()
        : O.fromUndefinedOr(fields.conclusion).pipe(
            O.getOrElse((): Conclusion => "success"),
            O.some
          ),
    run_attempt: 1
  })

/** A cancelled run of the hold workflow, as a label or an edit leaves it. */
const holdRun = (fields: { readonly id: number; readonly conclusion: Conclusion }): SweepRun =>
  runOf({ id: fields.id, name: "Pull request hold", path: ".github/workflows/hold.yml", conclusion: fields.conclusion })

/** `main`'s last push run with these jobs. */
const mainWith = (jobs: ReadonlyArray<readonly [string, JobState]>): MainRun =>
  MainRun.cases.Found.make({
    runId: 900,
    head: Str.repeat(40)("b"),
    jobs: A.map(jobs, ([name, state]) => CiJob.make({ name, state }))
  })

const mainRedOnTypes = mainWith([
  ["Types", "Red"],
  ["Lint", "Passed"]
])

const threadsOf = (fields: {
  readonly number: number
  readonly mergeable?: SweepMergeable
  readonly unresolved?: number
}): SweepThreads =>
  SweepThreads.make({
    number: fields.number,
    mergeable: O.fromUndefinedOr(fields.mergeable).pipe(O.getOrElse((): SweepMergeable => "MERGEABLE")),
    unresolved: O.fromUndefinedOr(fields.unresolved).pipe(O.getOrElse(() => 0))
  })

const holder = RoleHolder.make({
  session: SessionFacts.make({
    threadId: O.some("thread-a"),
    sessionId: O.none(),
    threadTitle: O.some("Orchestrator"),
    sessionName: O.none(),
    harness: "ClaudeCode",
    entrypoint: O.some("t3-code"),
    model: O.some("claude-opus-5-5")
  }),
  machine: "DankStation"
})

/** A unit of the register, last heard from at `heard`. */
const unitOf = (fields: { readonly id: string; readonly heard: string; readonly owns?: string }): RegisterUnit =>
  RegisterUnit.make({
    id: fields.id,
    kind: "thread",
    address: `thread-${fields.id}`,
    machine: "tbk-worker",
    owns: O.fromUndefinedOr(fields.owns).pipe(O.getOrElse(() => "a lane before its pull request")),
    state: "running",
    waitsOn: O.none(),
    lastContact: at(fields.heard),
    orphanPlan: "start the task again from its branch"
  })

/** A record held at noon whose sweep runs every 30 minutes, with these units. */
const recordWith = (register: ReadonlyArray<RegisterUnit>): RoleRecord =>
  RoleRecord.make({
    version: 1,
    generation: 3,
    holder,
    taken: "Claimed",
    takenAt: now,
    renewedAt: now,
    released: false,
    sweepMinutes: 30,
    predecessor: O.none(),
    register
  })

/** The sweep of these heads, at noon, with the jobs given and an empty register. */
const swept = (ask: {
  readonly heads: ReadonlyArray<SweepHead>
  readonly threads?: ReadonlyArray<SweepThreads>
  readonly jobs?: ReadonlyArray<readonly [number, ReadonlyArray<WorkflowJob>]>
  readonly mainPush?: MainRun
  readonly record?: RoleRecord
}) =>
  sweepOf({
    at: now,
    heads: ask.heads,
    threads: O.fromUndefinedOr(ask.threads).pipe(
      O.getOrElse(() => A.map(ask.heads, (head) => threadsOf({ number: head.pull.number })))
    ),
    jobs: O.fromUndefinedOr(ask.jobs).pipe(
      O.getOrElse((): ReadonlyArray<readonly [number, ReadonlyArray<WorkflowJob>]> => A.empty()),
      HashMap.fromIterable
    ),
    mainPush: O.fromUndefinedOr(ask.mainPush).pipe(O.getOrElse(() => mainRedOnTypes)),
    night: MainRun.cases.None.make({}),
    record: Result.succeed(O.fromUndefinedOr(ask.record)),
    failedJobs: [],
    failedHeads: [],
    unavailable: [],
    unreadRuns: 0
  })

/** The one row of a sweep of one head. */
const onlyRow = (rows: ReadonlyArray<SweepRow>): SweepRow => {
  expect(A.length(rows)).toBe(1)
  return O.getOrThrow(A.head(rows))
}

describe("orchestrator sweep", () => {
  it("a red job also red on main is inherited, and any other is introduced", () => {
    const inheritedHead = SweepHead.make({
      pull: pullOf({ number: 1 }),
      runs: [runOf({ id: 11, conclusion: "failure" })]
    })
    const introducedHead = SweepHead.make({
      pull: pullOf({ number: 2 }),
      runs: [runOf({ id: 21, conclusion: "failure" })]
    })
    const report = swept({
      heads: [inheritedHead, introducedHead],
      jobs: [
        [11, [jobOf({ name: "Types", conclusion: "failure" }), jobOf({ name: "Lint" })]],
        [21, [jobOf({ name: "Lint", conclusion: "failure" }), jobOf({ name: "Types", conclusion: "failure" })]]
      ]
    })
    expect(A.map(report.rows, (row) => row.standing)).toStrictEqual(["RedInherited", "RedIntroduced"])
    expect(A.map(report.rows, (row) => row.inherited)).toStrictEqual([["Types"], ["Types"]])
    expect(A.map(report.rows, (row) => row.introduced)).toStrictEqual([[], ["Lint"]])
  })

  it("reads a check as inherited only where main's red job holds no check beside it, since a shared one does not say which failed", () => {
    const inheritedOf = (input: { readonly name: string; readonly onMain: ReadonlyArray<string> }) =>
      onlyRow(
        swept({
          heads: [SweepHead.make({ pull: pullOf({ number: 14 }), runs: [runOf({ id: 141, conclusion: "failure" })] })],
          jobs: [[141, [jobOf({ name: input.name, conclusion: "failure" })]]],
          mainPush: mainWith(A.map(input.onMain, (name) => [name, "Red"] as const))
        }).rows
      ).inherited
    const both = "Fleet / Types + Lint"
    expect(inheritedOf({ name: "Fleet / Lint", onMain: [both] })).toStrictEqual([])
    expect(inheritedOf({ name: both, onMain: [both] })).toStrictEqual([both])
    expect(inheritedOf({ name: both, onMain: ["Fleet / Lint", "Fleet / Types"] })).toStrictEqual([both])
    expect(inheritedOf({ name: "Fleet / Lint + Tests", onMain: ["Fleet / Lint"] })).toStrictEqual([])
  })

  it("leaves a red required name out beside the red job it adds up, since a push to main has no such job", () => {
    const summary = jobOf({ name: "Fleet / Check, test and build", conclusion: "failure" })
    const cause = jobOf({ name: "Fleet / Types", conclusion: "failure" })
    const rowOf = (jobs: ReadonlyArray<WorkflowJob>) =>
      onlyRow(
        swept({
          heads: [SweepHead.make({ pull: pullOf({ number: 13 }), runs: [runOf({ id: 131, conclusion: "failure" })] })],
          jobs: [[131, jobs]]
        }).rows
      )
    const inherited = rowOf([cause, summary])
    expect([inherited.standing, inherited.inherited, inherited.introduced]).toStrictEqual([
      "RedInherited",
      ["Fleet / Types"],
      []
    ])
    // Red by itself, it is the only thing that says so.
    expect(rowOf([summary]).introduced).toStrictEqual(["Fleet / Check, test and build"])
  })

  it("matches Fleet-prefixed and unprefixed job names when attributing inherited reds", () => {
    const fleetMain = mainWith([["Fleet / The root laws", "Red"]])
    expect(A.fromIterable(mainRedJobs(fleetMain))).toStrictEqual(["The root laws"])
    const prRun = runOf({ id: 12, conclusion: "failure" })
    const unprefixedHead = SweepHead.make({ pull: pullOf({ number: 12 }), runs: [prRun] })
    const crossFromMain = swept({
      heads: [unprefixedHead],
      jobs: [[12, [jobOf({ name: "The root laws", conclusion: "failure" })]]],
      mainPush: fleetMain
    })
    expect(onlyRow(crossFromMain.rows).standing).toBe("RedInherited")
    const crossFromPr = swept({
      heads: [unprefixedHead],
      jobs: [[12, [jobOf({ name: "Fleet / The root laws", conclusion: "failure" })]]],
      mainPush: mainWith([["The root laws", "Red"]])
    })
    expect(onlyRow(crossFromPr.rows).standing).toBe("RedInherited")
  })

  it("a red run whose jobs were not read is introduced, naming the run", () => {
    const report = swept({
      heads: [SweepHead.make({ pull: pullOf({ number: 3 }), runs: [runOf({ id: 31, conclusion: "timed_out" })] })]
    })
    const row = onlyRow(report.rows)
    expect(row.standing).toBe("RedIntroduced")
    expect(row.introduced).toStrictEqual(["CI (run 31)"])
  })

  it("a cancelled hold run is cancelled and superseded, never red, and a later run of it speaks instead", () => {
    const cancelled = swept({
      heads: [
        SweepHead.make({
          pull: pullOf({ number: 4 }),
          runs: [runOf({ id: 40 }), holdRun({ id: 41, conclusion: "cancelled" })]
        })
      ]
    })
    const row = onlyRow(cancelled.rows)
    expect(row.standing).toBe("Cancelled")
    expect(row.cancelled).toStrictEqual(["Pull request hold"])
    expect(A.isReadonlyArrayEmpty(row.introduced)).toBe(true)
    const replaced = swept({
      heads: [
        SweepHead.make({
          pull: pullOf({ number: 5 }),
          runs: [
            runOf({ id: 50 }),
            holdRun({ id: 51, conclusion: "cancelled" }),
            holdRun({ id: 52, conclusion: "success" })
          ]
        })
      ]
    })
    const green = onlyRow(replaced.rows)
    expect(green.standing).toBe("Green")
    expect(green.superseded).toBe(1)
  })

  it("a conflict comes first, and the red under it is still named", () => {
    const report = swept({
      heads: [SweepHead.make({ pull: pullOf({ number: 6 }), runs: [runOf({ id: 61, conclusion: "failure" })] })],
      threads: [threadsOf({ number: 6, mergeable: "CONFLICTING" })]
    })
    const row = onlyRow(report.rows)
    expect(row.standing).toBe("Conflicting")
    expect(row.introduced).toStrictEqual(["CI (run 61)"])
    const line = A.get(sweepLines(report), 1)
    expect(O.exists(line, (said) => Str.includes("Conflicts with its base.")(said.text))).toBe(true)
  })

  it("open review threads hold a green pull request, a running one waits, and one with no run says so", () => {
    const report = swept({
      heads: [
        SweepHead.make({ pull: pullOf({ number: 7 }), runs: [runOf({ id: 71 })] }),
        SweepHead.make({ pull: pullOf({ number: 8 }), runs: [runOf({ id: 81 })] }),
        SweepHead.make({ pull: pullOf({ number: 9 }), runs: [runOf({ id: 91, running: true })] }),
        SweepHead.make({ pull: pullOf({ number: 10 }), runs: [] })
      ],
      threads: [
        threadsOf({ number: 7, unresolved: 2 }),
        threadsOf({ number: 8 }),
        threadsOf({ number: 9 }),
        threadsOf({ number: 10 })
      ]
    })
    expect(A.map(report.rows, (row) => row.standing)).toStrictEqual(["WaitingOnThreads", "Green", "Running", "NoRuns"])
  })

  it("lists the register's units past their lease, twice the sweep's interval", () => {
    const record = recordWith([
      unitOf({ id: "quiet", heard: "2026-12-10T11:00:00Z" }),
      unitOf({ id: "fresh", heard: "2026-12-10T11:30:01Z" })
    ])
    const report = swept({ heads: [], record })
    expect(A.map(report.stale, (stale) => stale.unit.id)).toStrictEqual(["quiet"])
    expect(A.map(report.stale, (stale) => DateTime.formatIso(stale.lapsedAt))).toStrictEqual([
      "2026-12-10T12:00:00.000Z"
    ])
  })

  it("names a pull request's owner from the register when its body has no footer", () => {
    const record = recordWith([unitOf({ id: "lane", heard: "2026-12-10T11:50:00Z", owns: "the fix in #12" })])
    const report = swept({
      heads: [SweepHead.make({ pull: pullOf({ number: 12 }), runs: [runOf({ id: 121 })] })],
      record
    })
    expect(ownerWords(onlyRow(report.rows).owner)).toBe("register unit lane")
  })

  it("counts the open pull requests per goal, from a title or a body", () => {
    expect(goalsNamed("Builds goals/orchestrate (goals/orchestrate/PLAN.md, goals/check-relevance)")).toStrictEqual([
      "orchestrate",
      "check-relevance"
    ])
    const report = swept({
      heads: [
        SweepHead.make({
          pull: pullOf({ number: 13, title: "feat: goals/orchestrate sweep" }),
          runs: [runOf({ id: 131 })]
        }),
        SweepHead.make({
          pull: pullOf({ number: 14, body: "Part of goals/orchestrate." }),
          runs: [runOf({ id: 141 })]
        }),
        SweepHead.make({ pull: pullOf({ number: 15 }), runs: [runOf({ id: 151 })] })
      ]
    })
    expect(A.map(report.goals, (goal) => [goal.goal, goal.pulls])).toStrictEqual([["orchestrate", [13, 14]]])
  })

  it("reads no job while main is green, and only red runs of ci.yml while it is red", () => {
    const heads = [
      SweepHead.make({
        pull: pullOf({ number: 16 }),
        runs: [runOf({ id: 161, conclusion: "failure" }), holdRun({ id: 162, conclusion: "failure" })]
      }),
      SweepHead.make({ pull: pullOf({ number: 17 }), runs: [runOf({ id: 171 })] })
    ]
    const green = mainWith([["Types", "Passed"]])
    expect(A.isReadonlyArrayEmpty(jobReadsOf({ heads, mainRed: mainRedJobs(green) }))).toBe(true)
    expect(jobReadsOf({ heads, mainRed: mainRedJobs(mainRedOnTypes) })).toStrictEqual([161])
    expect(HashSet.size(mainRedJobs(MainRun.cases.None.make({})))).toBe(0)
  })

  it.effect(
    "reports a failed jobs read and still compares the next red run with main",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const pulls = [pullOf({ number: 19 }), pullOf({ number: 20 }), pullOf({ number: 21 })]
      const built = yield* Layer.build(
        Layer.mergeAll(
          Layer.mock(SweepGitHub)({
            openPulls: Effect.succeed(pulls),
            pullThreads: Effect.succeed([]),
            headRuns: (head) =>
              Str.endsWith("19")(head)
                ? Effect.fail(RepoError.make({ path: "gh", message: "HTTP 502" }))
                : Effect.succeed([runOf({ id: Str.endsWith("20")(head) ? 201 : 211, conclusion: "failure" })]),
            runJobs: (id) =>
              id === 201
                ? Effect.fail(RepoError.make({ path: "gh", message: "HTTP 502" }))
                : Effect.succeed([jobOf({ name: "Types", conclusion: "failure" })])
          }),
          Layer.mock(MergeGitHub)({
            mainRun: Effect.succeed(mainRedOnTypes),
            nightRun: Effect.succeed(MainRun.cases.None.make({}))
          }),
          Layer.mock(RoleStore)({ read: Effect.succeed(RoleTip.make({ commit: O.none(), record: O.none() })) })
        )
      )
      const report = yield* orchestratorSweep().pipe(Effect.provideContext(built))
      expect(A.map(report.rows, (row) => row.standing)).toStrictEqual(["Incomplete", "RedIntroduced", "RedInherited"])
      expect(report.failedHeads).toStrictEqual([19])
      expect(report.unreadRuns).toBe(1)
      expect(A.some(sweepLines(report), (line) => Str.includes("run 201")(line.text))).toBe(true)
    })
  )

  it.effect(
    "reads the list, the threads, one run list per head and main's runs once each, and a red run's jobs at most once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      yield* now.pipe(DateTime.toEpochMillis, TestClock.setTime)
      const calls = yield* Ref.make(A.empty<string>())
      const said = (call: string) => Ref.update(calls, A.append(call))
      const red = pullOf({ number: 20, body: "goals/orchestrate" })
      const waiting = pullOf({ number: 21 })
      const pulls = [red, waiting]
      const openPulls: SweepGitHubShape["openPulls"] = said("openPulls").pipe(Effect.as(pulls))
      const pullThreads: SweepGitHubShape["pullThreads"] = said("pullThreads").pipe(
        Effect.as([threadsOf({ number: 20 }), threadsOf({ number: 21, unresolved: 1 })])
      )
      const headRuns: SweepGitHubShape["headRuns"] = (head) =>
        said(`headRuns ${head}`).pipe(
          Effect.as(Str.endsWith("20")(head) ? [runOf({ id: 201, conclusion: "failure" })] : [runOf({ id: 211 })])
        )
      const runJobs: SweepGitHubShape["runJobs"] = (runId) =>
        said(`runJobs ${runId}`).pipe(Effect.as([jobOf({ name: "Types", conclusion: "failure" })]))
      const mainRun: MergeGitHubShape["mainRun"] = said("mainRun").pipe(Effect.as(mainRedOnTypes))
      const nightRun: MergeGitHubShape["nightRun"] = said("nightRun").pipe(Effect.as(MainRun.cases.None.make({})))
      const read: RoleStoreShape["read"] = Effect.succeed(
        RoleTip.make({ commit: O.none(), record: O.some(recordWith([])) })
      )
      const fakes = Layer.mergeAll(
        Layer.succeed(SweepGitHub, SweepGitHub.of({ openPulls, pullThreads, headRuns, runJobs })),
        Layer.mock(MergeGitHub)({ mainRun, nightRun }),
        Layer.mock(RoleStore)({ read })
      )
      const built = yield* Layer.build(fakes)
      const report = yield* orchestratorSweep().pipe(Effect.provideContext(built))
      expect(A.map(report.rows, (row) => row.standing)).toStrictEqual(["RedInherited", "WaitingOnThreads"])
      expect(A.map(report.goals, (goal) => goal.goal)).toStrictEqual(["orchestrate"])
      const made = yield* Ref.get(calls)
      expect(made).toStrictEqual([
        "openPulls",
        "pullThreads",
        `headRuns ${red.head.sha}`,
        `headRuns ${waiting.head.sha}`,
        "mainRun",
        "nightRun",
        "runJobs 201"
      ])
    }, Effect.scoped)
  )
})
