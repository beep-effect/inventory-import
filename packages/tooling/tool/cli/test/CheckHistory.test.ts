/**
 * `check history` (`CheckHistory.schema.ts`, `CheckHistory.command.ts`) over records written for the test: the table
 * prints the newest runs first with wall time, CPU, peak memory, tasks replayed, widths and how each ended, says "not
 * measured" in words with the reason, tells a run that goes from one cut off by its pid and its start time, filters by
 * kind, worktree, label and time, hides a push's steps unless asked, summarizes by kind and label with medians, prints
 * JSON lines that decode, counts the lines it cannot read, and says how many paths a run's change covered, whether they
 * were documents only, and each path of one run.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { Repo } from "../src/Repo.service.ts"
import { checkHistory } from "../src/commands/Check/CheckHistory.command.ts"
import {
  coveredLines,
  historySummary,
  historyTable,
  overlapOf,
  pathsText,
  selectRuns,
  wallOf
} from "../src/commands/Check/CheckHistory.schema.ts"
import {
  CheckRecordLine,
  CheckRecordText,
  CpuUsage,
  HistoryFilter,
  HistoryRun,
  HostSpan,
  MemoryUsage,
  RecordId,
  RecordWidth,
  RunOutcome,
  RunSubject,
  TurboCounts,
  TurboNote,
  coveredPathsOf,
  historyRuns,
  recordWidthOf
} from "../src/commands/Check/CheckRecord.schema.ts"
import { CheckRecorder } from "../src/commands/Check/CheckRecorder.service.ts"
import { Width } from "../src/commands/Check/HostBudget.schema.ts"
import { ProcessMeter } from "../src/commands/Check/ProcessMeter.service.ts"
import { ProcessTable } from "../src/commands/Check/ProcessTable.service.ts"
import { consoleMark, linesSince } from "./support/console.ts"
import { procFiles, writeProc } from "./support/proc.ts"
import { inTree } from "./support/tree.ts"

/** A time a test names, in minutes after a fixed start. */
const at = (minutes: number) => DateTime.makeUnsafe(Date.UTC(2026, 11, 5, 2, 0) + minutes * 60_000)

/** A `Started` line of a test's run. */
const startedLine = (run: {
  readonly id: string
  readonly minute: number
  readonly subject?: RunSubject
  readonly pid?: number
  readonly startTicks?: number
  readonly worktree?: string
  readonly label?: string
}) =>
  CheckRecordLine.cases.Started.make({
    v: 1,
    id: RecordId.make(run.id),
    pid: run.pid ?? 100,
    startTicks: O.fromUndefinedOr(run.startTicks),
    host: "test",
    ci: false,
    label: O.fromUndefinedOr(run.label),
    subject: run.subject ?? RunSubject.cases.Tier.make({ tier: "loop" }),
    worktree: run.worktree ?? "/w/baseline-1",
    commit: O.some("6648fd245aa"),
    args: [],
    at: at(run.minute),
    beside: 0,
    load: O.none()
  })

/** A measured memory reading of a test's run. */
const measured = (gib: { readonly anon: number; readonly resident: number }) =>
  MemoryUsage.cases.Measured.make({
    peakAnon: ByteSize.mebibytes(Math.round(gib.anon * 1024)),
    peakResident: ByteSize.mebibytes(Math.round(gib.resident * 1024)),
    largestProcess: ByteSize.gibibytes(1),
    processesMost: 63,
    threadsMost: 400,
    samples: 160,
    every: Duration.seconds(2),
    leftRunning: 0,
    heaviest: []
  })

/** A turbo run's note: four tasks at once from the caller, four vitest workers from the environment. */
const note = TurboNote.make({
  words: ["check"],
  turbo: O.some(
    RecordWidth.make({
      text: "4",
      count: O.some(4),
      source: "Caller",
      variable: O.none(),
      runs: O.none(),
      lanes: O.none(),
      threads: O.none()
    })
  ),
  vitest: O.some(
    RecordWidth.make({
      text: "4",
      count: O.some(4),
      source: "Environment",
      variable: O.some("VITEST_MAX_WORKERS"),
      runs: O.none(),
      lanes: O.none(),
      threads: O.none()
    })
  ),
  runs: O.some(1),
  counts: O.some(TurboCounts.make({ attempted: 795, cached: 311, failed: 0 }))
})

