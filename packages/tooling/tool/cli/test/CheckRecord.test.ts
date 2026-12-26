/**
 * The check records (`CheckRecord.schema.ts`): a width is kept in a record's own frozen shape, so a line written today
 * still decodes after the widths' schema gains cases and keys; a broken or newer line is passed over, never a failure;
 * a run with no last line is going only while a process with its pid and its start time lives; and the paths a run
 * covered are kept to a bound and counted, a line written before them reading as one that kept none.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { baselineWords } from "../src/commands/Check/CheckBaseline.schema.ts"
import type { RecordingProcess } from "../src/commands/Check/CheckRecord.schema.ts"
import {
  CheckRecordLine,
  CheckRecordText,
  CoveredPaths,
  CpuUsage,
  MemoryUsage,
  RecordId,
  RecordWidth,
  RunOutcome,
  RunSubject,
  TurboCounts,
  TurboNote,
  coveredPathsKept,
  coveredPathsOf,
  expectedPeakKib,
  historyRuns,
  recordWidthOf,
  runSentence
} from "../src/commands/Check/CheckRecord.schema.ts"
import { Width, unmeasuredPeakKib } from "../src/commands/Check/HostBudget.schema.ts"
import { endedLine, heldMemory, startedLine } from "./support/checkRecord.ts"
import { json } from "./support/tree.ts"

/** A run's id. */
const idOf = (text: string) => RecordId.make(text)

/** A Started line of the run `id`, written by `pid` started at `startTicks`. */
const startedOf = (input: { readonly id: string; readonly pid: number; readonly startTicks: O.Option<number> }) =>
  CheckRecordLine.cases.Started.make({
    v: 1,
    id: idOf(input.id),
    pid: input.pid,
    startTicks: input.startTicks,
    host: "test",
    ci: false,
    label: O.none(),
    subject: RunSubject.cases.Tier.make({ tier: "loop" }),
    worktree: "/w",
    commit: O.some("6648fd24"),
    args: [],
    at: DateTime.makeUnsafe(1_796_000_000_000),
    beside: 0,
    load: O.none()
  })

/** The Ended line of the run `id`. */
const endedOf = (id: string) =>
  CheckRecordLine.cases.Ended.make({
    v: 1,
    id: idOf(id),
    at: DateTime.makeUnsafe(1_796_000_060_000),
    outcome: RunOutcome.cases.Passed.make({}),
    cpu: CpuUsage.cases.NotMeasured.make({ reason: "not measured in a test" }),
    memory: MemoryUsage.cases.NotMeasured.make({ reason: "not measured in a test" }),
    host: O.none(),
    besideMost: 0,
    turbo: []
  })

