/**
 * What `check history` prints from a host's check records: the runs a filter picks, newest first, as a table of what
 * ran, when, over how many changed paths, for how long on the clock, the CPU and the most memory its tree used, its widths, the runs beside it, the
 * tasks turbo replayed and how it ended; or, for `--summary`, one line for each kind of run and label with its median
 * and range. Every function here is pure: the command reads the lines and asks the process table which runs live.
 *
 * **Details**
 *
 * A number that was not measured is the words "not measured", never a zero, and the reasons are said under the
 * table. A run that has no `Ended` line is "going" while the process that wrote it still lives with its start time,
 * and "unended" once it is gone: killed, or the host lost power.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { alignedRows, byteSizeText, cpuSecondsText, groupedCount } from "../../internal/reportFormatting.ts"
import { isDocument } from "./CheckProfile.schema.ts"
import type { CheckRecordLine, HistoryFilter, TurboNote } from "./CheckRecord.schema.ts"
import { CpuUsage, HistoryRun, MemoryUsage, RunOutcome, RunSubject } from "./CheckRecord.schema.ts"

/** The first line of any run: every case holds it. */
const startedOf = (run: HistoryRun): CheckRecordLine.Started => run.started

/** The last line of a run that has one. */
const endedOf = (run: HistoryRun): O.Option<CheckRecordLine.Ended> =>
  HistoryRun.match(run, {
    Finished: ({ ended }) => O.some(ended),
    Going: () => O.none(),
    Unended: () => O.none()
  })

/**
 * A run's time on the clock, from its `Started` line to its `Ended` line; none for a run that has not ended.
 *
 * @category getters
 */
export const wallOf = (run: HistoryRun): O.Option<Duration.Duration> =>
  O.map(endedOf(run), (ended) =>
    Duration.millis(Math.max(0, DateTime.toEpochMillis(ended.at) - DateTime.toEpochMillis(startedOf(run).at)))
  )

/** The push a run belongs to: its own id for a push, the push's for a step, none for any other run. */
const pushOf = (run: HistoryRun): O.Option<string> =>
  RunSubject.match(startedOf(run).subject, {
    Tier: () => O.none(),
    Changed: () => O.none(),
    Laws: () => O.none(),
    Packages: () => O.none(),
    Types: () => O.none(),
    Proofs: () => O.none(),
    Root: () => O.none(),
    Command: () => O.none(),
    Push: () => O.some(startedOf(run).id),
    PushStep: ({ push }) => O.some(push)
  })

/** Whether two runs are one run, or a push and its steps, which run inside one another and are no load on it. */
const sameWork = (pair: { readonly run: HistoryRun; readonly other: HistoryRun }): boolean =>
  startedOf(pair.run).id === startedOf(pair.other).id ||
  O.match(pushOf(pair.run), { onNone: () => false, onSome: (push) => O.contains(pushOf(pair.other), push) })

/** When a run's time ends: its `Ended` line; now while it goes; its start for one cut off, whose end is unknown. */
const finishOf = (input: { readonly run: HistoryRun; readonly now: DateTime.Utc }): number =>
  HistoryRun.match(input.run, {
    Finished: ({ ended }) => DateTime.toEpochMillis(ended.at),
    Going: () => DateTime.toEpochMillis(input.now),
    Unended: ({ started }) => DateTime.toEpochMillis(started.at)
  })

/**
 * How many other recorded runs went at some time while `run` went: what the host's budget cannot see, since it counts
 * pushes too. A push's own steps, and a step's push and sibling steps, are part of it and not counted.
 *
 * **Details**
 *
 * A run still going ends now; a run cut off ends where it started, as its end is not known.
 *
 * @category getters
 */
export const overlapOf = (input: {
  readonly run: HistoryRun
  readonly all: ReadonlyArray<HistoryRun>
  readonly now: DateTime.Utc
}): number => {
  const from = DateTime.toEpochMillis(startedOf(input.run).at)
  const to = finishOf({ run: input.run, now: input.now })
  return A.filter(
    input.all,
    (other) =>
      !sameWork({ run: input.run, other }) &&
      DateTime.toEpochMillis(startedOf(other).at) <= to &&
      finishOf({ run: other, now: input.now }) >= from
  ).length
}