/** An `Ended` line of a test's run. */
const endedLine = (run: {
  readonly id: string
  readonly minute: number
  readonly outcome?: RunOutcome
  readonly cpuSeconds?: number
  readonly memory?: MemoryUsage
  readonly turbo?: ReadonlyArray<TurboNote>
  readonly covered?: ReadonlyArray<string>
}) =>
  CheckRecordLine.cases.Ended.make({
    v: 1,
    id: RecordId.make(run.id),
    at: at(run.minute),
    outcome: run.outcome ?? RunOutcome.cases.Passed.make({}),
    cpu:
      run.cpuSeconds === undefined
        ? CpuUsage.cases.NotMeasured.make({ reason: "there is no /proc on this host" })
        : CpuUsage.cases.Measured.make({ time: Duration.seconds(run.cpuSeconds) }),
    memory: run.memory ?? MemoryUsage.cases.NotMeasured.make({ reason: "there is no /proc on this host" }),
    host: O.some(
      HostSpan.make({
        leastAvailable: ByteSize.gibibytes(61),
        mostSwapUsed: ByteSize.gibibytes(0),
        mostMemoryPressure10: O.none()
      })
    ),
    besideMost: 1,
    turbo: run.turbo ?? [note],
    covered: O.map(O.fromUndefinedOr(run.covered), coveredPathsOf)
  })

/** The fields of a filter of everything, the newest twenty, steps hidden; a test changes what it tests. */
const everyField = {
  last: 20,
  since: O.none(),
  kind: O.none(),
  worktree: O.none(),
  label: O.none(),
  steps: false
}
/** A filter of everything, the newest twenty, steps hidden. */
const everything = HistoryFilter.make(everyField)

/** Lines in which nothing is going: every run without an end is cut off. */
const runsOf = (lines: ReadonlyArray<CheckRecordLine>) => historyRuns({ lines, alive: () => false })

/** A push and its two steps, and a check that went during the push. */
const pushLines: ReadonlyArray<CheckRecordLine> = [
  startedLine({
    id: "push-1",
    minute: 0,
    subject: RunSubject.cases.Push.make({ via: "Preflight", destination: "goal/x", head: "aa", base: "bb" })
  }),
  startedLine({
    id: "step-1",
    minute: 1,
    subject: RunSubject.cases.PushStep.make({
      push: RecordId.make("push-1"),
      step: "laws",
      index: 1,
      of: 2,
      checkout: "Merge"
    })
  }),
  endedLine({ id: "step-1", minute: 10, cpuSeconds: 100 }),
  startedLine({
    id: "step-2",
    minute: 10,
    subject: RunSubject.cases.PushStep.make({
      push: RecordId.make("push-1"),
      step: "packages",
      index: 2,
      of: 2,
      checkout: "Merge"
    })
  }),
  endedLine({ id: "step-2", minute: 29, cpuSeconds: 200 }),
  endedLine({ id: "push-1", minute: 30, cpuSeconds: 21_300 }),
  startedLine({ id: "check-1", minute: 20, worktree: "/w/check-footprint" }),
  endedLine({ id: "check-1", minute: 25, cpuSeconds: 1840, memory: measured({ anon: 9.4, resident: 14.1 }) })
]