describe("a width in a record", () => {
  it("keeps the text, the count, the source's name and what the source adds", () => {
    expect(
      Struct.assign(recordWidthOf(Width.cases.Environment.make({ variable: "TURBO_CONCURRENCY", text: "50%" })), {})
    ).toEqual({
      text: "50%",
      count: O.none(),
      source: "Environment",
      variable: O.some("TURBO_CONCURRENCY"),
      runs: O.none(),
      lanes: O.none(),
      threads: O.none()
    })
    expect(Struct.assign(recordWidthOf(Width.cases.Shared.make({ count: 2, runs: 4 })), {})).toEqual({
      text: "2",
      count: O.some(2),
      source: "Shared",
      variable: O.none(),
      runs: O.some(4),
      lanes: O.none(),
      threads: O.none()
    })
  })

  it("decodes a line written today after the widths gain a case and keys this reader does not know", () => {
    // The line as written today, then the keys a later step adds: a width's source and keys this reader does not know,
    // and a key of the line itself.
    const note = TurboNote.make({
      words: ["check", "lint"],
      turbo: O.some(
        RecordWidth.make({
          text: "3",
          count: O.some(3),
          source: "Lanes",
          variable: O.none(),
          runs: O.none(),
          lanes: O.some(2),
          threads: O.some(4)
        })
      ),
      vitest: O.none(),
      runs: O.some(2),
      counts: O.some(TurboCounts.make({ attempted: 795, cached: 311, failed: 0 }))
    })
    const written = Result.getOrThrow(
      S.encodeResult(CheckRecordLine.cases.Ended)(
        CheckRecordLine.cases.Ended.make({ ...endedOf("mabc123-xyz"), turbo: [note] })
      )
    )
    const line = json({
      ...written,
      turbo: A.map(written.turbo, (kept) => ({
        ...kept,
        turbo: { ...kept.turbo, perLane: "a later key" }
      })),
      laterKey: { anything: true }
    })
    const decoded = CheckRecordText.decodeUnknownOption(line)
    expect(O.map(decoded, CheckRecordLine.guards.Ended)).toEqual(O.some(true))
    const width = decoded.pipe(
      O.filter(CheckRecordLine.guards.Ended),
      O.flatMap((ended) => O.flatMap(A.head(ended.turbo), (note) => note.turbo))
    )
    expect(O.map(width, (kept) => [kept.source, kept.lanes, kept.threads])).toEqual(
      O.some(["Lanes", O.some(2), O.some(4)])
    )
  })

  it("decodes an Ended line exactly as this version writes it, kept as text so a later schema must still read it", () => {
    // Written by this version of the recorder (one heaviest program kept), widths with and without their count, one from
    // a source this reader does not know. This text is never regenerated: a change that cannot read it breaks history.
    const line =
      '{"_tag":"Ended","v":1,"id":"mx8xmf5y-mbs6hz","at":1796385849063,"outcome":{"_tag":"Passed"},' +
      '"cpu":{"_tag":"Measured","time":1674340},"memory":{"_tag":"Measured","peakAnon":7100649472,' +
      '"peakResident":7489581056,"largestProcess":5289238528,"processesMost":22,"threadsMost":576,"samples":110,' +
      '"every":2000,"leftRunning":0,"heaviest":[{"program":"tsrs","processesMost":1,"largestProcess":5289238528,' +
      '"threadsMost":134}]},"host":{"leastAvailable":87463964672,"mostSwapUsed":17902256128,' +
      '"mostMemoryPressure10":0},"besideMost":0,"turbo":[{"words":["check","lint"],' +
      '"turbo":{"text":"4","count":4,"source":"Caller"},' +
      '"vitest":{"text":"auto","source":"SomethingLater"},"runs":1,"counts":{"attempted":474,"cached":0,"failed":0}}]}'
    const decoded = O.filter(CheckRecordText.decodeUnknownOption(line), CheckRecordLine.guards.Ended)
    const note = O.flatMap(decoded, (ended) => A.head(ended.turbo))
    expect(O.map(decoded, (ended) => ended.id)).toEqual(O.some("mx8xmf5y-mbs6hz"))
    expect(O.map(note, (kept) => O.map(kept.turbo, (width) => [width.text, width.count, width.source]))).toEqual(
      O.some(O.some(["4", O.some(4), "Caller"]))
    )
    expect(O.map(note, (kept) => O.map(kept.vitest, (width) => [width.text, width.count, width.source]))).toEqual(
      O.some(O.some(["auto", O.none(), "SomethingLater"]))
    )
  })

  it("decodes two lines the recorder wrote on the workstation before ceilings and lanes came", () => {
    // Two real lines of one run, copied from a host's records file as they were written but for the host's name and
    // the worktree's folder: a Started line and its Ended line, whose turbo run was shared by two runs. This text is
    // never regenerated.
    const started =
      '{"_tag":"Started","v":1,"id":"mx9dej6l-y5on0u","pid":2233492,"startTicks":13840266,"host":"workstati' +
      'on","ci":false,"subject":{"_tag":"Changed"},"worktree":"/work/inventory-import/.claude/worktrees/lan' +
      'e","commit":"c2d31bb46dff2909bc9c13d157f240ddbcf22d65","arg' +
      's":[],"at":1796412135837,"beside":1,"load":{"cpus":48,"memory":134351122432,"available":80829763584,' +
      '"swapUsed":18924531712,"load1":27.37,"memoryPressure10":0.02}}'
    const ended =
      '{"_tag":"Ended","v":1,"id":"mx9dej6l-y5on0u","at":1796412505251,"outcome":{"_tag":"Passed"},"cpu":{"' +
      '_tag":"Measured","time":1757640},"memory":{"_tag":"Measured","peakAnon":7470043136,"peakResident":78' +
      '63484416,"largestProcess":4776935424,"processesMost":18,"threadsMost":555,"samples":184,"every":2000' +
      ',"leftRunning":0,"heaviest":[{"program":"bun beep-cli","processesMost":3,"largestProcess":4776935424' +
      ',"threadsMost":33},{"program":"tsrs","processesMost":1,"largestProcess":4496125952,"threadsMost":132' +
      '},{"program":"tsc","processesMost":1,"largestProcess":3190566912,"threadsMost":210},{"program":"tsgo' +
      'lint","processesMost":1,"largestProcess":1681940480,"threadsMost":83},{"program":"bash","processesMo' +
      'st":1,"largestProcess":1197203456,"threadsMost":38},{"program":"node oxlint","processesMost":1,"larg' +
      'estProcess":670425088,"threadsMost":108},{"program":"turbo","processesMost":1,"largestProcess":66312' +
      '6016,"threadsMost":108},{"program":"node suppress-warnings.cjs","processesMost":3,"largestProcess":6' +
      '29256192,"threadsMost":13}]},"host":{"leastAvailable":75360350208,"mostSwapUsed":21339590656,"mostMe' +
      'moryPressure10":2.21},"besideMost":2,"turbo":[{"words":["check","lint","@beep/repo-cli#doc-ledgers:c' +
      'heck","@beep/repo-cli#alchemy:check","@beep/repo-cli#assertions:check","@beep/repo-cli#atom-builds:c' +
      'heck","@beep/repo-cli#atom-names:check","@beep/repo-cli#block-files:check","@beep/repo-cli#boundarie' +
      's:check","@beep/repo-cli#cause-string:check","@beep/repo-cli#ceilings:check","@beep/repo-cli#collect' +
      'ions:check","and 81 more"],"turbo":{"text":"3","count":3,"source":"Shared","runs":2},"vitest":{"text' +
      '":"2","count":2,"source":"Shared","runs":2},"runs":2,"counts":{"attempted":474,"cached":0,"failed":0' +
      "}}]}"
    const decoded = A.map([started, ended], (line) => CheckRecordText.decodeUnknownOption(line))
    expect(A.map(decoded, (line) => O.map(line, (each) => [each._tag, each.id]))).toEqual([
      O.some(["Started", "mx9dej6l-y5on0u"]),
      O.some(["Ended", "mx9dej6l-y5on0u"])
    ])
    const note = A.get(decoded, 1).pipe(
      O.flatMap((line) => line),
      O.filter(CheckRecordLine.guards.Ended),
      O.flatMap((line) => A.head(line.turbo))
    )
    expect(
      O.map(note, (kept) => O.map(kept.turbo, (width) => [width.source, width.count, width.runs, width.lanes]))
    ).toEqual(O.some(O.some(["Shared", O.some(3), O.some(2), O.none()])))
  })

  it("keeps a ceiling's variable, and a shared width's lanes only when its run's part was split", () => {
    expect(
      Struct.assign(recordWidthOf(Width.cases.Ceiling.make({ variable: "BEEP_VITEST_CEILING", count: 1 })), {})
    ).toEqual({
      text: "1",
      count: O.some(1),
      source: "Ceiling",
      variable: O.some("BEEP_VITEST_CEILING"),
      runs: O.none(),
      lanes: O.none(),
      threads: O.none()
    })
    expect(recordWidthOf(Width.cases.Shared.make({ count: 3, runs: 1, lanes: 2 })).lanes).toEqual(O.some(2))
    expect(recordWidthOf(Width.cases.Shared.make({ count: 2, runs: 2, lanes: 1 })).lanes).toEqual(O.none())
  })

  it("passes over a broken line and a line of a later version, never failing on them", () => {
    expect(CheckRecordText.decodeUnknownOption("{ not json")).toEqual(O.none())
    const written = Result.getOrThrow(CheckRecordLine.encodeResult(endedOf("a-b")))
    expect(CheckRecordText.decodeUnknownOption(json({ ...written, v: 2 }))).toEqual(O.none())
    expect(CheckRecordText.decodeUnknownOption(json(written))).toEqual(O.some(endedOf("a-b")))
  })
})