/** Whether a run is a step of a push. */
const isStep = (run: HistoryRun): boolean => RunSubject.guards.PushStep(startedOf(run).subject)

/** Whether a run passes the filter's since, kind, worktree and label. */
const passes = (input: { readonly filter: HistoryFilter; readonly run: HistoryRun }): boolean => {
  const { filter } = input
  const started = startedOf(input.run)
  return (
    O.match(filter.since, {
      onNone: () => true,
      onSome: (since) => DateTime.isGreaterThanOrEqualTo(started.at, since)
    }) &&
    O.match(filter.kind, { onNone: () => true, onSome: (kind) => RunSubject.isAnyOf([kind])(started.subject) }) &&
    O.match(filter.worktree, { onNone: () => true, onSome: (worktree) => started.worktree === worktree }) &&
    O.match(filter.label, { onNone: () => true, onSome: (label) => O.contains(started.label, label) })
  )
}

/** Newest first, by the time each started. */
const newestFirst: Order.Order<HistoryRun> = Order.flip(
  Order.mapInput(DateTime.Order, (run: HistoryRun) => startedOf(run).at)
)

/** A step's place in its push; 0 for a run that is not a step. */
const stepIndex = (run: HistoryRun): number => {
  const { subject } = startedOf(run)
  return RunSubject.guards.PushStep(subject) ? subject.index : 0
}

/**
 * The runs history prints, newest first: those the filter passes, the newest `last` of them. A push's steps are left
 * out unless the filter asks for them, when each follows its push in order; asked for by kind, they are runs of their
 * own.
 *
 * @category getters
 */
export const selectRuns: {
  /**
   * Data-last: the filter first, for a pipe.
   *
   * **Example** (Selecting from no runs)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { HistoryFilter } from "./CheckRecord.schema.ts"
   * import { selectRuns } from "./CheckHistory.schema.ts"
   *
   * const filter = HistoryFilter.make({
   *   last: 1,
   *   since: O.none(),
   *   kind: O.none(),
   *   worktree: O.none(),
   *   label: O.none(),
   *   steps: false
   * })
   * selectRuns(filter)([])
   * // => []
   * ```
   */
  (filter: HistoryFilter): (runs: ReadonlyArray<HistoryRun>) => ReadonlyArray<HistoryRun>
  /**
   * Data-first: the runs and the filter.
   *
   * **Example** (Selecting the pushes of no runs)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { HistoryFilter } from "./CheckRecord.schema.ts"
   * import { selectRuns } from "./CheckHistory.schema.ts"
   *
   * const filter = HistoryFilter.make({
   *   last: 20,
   *   since: O.none(),
   *   kind: O.some("Push"),
   *   worktree: O.none(),
   *   label: O.none(),
   *   steps: true
   * })
   * selectRuns([], filter)
   * // => []
   * ```
   */
  (runs: ReadonlyArray<HistoryRun>, filter: HistoryFilter): ReadonlyArray<HistoryRun>
} = dual(2, (runs: ReadonlyArray<HistoryRun>, filter: HistoryFilter): ReadonlyArray<HistoryRun> => {
  const stepsAsked = O.contains(filter.kind, "PushStep")
  const shown = A.take(
    A.sort(
      A.filter(runs, (run) => passes({ filter, run }) && (stepsAsked || !isStep(run))),
      newestFirst
    ),
    filter.last
  )
  if (!filter.steps || stepsAsked) return shown
  const stepsOf = (push: HistoryRun): ReadonlyArray<HistoryRun> =>
    A.sort(
      A.filter(runs, (run) => isStep(run) && O.contains(pushOf(run), startedOf(push).id)),
      Order.mapInput(Order.Number, stepIndex)
    )
  return A.flatMap(shown, (run) => [run, ...stepsOf(run)])
})

/** A time on the clock as history says it: whole seconds, or milliseconds under one. */
const wallText = (wall: Duration.Duration): string => {
  const millis = Duration.toMillis(wall)
  return millis < 1000 ? `${Math.round(millis)} ms` : Duration.format(Duration.seconds(Math.round(millis / 1000)))
}