describe("check history's table", () => {
  it("prints the newest run first with its wall time, CPU, peak, tasks replayed, widths and how it ended", () => {
    const runs = runsOf([
      startedLine({ id: "a-1", minute: 0 }),
      endedLine({ id: "a-1", minute: 5, cpuSeconds: 1840, memory: measured({ anon: 9.4, resident: 14.1 }) }),
      startedLine({ id: "b-1", minute: 10, subject: RunSubject.cases.Changed.make({ base: O.none() }) }),
      endedLine({
        id: "b-1",
        minute: 12,
        cpuSeconds: 8.44,
        outcome: RunOutcome.cases.Failed.make({ code: 1 }),
        memory: measured({ anon: 2, resident: 3 })
      })
    ])
    const lines = historyTable({
      runs: selectRuns(runs, everything),
      all: runs,
      now: at(60),
      zone: DateTime.zoneMakeOffset(0)
    })
    expect(lines[0]).toMatch(
      /^Started +Run +Worktree +Commit +Paths +Wall +CPU +Peak private \/ resident +Tasks \(replayed\)/
    )
    expect(lines[1]).toMatch(
      /^2026-12-05 02:10 +check changed +baseline-1 +6648fd24 +- +2m +8\.4 s +2 GiB \/ 3 GiB +795 \(311\)/
    )
    expect(lines[1]).toMatch(
      /turbo 4 \(--concurrency\), vitest 4 \(VITEST_MAX_WORKERS\) +1 +0 +61 GiB +failed, exit 1$/
    )
    expect(lines[2]).toMatch(
      /^2026-12-05 02:00 +check \(loop\) +baseline-1 +6648fd24 +- +5m +1,840 s +9\.4 GiB \/ 14\.1 GiB/
    )
    expect(lines[2]).toMatch(/passed$/)
    expect(lines).toHaveLength(3)
  })

  it("says a ceiling as a maximum, and a run alone whose part its own turbo runs split as such", () => {
    const noted = (widths: { readonly turbo: Width; readonly vitest: Width }) =>
      TurboNote.make({
        words: ["check"],
        turbo: O.some(recordWidthOf(widths.turbo)),
        vitest: O.some(recordWidthOf(widths.vitest)),
        runs: O.none(),
        counts: O.none()
      })
    const runs = runsOf([
      startedLine({ id: "a-1", minute: 0 }),
      endedLine({
        id: "a-1",
        minute: 5,
        turbo: [
          noted({
            turbo: Width.cases.Ceiling.make({ variable: "BEEP_TURBO_CEILING", count: 10 }),
            vitest: Width.cases.Ceiling.make({ variable: "BEEP_VITEST_CEILING", count: 1 })
          })
        ]
      }),
      startedLine({ id: "b-1", minute: 10 }),
      endedLine({
        id: "b-1",
        minute: 15,
        turbo: [
          noted({
            turbo: Width.cases.Shared.make({ count: 3, runs: 1, lanes: 2 }),
            vitest: Width.cases.Shared.make({ count: 2, runs: 3 })
          })
        ]
      })
    ])
    const table = A.join(historyTable({ runs, all: runs, now: at(60), zone: DateTime.zoneMakeOffset(0) }), "\n")
    expect(table).toMatch(/turbo 3 \(alone on the host, split between 2 turbo runs\), vitest 2 \(shared by 3\) /)
    expect(table).toMatch(/turbo at most 10 \(BEEP_TURBO_CEILING\), vitest at most 1 \(BEEP_VITEST_CEILING\) /)
  })

  it("says not measured in words, never a zero, and gives the reason under the table", () => {
    const runs = runsOf([startedLine({ id: "a-1", minute: 0 }), endedLine({ id: "a-1", minute: 5 })])
    const lines = historyTable({ runs, all: runs, now: at(60), zone: DateTime.zoneMakeOffset(0) })
    expect(lines[1]).toMatch(/5m +not measured +not measured +795 \(311\)/)
    expect(A.drop(lines, 2)).toEqual([
      "Not measured, CPU: there is no /proc on this host (1 run).",
      "Not measured, memory: there is no /proc on this host (1 run)."
    ])
  })

  it("shows a run with no end as going or unended, as the reader of live processes answers for its pid and start", () => {
    const lines = [
      startedLine({ id: "a-1", minute: 0, pid: 41233, startTicks: 900 }),
      startedLine({ id: "b-1", minute: 1, pid: 39911, startTicks: 500 })
    ]
    const runs = historyRuns({
      lines,
      alive: (process) => process.pid === 41233 && O.contains(process.startTicks, 900)
    })
    expect(A.map(runs, HistoryRun.guards.Going)).toEqual([true, false])
    expect(A.map(runs, HistoryRun.guards.Unended)).toEqual([false, true])
    const table = historyTable({
      runs: selectRuns(runs, everything),
      all: runs,
      now: at(60),
      zone: DateTime.zoneMakeOffset(0)
    })
    expect(table[1]).toMatch(/unended: pid 39911 is gone$/)
    expect(table[2]).toMatch(/ - +- +- +- +- +0 +1 +- +going \(pid 41233\)$/)
  })

  it("counts the other recorded runs that overlapped a run, and not a push's own steps", () => {
    const runs = runsOf(pushLines)
    const push = A.findFirst(runs, (run) => run.started.id === "push-1")
    const step = A.findFirst(runs, (run) => run.started.id === "step-1")
    expect(O.map(push, (run) => overlapOf({ run, all: runs, now: at(60) }))).toEqual(O.some(1))
    expect(O.map(step, (run) => overlapOf({ run, all: runs, now: at(60) }))).toEqual(O.some(0))
    expect(O.flatMap(push, wallOf)).toEqual(O.some(Duration.minutes(30)))
  })
})