describe("the paths a run covered", () => {
  it("reads an Ended line written before runs kept their paths as one that kept none", () => {
    // An Ended line as the recorder wrote it before `covered` came. This text is never regenerated.
    const line =
      '{"_tag":"Ended","v":1,"id":"mx8xmf5y-mbs6hz","at":1796385849063,"outcome":{"_tag":"Passed"},' +
      '"cpu":{"_tag":"NotMeasured","reason":"no /proc"},"memory":{"_tag":"NotMeasured","reason":"no /proc"},' +
      '"besideMost":0,"turbo":[]}'
    const decoded = O.filter(CheckRecordText.decodeUnknownOption(line), CheckRecordLine.guards.Ended)
    expect(O.map(decoded, (ended) => ended.covered)).toEqual(O.some(O.none()))
  })

  it("writes the paths a run kept and reads them back, and writes no key for a run that kept none", () => {
    const covered = coveredPathsOf(["packages/a/src/x.ts", "docs/index.md"])
    const kept = CheckRecordLine.cases.Ended.make({ ...endedOf("a-b"), covered: O.some(covered) })
    const written = Result.getOrThrow(CheckRecordLine.encodeResult(kept))
    expect(written).toMatchObject({ covered: { count: 2, paths: ["docs/index.md", "packages/a/src/x.ts"] } })
    expect(CheckRecordText.decodeUnknownOption(json(written))).toEqual(O.some(kept))
    expect(Result.getOrThrow(CheckRecordLine.encodeResult(endedOf("a-b")))).not.toHaveProperty("covered")
  })

  it("keeps each path once, in path order, at most the bound, and counts every one", () => {
    const many = A.makeBy(250, (index) => `packages/p/src/${Str.padStart(3, "0")(`${index}`)}.ts`)
    const covered = coveredPathsOf([...A.reverse(many), "packages/p/src/000.ts"])
    expect(covered.count).toBe(250)
    expect(covered.paths).toHaveLength(coveredPathsKept)
    expect(A.head(covered.paths)).toEqual(O.some("packages/p/src/000.ts"))
    expect(A.last(covered.paths)).toEqual(O.some(`packages/p/src/0${coveredPathsKept - 1}.ts`))
    expect(coveredPathsOf([])).toEqual(CoveredPaths.make({ count: 0, paths: [] }))
  })

  it("reads a turbo note written before stopped runs noted theirs as one that ended, and keeps a stopped one", () => {
    // A note as the runner wrote it before `stopped` came. This text is never regenerated.
    const old = '{"words":["check"],"runs":1,"counts":{"attempted":4,"cached":1,"failed":0}}'
    const decoded = S.decodeOption(S.fromJsonString(TurboNote))(old)
    expect(O.map(decoded, (kept) => kept.stopped)).toEqual(O.some(false))
    const stopped = TurboNote.make({
      words: ["check"],
      turbo: O.none(),
      vitest: O.none(),
      runs: O.none(),
      counts: O.none(),
      stopped: true
    })
    const written = Result.getOrThrow(S.encodeResult(TurboNote)(stopped))
    expect(written).toMatchObject({ stopped: true })
    expect(written).not.toHaveProperty("counts")
    expect(S.decodeOption(TurboNote)(written)).toEqual(O.some(stopped))
  })

  it("refuses a line that keeps more paths than the bound", () => {
    const over = { count: 101, paths: A.makeBy(coveredPathsKept + 1, (index) => `f${index}.ts`) }
    assertNone(S.decodeOption(CoveredPaths)(over))
  })
})