/** A start as history says it, in the zone given: the day and the minute, `yyyy-mm-dd hh:mm`. */
const startText = (input: { readonly at: DateTime.Utc; readonly zone: DateTime.TimeZone }): string => {
  const parts = input.at.pipe(DateTime.setZone(input.zone), DateTime.toParts)
  const two = (value: number) => Str.padStart(2, "0")(`${value}`)
  return `${parts.year}-${two(parts.month)}-${two(parts.day)} ${two(parts.hour)}:${two(parts.minute)}`
}

/** The most words of a command history shows before it cuts the rest. */
const commandKept = 48

/** What a run ran, in the words a person would type, with no label. */
const subjectText = (started: CheckRecordLine.Started): string =>
  RunSubject.match(started.subject, {
    Tier: ({ tier }) => `check (${tier})`,
    Changed: ({ base }) => O.match(base, { onNone: () => "check changed", onSome: (b) => `check changed --base ${b}` }),
    Laws: ({ shard }) => `check laws (${shard})`,
    Packages: () => "check packages",
    Types: () => "check types",
    Proofs: ({ nightly }) => (nightly ? "check proofs (nightly)" : "check proofs"),
    Root: ({ run }) => `check ${run}`,
    Command: ({ words }) => {
      const text = `check run ${A.join(words, " ")}`
      return text.length > commandKept ? `${Str.slice(0, commandKept - 3)(text)}...` : text
    },
    Push: ({ destination, via }) => `push ${destination} (${via === "Hook" ? "hook" : "preflight"})`,
    PushStep: ({ step, index, of }) => `step ${index}/${of} ${step}`
  })

/** What a run ran, with its label when it has one. */
const runText = (started: CheckRecordLine.Started): string =>
  O.match(started.label, {
    onNone: () => subjectText(started),
    onSome: (label) => `${subjectText(started)} [${label}]`
  })

/** The last part of a folder's path: the worktree's own name. */
const folderName = (folder: string): string =>
  A.findLast(Str.split("/")(folder), Str.isNonEmpty).pipe(O.getOrElse(() => folder))

/** A width as a turbo run's note holds it. */
type NoteWidth = O.Option.Value<TurboNote["turbo"]>

/** The fixed descriptions of width sources without more detail. */
const fixedSourceText = (source: NoteWidth["source"]): string => {
  if (source === "Caller") return "--concurrency"
  if (source === "HostFile") return "host file"
  if (source === "Derived") return "host"
  if (source === "Memory") return "memory above the floor"
  return source
}

/** Where a width came from, in the words history uses. */
const sourceText = (width: NoteWidth): string =>
  O.getOrElse(width.variable, () => (width.source === "Shared" ? sharedText(width) : fixedSourceText(width.source)))

/** A shared width's source: the runs it was shared by, alone when it was one, and the turbo runs its part was split by. */
const sharedText = (width: NoteWidth): string => {
  const runs = O.match(width.runs, {
    onNone: () => "shared",
    onSome: (count) => (count === 1 ? "alone on the host" : `shared by ${count}`)
  })
  return width.lanes.pipe(
    O.filter((lanes) => lanes > 1),
    O.match({ onNone: () => runs, onSome: (lanes) => `${runs}, split between ${lanes} turbo runs` })
  )
}

/**
 * One turbo run's widths: "turbo 4 (--concurrency), vitest 4 (VITEST_MAX_WORKERS)". A ceiling is said as a maximum,
 * "at most 10 (BEEP_TURBO_CEILING)": a push's step keeps its ceilings, which its runner may have gone below. A run that
 * waited for memory says so after them: "after 2m 10s waiting for memory (floor 24 GiB)".
 */
const noteWidths = (note: TurboNote): string => {
  const one = (input: { readonly tool: string; readonly width: O.Option<NoteWidth> }) =>
    O.match(input.width, {
      onNone: () => `${input.tool} default`,
      onSome: (width) =>
        width.source === "Ceiling"
          ? `${input.tool} at most ${width.text} (${sourceText(width)})`
          : `${input.tool} ${width.text} (${sourceText(width)})`
    })
  const waited = note.waited.pipe(
    O.filter((time) => !Duration.isZero(time)),
    O.match({
      onNone: () => "",
      onSome: (time) =>
        `, after ${Duration.format(time)} waiting for memory${O.match(note.floorGib, { onNone: () => "", onSome: (gib) => ` (floor ${gib} GiB)` })}`
    })
  )
  return `${one({ tool: "turbo", width: note.turbo })}, ${one({ tool: "vitest", width: note.vitest })}${waited}`
}