describe("the paths a run covered, in history", () => {
  const changed = (run: { readonly id: string; readonly covered?: ReadonlyArray<string> }) => [
    startedLine({ id: run.id, minute: 0, subject: RunSubject.cases.Changed.make({ base: O.none() }) }),
    endedLine({ id: run.id, minute: 1, ...(run.covered === undefined ? {} : { covered: run.covered }) })
  ]
  const many = A.makeBy(150, (index) => `docs/page-${Str.padStart(3, "0")(`${index}`)}.md`)
  const runs = runsOf([
    ...changed({ id: "docs-1", covered: ["goals/x/PLAN.md", "docs/index.md"] }),
    ...changed({ id: "code-1", covered: ["docs/index.md", "packages/a/src/x.ts", "README.md"] }),
    ...changed({ id: "wide-1", covered: many }),
    ...changed({ id: "none-1", covered: [] }),
    ...changed({ id: "tree-1" }),
    startedLine({ id: "cut-1", minute: 2, subject: RunSubject.cases.Changed.make({ base: O.none() }) })
  ])
  const byId = (id: string) => A.findFirst(runs, (run) => run.started.id === id).pipe(O.getOrThrow)

  it("counts the paths, says documents only by the profile's rule, and says how many a wide change kept", () => {
    expect(A.map(runs, pathsText)).toEqual(["2, documents only", "3", "150, 100 kept", "0", "-", "-"])
  })

  it("prints the column in the table, in the run's row", () => {
    const lines = historyTable({ runs: [byId("docs-1")], all: runs, now: at(60), zone: DateTime.zoneMakeOffset(0) })
    expect(lines[0]).toMatch(/ Commit +Paths +Wall /)
    expect(lines[1]).toMatch(/ 6648fd24 +2, documents only +1m /)
  })

  it("lists one run's paths, then the rest it did not keep, or says why it has none", () => {
    expect(coveredLines(byId("code-1"))).toEqual(["README.md", "docs/index.md", "packages/a/src/x.ts"])
    const wide = coveredLines(byId("wide-1"))
    expect(wide).toHaveLength(101)
    expect(A.last(wide)).toEqual(O.some("and 50 more paths the record did not keep, of 150."))
    expect(coveredLines(byId("none-1"))).toEqual(["Run none-1 covered a change of no paths."])
    expect(coveredLines(byId("tree-1"))).toEqual([
      "Run tree-1 kept no paths: it ran over the whole tree, ended before it read its change, or was recorded before runs kept them."
    ])
    expect(coveredLines(byId("cut-1"))).toEqual(["Run cut-1 has no end, so it kept no paths."])
  })
})