describe("the runs of the records", () => {
  it("asks the reader whether each run's pid with its start time lives: going when it does, unended when not", () => {
    const lines = [
      startedOf({ id: "a-1", pid: 10, startTicks: O.some(500) }),
      startedOf({ id: "b-2", pid: 11, startTicks: O.some(600) }),
      startedOf({ id: "c-3", pid: 12, startTicks: O.some(700) }),
      endedOf("a-1"),
      endedOf("z-9")
    ]
    // pid 11 lives with the run's start time; pid 12 is alive but was given to another process since.
    const alive = (process: RecordingProcess) =>
      (process.pid === 11 && O.contains(process.startTicks, 600)) ||
      (process.pid === 12 && O.contains(process.startTicks, 999))
    expect(A.map(historyRuns({ lines, alive }), (run) => [run._tag, run.started.id])).toEqual([
      ["Finished", "a-1"],
      ["Going", "b-2"],
      ["Unended", "c-3"]
    ])
  })
})

describe("the baseline's cases", () => {
  it("run each case's words under bun, a push through ci preflight at its ref", () => {
    expect(baselineWords({ case: "warm", ref: O.none() })).toEqual(["run", "check"])
    expect(baselineWords({ case: "push-code", ref: O.some("abc123") })).toEqual([
      "run",
      "beep",
      "ci",
      "preflight",
      "--stage",
      "first",
      "abc123"
    ])
    expect(baselineWords({ case: "tests", ref: O.none() })).toEqual([
      "run",
      "beep",
      "check",
      "run",
      "--",
      "turbo",
      "run",
      "test",
      "--filter=@beep/repo-cli",
      "--only",
      "--force"
    ])
  })
})