/** A run's widths: its one turbo run's, or how many turbo runs it made when they differ. */
const widthsText = (notes: ReadonlyArray<TurboNote>): string => {
  const each = A.dedupe(A.map(notes, noteWidths))
  return A.match(each, {
    onEmpty: () => "-",
    onNonEmpty: (texts) => (texts.length === 1 ? texts[0] : `${notes.length} turbo runs`)
  })
}

/** Tasks turbo started or replayed and, in brackets, replayed: summed over the turbo runs whose counts are known. */
const tasksText = (notes: ReadonlyArray<TurboNote>): string => {
  const counts = A.getSomes(A.map(notes, (note) => note.counts))
  return A.isReadonlyArrayEmpty(counts)
    ? "-"
    : `${groupedCount(A.reduce(counts, 0, (sum, c) => sum + c.attempted))} (${groupedCount(A.reduce(counts, 0, (sum, c) => sum + c.cached))})`
}

/** How a run ended, in words; a run that has not ended says whether its process still lives. */
const endText = (run: HistoryRun): string =>
  HistoryRun.match(run, {
    Finished: ({ ended }) =>
      RunOutcome.match(ended.outcome, {
        Passed: () => "passed",
        Failed: ({ code }) => `failed, exit ${code}`,
        Stopped: ({ message }) => `stopped: ${message}`,
        Interrupted: () => "interrupted"
      }),
    Going: ({ started }) => `going (pid ${started.pid})`,
    Unended: ({ started }) => `unended: pid ${started.pid} is gone`
  })

/** The paths a run's change covered, when it kept them: a run that has not ended has none yet. */
const coveredOf = (run: HistoryRun): CheckRecordLine.Ended["covered"] =>
  O.flatMap(endedOf(run), (ended) => ended.covered)

/**
 * The paths a run covered, as history's cell says them: how many; "documents only" when every one was kept and each
 * is a document by the change profile's rule; how many were kept when the record cut the rest; `-` for a run of the
 * whole tree, one not ended, or one recorded before runs kept their paths.
 *
 * **Example** (A change of two documents)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 * import { pathsText } from "./CheckHistory.schema.ts"
 * import {
 *   CheckRecordLine,
 *   CpuUsage,
 *   HistoryRun,
 *   MemoryUsage,
 *   RecordId,
 *   RunOutcome,
 *   RunSubject,
 *   coveredPathsOf
 * } from "./CheckRecord.schema.ts"
 *
 * const id = RecordId.make("m1-a")
 * const at = DateTime.makeUnsafe(0)
 * const started = CheckRecordLine.cases.Started.make({
 *   v: 1, id, pid: 1, startTicks: O.none(), host: "h", ci: false, label: O.none(),
 *   subject: RunSubject.cases.Changed.make({ base: O.none() }), worktree: "/w", commit: O.none(),
 *   args: [], at, beside: 0, load: O.none()
 * })
 * const ended = CheckRecordLine.cases.Ended.make({
 *   v: 1, id, at, outcome: RunOutcome.cases.Passed.make({}),
 *   cpu: CpuUsage.cases.NotMeasured.make({ reason: "a test" }),
 *   memory: MemoryUsage.cases.NotMeasured.make({ reason: "a test" }),
 *   host: O.none(), besideMost: 0, turbo: [],
 *   covered: O.some(coveredPathsOf(["docs/a.md", "goals/b.md"]))
 * })
 * pathsText(HistoryRun.cases.Finished.make({ started, ended }))
 * // => "2, documents only"
 * ```
 *
 * @category formatting
 */
export const pathsText = (run: HistoryRun): string =>
  O.match(coveredOf(run), {
    onNone: () => "-",
    onSome: ({ count, paths }) =>
      paths.length < count
        ? `${groupedCount(count)}, ${paths.length} kept`
        : count > 0 && A.every(paths, isDocument)
          ? `${groupedCount(count)}, documents only`
          : groupedCount(count)
  })