describe("check history's filter", () => {
  /** The ids of the runs a filter selects from the push's lines, in order. */
  const selected = (filter: Partial<HistoryFilter.Encoded>) =>
    A.map(
      selectRuns(runsOf(pushLines), HistoryFilter.make({ ...everyField, ...decodedFilter(filter) })),
      (run) => run.started.id
    )

  /** The decoded form of the fields a test overrides. */
  const decodedFilter = (filter: Partial<HistoryFilter.Encoded>) => ({
    ...(filter.last === undefined ? {} : { last: filter.last }),
    ...(filter.kind === undefined ? {} : { kind: O.some(filter.kind) }),
    ...(filter.worktree === undefined ? {} : { worktree: O.some(filter.worktree) }),
    ...(filter.label === undefined ? {} : { label: O.some(filter.label) }),
    ...(filter.steps === undefined ? {} : { steps: filter.steps })
  })

  it("hides a push's steps unless asked, then prints each under its push in order", () => {
    expect(selected({})).toEqual(["check-1", "push-1"])
    expect(selected({ steps: true })).toEqual(["check-1", "push-1", "step-1", "step-2"])
    expect(selected({ kind: "PushStep" })).toEqual(["step-2", "step-1"])
    const table = historyTable({
      runs: selectRuns(runsOf(pushLines), HistoryFilter.make(Struct.assign(everything, { steps: true }))),
      all: runsOf(pushLines),
      now: at(60),
      zone: DateTime.zoneMakeOffset(0)
    })
    expect(table[3]).toMatch(/^2026-12-05 02:01 +  step 1\/2 laws /)
  })

  it("filters by kind, worktree, label, time and count", () => {
    expect(selected({ kind: "Push" })).toEqual(["push-1"])
    expect(selected({ worktree: "/w/check-footprint" })).toEqual(["check-1"])
    expect(selected({ last: 1 })).toEqual(["check-1"])
    expect(selected({ label: "baseline-2026-12-05" })).toEqual([])
    const since = HistoryFilter.make(Struct.assign(everything, { since: O.some(at(15)) }))
    expect(A.map(selectRuns(runsOf(pushLines), since), (run) => run.started.id)).toEqual(["check-1"])
  })

  it("tells the root's test, lint and build apart, by what each ran and by the kind Root", () => {
    const lines = A.flatMap(
      [
        { id: "test-1", minute: 0, run: "tests" as const },
        { id: "lint-1", minute: 10, run: "lint" as const },
        { id: "build-1", minute: 20, run: "build" as const }
      ],
      ({ id, minute, run }) => [
        startedLine({ id, minute, subject: RunSubject.cases.Root.make({ run }) }),
        endedLine({ id, minute: minute + 5 })
      ]
    )
    const runs = runsOf([...lines, ...pushLines])
    const root = selectRuns(runs, HistoryFilter.make(Struct.assign(everything, { kind: O.some("Root" as const) })))
    expect(A.map(root, (run) => run.started.id)).toEqual(["build-1", "lint-1", "test-1"])
    const table = historyTable({ runs: root, all: runs, now: at(60), zone: DateTime.zoneMakeOffset(0) })
    expect(table[1]).toMatch(/^2026-12-05 02:20 +check build /)
    expect(table[2]).toMatch(/^2026-12-05 02:10 +check lint /)
    expect(table[3]).toMatch(/^2026-12-05 02:00 +check tests /)
  })
})

describe("check history's summary", () => {
  it("gives the runs, the median and range of wall and CPU, and the median and most private peak by kind and label", () => {
    const lines = A.flatMap([5, 7, 6, 10], (minutes, index) => [
      startedLine({ id: `w-${index}`, minute: index * 20, label: "baseline-2026-12-05" }),
      endedLine({
        id: `w-${index}`,
        minute: index * 20 + minutes,
        cpuSeconds: minutes * 100,
        memory: measured({ anon: minutes, resident: minutes * 2 })
      })
    ])
    const summary = historySummary(runsOf(lines))
    expect(summary[0]).toMatch(/^Run +Label +Runs +Wall median \(range\) +CPU median \(range\)/)
    expect(summary[1]).toMatch(
      /^check \(loop\) +baseline-2026-12-05 +4 +6m 30s \(5m to 10m\) +650 s \(500 s to 1,000 s\) +6\.5 GiB \(most 10 GiB\) +61 GiB$/
    )
    const odd = historySummary(runsOf(A.take(lines, 6)))
    expect(odd[1]).toMatch(/ 3 +6m \(5m to 7m\) +600 s/)
  })

  it("takes only the runs that passed into its medians and counts the others beside the runs", () => {
    const outcomes: ReadonlyArray<readonly [number, RunOutcome]> = [
      [5, RunOutcome.cases.Passed.make({})],
      [7, RunOutcome.cases.Passed.make({})],
      [1, RunOutcome.cases.Failed.make({ code: 3 })],
      [1, RunOutcome.cases.Interrupted.make({})],
      [2, RunOutcome.cases.Interrupted.make({})]
    ]
    const lines = A.flatMap(outcomes, ([minutes, outcome], index) => [
      startedLine({ id: `m-${index}`, minute: index * 20 }),
      endedLine({
        id: `m-${index}`,
        minute: index * 20 + minutes,
        outcome,
        cpuSeconds: minutes * 100,
        memory: measured({ anon: minutes, resident: minutes })
      })
    ])
    const summary = historySummary(runsOf(lines))
    expect(summary[1]).toMatch(
      /^check \(loop\) +- +5 \(1 failed, 2 interrupted\) +6m \(5m to 7m\) +600 s \(500 s to 700 s\) +6 GiB \(most 7 GiB\) +61 GiB$/
    )
  })
})