describe("the line a run prints at its end", () => {
  /** A run's memory, seen at `samples` samples. */
  const sampled = (samples: number) =>
    MemoryUsage.cases.Measured.make({
      peakAnon: ByteSize.mebibytes(512),
      peakResident: ByteSize.mebibytes(768),
      largestProcess: ByteSize.mebibytes(300),
      processesMost: samples < 3 ? 1 : 12,
      threadsMost: 40,
      samples,
      every: Duration.seconds(2),
      leftRunning: 0,
      heaviest: []
    })
  const sentence = (samples: number) =>
    runSentence({
      started: startedOf({ id: "a-1", pid: 1, startTicks: O.none() }),
      ended: CheckRecordLine.cases.Ended.make({ ...endedOf("a-1"), memory: sampled(samples) })
    })

  it("says the memory is the most seen at one of its samples, never an upper bound", () => {
    expect(sentence(30)).toBe(
      "Recorded a-1: 1m, CPU not measured (not measured in a test), the most memory at one of 30 samples 512 MiB private (768 MiB resident) in 12 processes. bun run beep check history lists it."
    )
  })

  it("says a run that ended before a sample fell while it ran was seen only at its start and end", () => {
    expect(sentence(2)).toContain(
      "memory seen only at its start and end, 512 MiB private (768 MiB resident) in 1 process, since it ended before a sample fell while it ran"
    )
  })
})