/**
 * The lines `check history --paths <id>` prints for a run: each path its change covered, then how many the record did
 * not keep; or one sentence saying why it has none.
 *
 * @category formatting
 */
export const coveredLines = (run: HistoryRun): ReadonlyArray<string> => {
  const id = startedOf(run).id
  return O.match(coveredOf(run), {
    onNone: () => [
      HistoryRun.match(run, {
        Finished: () =>
          `Run ${id} kept no paths: it ran over the whole tree, ended before it read its change, or was recorded before runs kept them.`,
        Going: () => `Run ${id} is still going; its paths are written when it ends.`,
        Unended: () => `Run ${id} has no end, so it kept no paths.`
      })
    ],
    onSome: ({ count, paths }) => [
      ...paths,
      ...(paths.length < count
        ? [`and ${groupedCount(count - paths.length)} more paths the record did not keep, of ${groupedCount(count)}.`]
        : count === 0
          ? [`Run ${id} covered a change of no paths.`]
          : [])
    ]
  })
}

/** The words for a number a run did not measure. */
const notMeasured = "not measured"

/** One run's cells, in the order of `tableHead`. */
const rowOf = (input: {
  readonly run: HistoryRun
  readonly all: ReadonlyArray<HistoryRun>
  readonly now: DateTime.Utc
  readonly zone: DateTime.TimeZone
  readonly under: boolean
}): ReadonlyArray<string> => {
  const { run } = input
  const started = startedOf(run)
  const ended = endedOf(run)
  const notes = O.match(ended, { onNone: () => A.empty<TurboNote>(), onSome: (end) => end.turbo })
  const cpu = O.match(ended, {
    onNone: () => "-",
    onSome: (end) =>
      CpuUsage.match(end.cpu, { Measured: ({ time }) => cpuSecondsText(time), NotMeasured: () => notMeasured })
  })
  const peak = O.match(ended, {
    onNone: () => "-",
    onSome: (end) =>
      MemoryUsage.match(end.memory, {
        Measured: ({ peakAnon, peakResident }) => `${byteSizeText(peakAnon)} / ${byteSizeText(peakResident)}`,
        NotMeasured: () => notMeasured
      })
  })
  const beside = O.match(ended, {
    onNone: () => started.beside,
    onSome: (end) => Math.max(started.beside, end.besideMost)
  })
  const least = O.flatMap(ended, (end) => O.map(end.host, (host) => byteSizeText(host.leastAvailable)))
  return [
    startText({ at: started.at, zone: input.zone }),
    input.under ? `  ${runText(started)}` : runText(started),
    folderName(started.worktree),
    O.match(started.commit, { onNone: () => "-", onSome: (commit) => Str.slice(0, 8)(commit) }),
    pathsText(run),
    O.match(wallOf(run), { onNone: () => "-", onSome: wallText }),
    cpu,
    peak,
    tasksText(notes),
    widthsText(notes),
    `${beside}`,
    `${overlapOf({ run, all: input.all, now: input.now })}`,
    O.getOrElse(least, () => "-"),
    endText(run)
  ]
}

/** The table's head. */
const tableHead: ReadonlyArray<string> = [
  "Started",
  "Run",
  "Worktree",
  "Commit",
  "Paths",
  "Wall",
  "CPU",
  "Peak private / resident",
  "Tasks (replayed)",
  "Widths",
  "Beside",
  "Overlap",
  "Least available",
  "Ended"
]

/** Why each number not measured was not, once each, with how many runs say it. */
const reasonLines = (runs: ReadonlyArray<HistoryRun>): ReadonlyArray<string> => {
  const reasons = A.flatMap(runs, (run) =>
    O.match(endedOf(run), {
      onNone: () => A.empty<string>(),
      onSome: (end) => [
        ...CpuUsage.match(end.cpu, {
          Measured: () => A.empty<string>(),
          NotMeasured: ({ reason }) => [`CPU: ${reason}`]
        }),
        ...MemoryUsage.match(end.memory, {
          Measured: () => A.empty<string>(),
          NotMeasured: ({ reason }) => [`memory: ${reason}`]
        })
      ]
    })
  )
  return A.map(
    R.toEntries(A.groupBy(reasons, (reason) => reason)),
    ([reason, each]) => `Not measured, ${reason} (${each.length} ${each.length === 1 ? "run" : "runs"}).`
  )
}