describe("the history command", () => {
  /** The fixture /proc's recording process, which lives, with its start time. */
  const livePid = 4242
  const liveStart = 777

  it.effect(
    "tells going from unended through the process table, counts unread lines and prints JSON that decodes",
    () =>
      inTree(
        {},
        Effect.gen(function* () {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          const folder = repo.join(repo.root, ".records")
          const procRoot = repo.join(repo.root, ".proc")
          yield* writeProc({
            root: procRoot,
            files: procFiles({ processes: [{ pid: livePid, name: "bun", ppid: 1, start: liveStart }] })
          })
          const written = yield* Effect.forEach(
            [
              startedLine({ id: "a-1", minute: 0, pid: livePid, startTicks: liveStart }),
              startedLine({ id: "b-1", minute: 1, pid: livePid, startTicks: 12 }),
              startedLine({ id: "c-1", minute: 2, pid: 9999, startTicks: 1 }),
              endedLine({ id: "c-1", minute: 3, cpuSeconds: 4, covered: ["packages/a/src/x.ts", "docs/index.md"] })
            ],
            (line) => CheckRecordText.encodeEffect(line),
            { concurrency: 1 }
          )
          const broken = '{"_tag":"Started","v":1'
          const later = pipe(written[0] ?? "", Str.replace('"v":1', '"v":2'))
          yield* fs.makeDirectory(folder, { recursive: true })
          yield* fs.writeFileString(repo.join(folder, "test.ndjson"), `${A.join([...written, broken, later], "\n")}\n`)
          const built = yield* CheckRecorder.layerAt({ folder, host: "test" }).pipe(
            Layer.provideMerge(
              Layer.mergeAll(ProcessMeter.layerNone, ProcessTable.layerAt({ procRoot, self: livePid }))
            ),
            Layer.build
          )
          const flags = {
            last: O.none<number>(),
            since: O.none<Date>(),
            kind: O.none(),
            worktree: O.none<string>(),
            label: O.none<string>(),
            steps: false,
            summary: false,
            json: false,
            paths: O.none<string>()
          }
          const mark = yield* consoleMark
          yield* checkHistory(flags).pipe(Effect.provideContext(built))
          const [table] = yield* linesSince(mark)
          const text = A.map(table, String)
          expect(text[1]).toMatch(/passed$/)
          expect(text[2]).toMatch(/unended: pid 4242 is gone$/)
          expect(text[3]).toMatch(/going \(pid 4242\)$/)
          expect(A.last(text)).toEqual(
            O.some(
              `3 of 3 runs shown, from ${repo.join(folder, "test.ndjson")}; 2 lines could not be read and were passed over.`
            )
          )
          const jsonMark = yield* consoleMark
          yield* checkHistory({ ...flags, json: true }).pipe(Effect.provideContext(built))
          const [json] = yield* linesSince(jsonMark)
          const decoded = yield* Effect.forEach(json, (line) => HistoryRun.FromJson.decodeUnknownEffect(line), {
            concurrency: 1
          })
          const caseOf = HistoryRun.match({
            Finished: () => "Finished",
            Going: () => "Going",
            Unended: () => "Unended"
          })
          expect(A.map(decoded, (run) => [caseOf(run), run.started.id])).toEqual([
            ["Finished", "c-1"],
            ["Unended", "b-1"],
            ["Going", "a-1"]
          ])
          const pathsMark = yield* consoleMark
          yield* checkHistory({ ...flags, paths: O.some("c-1") }).pipe(Effect.provideContext(built))
          const [paths] = yield* linesSince(pathsMark)
          expect(A.map(paths, String)).toEqual(["docs/index.md", "packages/a/src/x.ts"])
          const unknown = yield* Effect.flip(
            checkHistory({ ...flags, paths: O.some("z-9") }).pipe(Effect.provideContext(built))
          )
          expect(unknown.message).toMatch(/^No recorded run has the id z-9/)
        })
      )
  )
})