describe("the memory a run is expected to hold", () => {
  const changed = RunSubject.cases.Changed.make({ base: O.none() })
  const runOf = (run: {
    readonly minute: number
    readonly subject: RunSubject
    readonly memory?: MemoryUsage
    readonly turbo?: ReadonlyArray<TurboNote>
  }) => {
    const id = `run-${run.minute}`
    return [
      startedLine({ id, minute: run.minute, subject: run.subject }),
      endedLine({
        id,
        minute: run.minute + 1,
        ...(run.memory === undefined ? {} : { memory: run.memory }),
        ...(run.turbo === undefined ? {} : { turbo: run.turbo })
      })
    ]
  }
  const gibibytes = (gib: number) => O.some(gib * 1024 * 1024)

  /** What turbo noted of a run: how many tasks it attempted and took from the cache; none when it stopped before. */
  const turboNote = (counts: O.Option<{ readonly attempted: number; readonly cached: number }>) =>
    TurboNote.make({
      words: ["check"],
      turbo: O.none(),
      vitest: O.none(),
      runs: O.none(),
      counts: O.map(counts, ({ attempted, cached }) => TurboCounts.make({ attempted, cached, failed: 0 }))
    })
  const worked = [turboNote(O.some({ attempted: 700, cached: 650 }))]
  const interrupted = [turboNote(O.none())]
  const idle = [[], interrupted, [turboNote(O.some({ attempted: 700, cached: 700 }))]]
  const idleRuns = A.flatMap(A.range(1, 10), (index) =>
    A.flatMap(idle, (turbo, kind) =>
      runOf({ minute: index * 10 + kind * 2, subject: changed, memory: heldMemory(1), turbo })
    )
  )

  it("is the most the last twenty runs of its kind that worked held, not one before them or of another kind", () => {
    const lines = A.flatten([
      runOf({ minute: 0, subject: changed, memory: heldMemory(40), turbo: worked }),
      runOf({ minute: 2, subject: changed, memory: heldMemory(26), turbo: worked }),
      ...A.makeBy(19, (index) =>
        runOf({ minute: 4 + index * 2, subject: changed, memory: heldMemory(3), turbo: worked })
      ),
      runOf({ minute: 50, subject: RunSubject.cases.Types.make({}), memory: heldMemory(60), turbo: worked }),
      runOf({ minute: 60, subject: changed })
    ])
    expect(expectedPeakKib({ lines, subject: changed })).toEqual(gibibytes(26))
    expect(expectedPeakKib({ lines, subject: RunSubject.cases.Types.make({}) })).toEqual(gibibytes(60))
  })

  it("keeps a heavy run in view however many later ones stopped before any task or only replayed the cache", () => {
    const heavy = runOf({ minute: 0, subject: changed, memory: heldMemory(26), turbo: worked })
    expect(expectedPeakKib({ lines: [...heavy, ...idleRuns], subject: changed })).toEqual(gibibytes(26))
  })

  it("counts what a run held that was stopped while turbo worked, though turbo left no counts", () => {
    const lines = A.flatten([
      runOf({ minute: 0, subject: changed, memory: heldMemory(50), turbo: interrupted }),
      ...A.makeBy(20, (index) =>
        runOf({ minute: 2 + index * 2, subject: changed, memory: heldMemory(14), turbo: worked })
      ),
      runOf({ minute: 50, subject: changed, memory: heldMemory(30), turbo: interrupted })
    ])
    expect(expectedPeakKib({ lines, subject: changed })).toEqual(gibibytes(30))
  })

  it("is the fallback, or more where more was held, when no run of a kind that runs turbo is known to have worked", () => {
    const heavy = runOf({ minute: 0, subject: changed, memory: heldMemory(20), turbo: interrupted })
    expect(expectedPeakKib({ lines: idleRuns, subject: changed })).toEqual(O.some(unmeasuredPeakKib))
    expect(expectedPeakKib({ lines: [...heavy, ...idleRuns], subject: changed })).toEqual(gibibytes(20))
  })

  it("tells from the command whether it runs turbo, not from the notes its runs left", () => {
    const claimed = (words: readonly [string, ...Array<string>]) => {
      const subject = RunSubject.cases.Command.make({ words })
      const lines = runOf({ minute: 0, subject, memory: heldMemory(2), turbo: [] })
      return expectedPeakKib({ lines, subject })
    }
    expect(claimed(["turbo", "run", "check"])).toEqual(O.some(unmeasuredPeakKib))
    expect(claimed(["vitest", "run"])).toEqual(gibibytes(2))
  })

  it("is none when no run of its kind was measured or has ended", () => {
    const lines = [
      ...runOf({ minute: 0, subject: changed }),
      ...runOf({ minute: 2, subject: RunSubject.cases.Types.make({}), memory: heldMemory(9) }),
      startedLine({ id: "running-1", minute: 5, subject: changed })
    ]
    assertNone(expectedPeakKib({ lines, subject: changed }))
  })
})