/**
 * The table history prints: a head, then one line for each run given, a push's steps indented under it, then why each
 * number not measured was not. `all` is every run of the host, which a run's overlap is counted from; `now` ends a
 * run still going; `zone` is the zone its start is written in.
 *
 * **Details**
 *
 * Peak private is the most `RssAnon` the run's process tree held at one sample, the number to use, which misses a peak
 * between two samples; resident is the most `VmRSS`, an upper bound, since a shared file page counts once in each
 * process. Beside is the most other check runs the host's budget counted, which leaves out the checks a push runs
 * (their HOME is the clone's); Overlap is how many other recorded runs went at the same time, pushes included.
 *
 * @category formatting
 */
export const historyTable = (input: {
  readonly runs: ReadonlyArray<HistoryRun>
  readonly all: ReadonlyArray<HistoryRun>
  readonly now: DateTime.Utc
  readonly zone: DateTime.TimeZone
}): ReadonlyArray<string> => {
  if (A.isReadonlyArrayEmpty(input.runs)) return ["No recorded run passes the filter."]
  const shownPushes = A.filter(A.map(input.runs, startedOf), (started) => RunSubject.guards.Push(started.subject))
  const under = (run: HistoryRun) => isStep(run) && A.some(shownPushes, (push) => O.contains(pushOf(run), push.id))
  const rows = A.map(input.runs, (run) =>
    rowOf({ run, all: input.all, now: input.now, zone: input.zone, under: under(run) })
  )
  return [...alignedRows([tableHead, ...rows]), ...reasonLines(input.runs)]
}

/**
 * The line under history's table: how many runs it showed of how many, the file and its archives, and how many lines
 * could not be read, a broken line or one a later version wrote.
 *
 * @category formatting
 */
export const historyFooter = (input: {
  readonly shown: number
  readonly total: number
  readonly file: string
  readonly archives: number
  readonly unread: number
}): string => {
  const archives = input.archives === 0 ? "" : ` and ${input.archives} ${input.archives === 1 ? "archive" : "archives"}`
  const unread =
    input.unread === 0
      ? "every line was read"
      : `${input.unread} ${input.unread === 1 ? "line" : "lines"} could not be read and ${input.unread === 1 ? "was" : "were"} passed over`
  return `${input.shown} of ${input.total} ${input.total === 1 ? "run" : "runs"} shown, from ${input.file}${archives}; ${unread}.`
}

/**
 * The middle of some numbers: the mean of the two middle ones for an even count; none for none.
 *
 * **Example** (The median of an even count of runs)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { median } from "./CheckHistory.schema.ts"
 *
 * O.getOrNull(median([4, 1, 3, 2])) // => 2.5
 * ```
 *
 * @category getters
 */
export const median = (values: ReadonlyArray<number>): O.Option<number> => {
  const sorted = A.sort(values, Order.Number)
  const half = Math.floor(sorted.length / 2)
  return A.match(sorted, {
    onEmpty: () => O.none(),
    onNonEmpty: (some) =>
      some.length % 2 === 1
        ? A.get(some, half)
        : O.map(O.all([A.get(some, half - 1), A.get(some, half)]), ([low, high]) => (low + high) / 2)
  })
}

/** A size's bytes as a number; sizes in a record fit one. */
const bytesOf = (size: ByteSize.ByteSize): number => O.getOrElse(ByteSize.toNumber(size), () => 0)

