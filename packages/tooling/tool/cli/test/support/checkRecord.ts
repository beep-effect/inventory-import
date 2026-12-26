/**
 * What the tests of the check record share: an instant a test names in minutes, and a run's `Started` and `Ended`
 * lines with the fields a test does not name filled the same way each time.
 *
 * @packageDocumentation
 */

import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as O from "effect/Option"

import {
  CheckRecordLine,
  CpuUsage,
  HostSpan,
  MemoryUsage,
  RecordId,
  RecordWidth,
  RunOutcome,
  RunSubject,
  TurboCounts,
  TurboNote,
  coveredPathsOf
} from "../../src/commands/Check/CheckRecord.schema.ts"

/** A time a test names, in minutes after a fixed start. */
export const at = (minutes: number) => DateTime.makeUnsafe(Date.UTC(2026, 11, 5, 2, 0) + minutes * 60_000)

/** A `Started` line of a test's run. */
export const startedLine = (run: {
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

/** The memory of a run that held `gib` GiB of its own at its most. */
export const heldMemory = (gib: number) =>
  MemoryUsage.cases.Measured.make({
    peakAnon: ByteSize.gibibytes(gib),
    peakResident: ByteSize.gibibytes(gib + 1),
    largestProcess: ByteSize.gibibytes(1),
    processesMost: 1,
    threadsMost: 1,
    samples: 5,
    every: Duration.seconds(2),
    leftRunning: 0,
    heaviest: []
  })

/** A turbo run's note: four tasks at once from the caller, four vitest workers from the environment. */
export const note = TurboNote.make({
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
export const endedLine = (run: {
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