/** A median of what was measured, with a spread, or the words for none measured. */
const spreadText = (input: {
  readonly values: ReadonlyArray<number>
  readonly text: (value: number) => string
  readonly spread: "range" | "most" | "least"
}): string =>
  O.match(median(input.values), {
    onNone: () => notMeasured,
    onSome: (middle) => {
      const low = A.reduce(input.values, Number.POSITIVE_INFINITY, (least, value) => Math.min(least, value))
      const high = A.reduce(input.values, Number.NEGATIVE_INFINITY, (most, value) => Math.max(most, value))
      return input.spread === "range"
        ? `${input.text(middle)} (${input.text(low)} to ${input.text(high)})`
        : input.spread === "most"
          ? `${input.text(middle)} (most ${input.text(high)})`
          : `${input.text(low)}`
    }
  })

/** How many ended runs, and how many of them did not pass, by how they ended: "10 (2 failed, 1 interrupted)". */
const runsText = (runs: ReadonlyArray<HistoryRun.Finished>): string => {
  const counted = A.map(
    [
      ["failed", RunOutcome.guards.Failed],
      ["stopped", RunOutcome.guards.Stopped],
      ["interrupted", RunOutcome.guards.Interrupted]
    ] as const,
    ([word, is]) => ({ word, count: A.filter(runs, ({ ended }) => is(ended.outcome)).length })
  )
  const others = A.map(
    A.filter(counted, ({ count }) => count > 0),
    ({ word, count }) => `${count} ${word}`
  )
  return A.isReadonlyArrayEmpty(others) ? `${runs.length}` : `${runs.length} (${A.join(others, ", ")})`
}

/**
 * One line for each kind of run and label among the ended runs given: how many, the median time on the clock and its
 * range, the median CPU, the median private peak and the most, and the least memory the host had available. The
 * baseline is read from it. A run that has not ended is not counted; one not measured counts in the runs and not in a
 * median. Only runs that passed enter the medians and ranges: one that failed, stopped or was interrupted ends early,
 * so it is counted beside the runs ("10 (2 failed, 1 interrupted)") and nowhere else.
 *
 * @category formatting
 */
export const historySummary = (runs: ReadonlyArray<HistoryRun>): ReadonlyArray<string> => {
  const ended = A.filter(runs, HistoryRun.guards.Finished)
  if (A.isReadonlyArrayEmpty(ended)) return ["No ended run passes the filter, so there is nothing to summarize."]
  const groups = A.groupBy(
    ended,
    (run) => `${subjectText(run.started)}\u0000${O.getOrElse(run.started.label, () => "-")}`
  )
  const rows = A.map(R.toEntries(groups), ([key, each]): ReadonlyArray<string> => {
    const [run, label] = Str.split("\u0000")(key)
    const passed = A.filter(each, ({ ended: end }) => RunOutcome.guards.Passed(end.outcome))
    const walls = A.getSomes(A.map(passed, wallOf))
    const cpus = A.getSomes(
      A.map(passed, ({ ended: end }) =>
        CpuUsage.match(end.cpu, {
          Measured: ({ time }) => time.pipe(Duration.toMillis, O.some),
          NotMeasured: () => O.none<number>()
        })
      )
    )
    const peaks = A.getSomes(
      A.map(passed, ({ ended: end }) =>
        MemoryUsage.match(end.memory, {
          Measured: ({ peakAnon }) => O.some(bytesOf(peakAnon)),
          NotMeasured: () => O.none<number>()
        })
      )
    )
    const least = A.getSomes(A.map(passed, ({ ended: end }) => O.map(end.host, (host) => bytesOf(host.leastAvailable))))
    const bytes = (value: number) => byteSizeText(ByteSize.bytes(Math.round(value)))
    return [
      run ?? "",
      label ?? "-",
      runsText(each),
      spreadText({
        values: A.map(walls, Duration.toMillis),
        text: (value) => wallText(Duration.millis(value)),
        spread: "range"
      }),
      spreadText({ values: cpus, text: (value) => cpuSecondsText(Duration.millis(value)), spread: "range" }),
      spreadText({ values: peaks, text: bytes, spread: "most" }),
      spreadText({ values: least, text: bytes, spread: "least" })
    ]
  })
  return alignedRows([
    [
      "Run",
      "Label",
      "Runs",
      "Wall median (range)",
      "CPU median (range)",
      "Peak private median (most)",
      "Least available"
    ],
    ...A.sort(
      rows,
      Order.mapInput(Order.String, (row: ReadonlyArray<string>) => A.join(row, " "))
    )
  ])
}
