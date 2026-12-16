/**
 * `bun run beep check history`: the check runs this host recorded, newest first, as a table or a summary by kind and
 * label, read from the host's records file and its archives. It starts nothing and writes nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { RepoError } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import { coveredLines, historyFooter, historySummary, historyTable, selectRuns } from "./CheckHistory.schema.ts"
import type { RunKind } from "./CheckRecord.schema.ts"
import {
  CheckRecordLine,
  HistoryFilter,
  HistoryRun,
  RunKind as RunKinds,
  RunLabel,
  historyRuns
} from "./CheckRecord.schema.ts"
import { CheckRecorder } from "./CheckRecorder.service.ts"
import { ProcessTable } from "./ProcessTable.service.ts"

/** How many runs the table shows when `--last` is not given. */
const tableLast = 20

/** A process's key in the set of live ones: its pid and its start time. */
const processKey = (process: { readonly pid: number; readonly startTicks: O.Option<number> }): string =>
  `${process.pid}/${O.match(process.startTicks, { onNone: () => "-", onSome: (ticks) => `${ticks}` })}`

/**
 * The recording processes that still live, of the `Started` lines that have no `Ended` line: a pid the process table
 * has, with the start time the line wrote. A line written without a start time can only be matched by its pid.
 */
const liveProcesses = Effect.fnUntraced(function* (
  lines: ReadonlyArray<CheckRecordLine>
): Effect.fn.Return<HashSet.HashSet<string>, never, ProcessTable> {
  const table = yield* ProcessTable
  const ended = HashSet.fromIterable(A.map(A.filter(lines, CheckRecordLine.guards.Ended), (line) => line.id))
  const open = A.filter(A.filter(lines, CheckRecordLine.guards.Started), (line) => !HashSet.has(ended, line.id))
  const live = yield* Effect.forEach(
    open,
    (started) =>
      Effect.map(table.stat(started.pid), (stat) =>
        O.isSome(stat) &&
        O.match(started.startTicks, { onNone: () => true, onSome: (t) => t === stat.value.startTicks })
          ? O.some(processKey(started))
          : O.none<string>()
      ),
    { concurrency: 1 }
  )
  return HashSet.fromIterable(A.getSomes(live))
})

/**
 * Prints the host's recorded check runs: the table, the summary by kind and label, each run as a JSON line, or the
 * covered lines of the one run `--paths` names by id.
 *
 * **Details**
 *
 * A run with no `Ended` line is going while a process with its pid and its start time lives, and unended once it is
 * gone; the process table answers, never a signal sent to the pid, which the kernel may have given to another
 * process since.
 *
 * @category programs
 */
export const checkHistory = Effect.fn("Check.history")(function* (flags: {
  readonly last: O.Option<number>
  readonly since: O.Option<Date>
  readonly kind: O.Option<RunKind>
  readonly worktree: O.Option<string>
  readonly label: O.Option<string>
  readonly steps: boolean
  readonly summary: boolean
  readonly json: boolean
  readonly paths: O.Option<string>
}): Effect.fn.Return<void, RepoError | S.SchemaError, CheckRecorder | ProcessTable | Path.Path> {
  const recorder = yield* CheckRecorder
  const path = yield* Path.Path
  const label = yield* O.match(flags.label, {
    onNone: () => Effect.succeed(O.none<RunLabel>()),
    onSome: (text) =>
      RunLabel.decodeEffect(text).pipe(
        Effect.mapBoth({
          onSuccess: O.some,
          onFailure: () =>
            RepoError.make({
              path: "--label",
              message: `${text} is not a label: lower-case letters, digits and dashes, at most 64.`
            })
        })
      )
  })
  if (O.exists(flags.last, (last) => last < 1))
    return yield* RepoError.make({ path: "--last", message: "--last is a count of runs: 1 or more." })
  const read = yield* recorder.lines
  const live = yield* liveProcesses(read.lines)
  const runs = historyRuns({ lines: read.lines, alive: (process) => HashSet.has(live, processKey(process)) })
  if (O.isSome(flags.paths)) {
    const id = flags.paths.value
    const run = A.findFirst(runs, (each) => each.started.id === id)
    if (O.isNone(run))
      return yield* RepoError.make({
        path: "--paths",
        message: `No recorded run has the id ${id}: a run names its id in the line it prints when it ends ("Recorded <id>"), and --json holds each run's.`
      })
    yield* Effect.forEach(coveredLines(run.value), (line) => Console.log(line), { concurrency: 1, discard: true })
    return
  }
  const filter = HistoryFilter.make({
    // The summary reads every run the filter passes unless --last is given; the table shows the newest twenty.
    last: O.getOrElse(flags.last, () => (flags.summary ? Math.max(1, runs.length) : tableLast)),
    since: O.flatMap(flags.since, (date) => DateTime.make(date)),
    kind: flags.kind,
    worktree: O.map(flags.worktree, (folder) => path.resolve(folder)),
    label,
    steps: flags.steps
  })
  const shown = selectRuns(runs, filter)
  if (flags.json) {
    const lines = yield* Effect.forEach(shown, (run) => HistoryRun.FromJson.encodeEffect(run), {
      concurrency: 1
    })
    yield* Effect.forEach(lines, (line) => Console.log(line), { concurrency: 1, discard: true })
    return
  }
  const now = yield* DateTime.now
  const body = flags.summary
    ? historySummary(shown)
    : historyTable({ runs: shown, all: runs, now, zone: DateTime.zoneMakeLocal() })
  yield* Effect.forEach(body, (line) => Console.log(line), { concurrency: 1, discard: true })
  yield* Console.log(
    historyFooter({
      shown: shown.length,
      total: runs.length,
      file: read.file,
      archives: read.archives,
      unread: read.unread
    })
  )
})

/**
 * `check history` and its flags: the host's recorded check runs as a table, a summary or JSON lines.
 *
 * @category programs
 */
export const checkHistoryCommand = Command.make(
  "history",
  {
    last: Flag.Int("last").pipe(
      Flag.withDescription(
        "The newest runs shown, after the rest of the filter; 20 for the table, every run for --summary"
      ),
      Flag.optional
    ),
    since: Flag.Date("since").pipe(Flag.withDescription("Only runs started at or after this time"), Flag.optional),
    kind: Flag.Literals("kind", RunKinds.literals).pipe(
      Flag.withDescription(
        "Only runs of this kind: Tier, Changed, Laws, Packages, Types, Proofs, Root, Command, Push or PushStep"
      ),
      Flag.optional
    ),
    worktree: Flag.String("worktree").pipe(
      Flag.withDescription("Only runs in this worktree (a folder, taken from where the command runs)"),
      Flag.optional
    ),
    label: Flag.String("label").pipe(
      Flag.withDescription("Only runs under this label (BEEP_CHECK_LABEL, which check baseline sets)"),
      Flag.optional
    ),
    steps: Flag.Boolean("steps").pipe(
      Flag.withDescription("Also each step of a push, under it"),
      Flag.withDefault(false)
    ),
    summary: Flag.Boolean("summary").pipe(
      Flag.withDescription("One line for each kind of run and label, with medians and ranges, in place of the table"),
      Flag.withDefault(false)
    ),
    json: Flag.Boolean("json").pipe(
      Flag.withDescription("Each run as one JSON line, both its lines in it"),
      Flag.withDefault(false)
    ),
    paths: Flag.String("paths").pipe(
      Flag.withDescription("Print the paths one run's change covered, given its id, in place of the table"),
      Flag.optional
    )
  },
  (flags) => checkHistory(flags)
).pipe(
  Command.withShortDescription(
    "List the check runs this host recorded: wall time, CPU, peak memory, widths, runs beside it and how each ended"
  ),
  Command.withDescription(
    "List the check runs this host recorded, newest first: when each started, what ran, in which worktree and commit, its time on the clock, the CPU seconds of its process and every descendant it reaped, the most memory the tree held at one sample, taken every 2 s, so a peak between two is missed (private, the number to use, and resident, an upper bound), how many paths its change covered and whether they were documents only, the tasks turbo ran and replayed, the widths and where each came from, the most other check runs the host's budget counted beside it (not the checks a push runs, whose HOME is the clone's), how many recorded runs overlapped it, pushes included, the least memory the host had available, and how it ended. " +
      "Every `bun run check`, `check:changed`, `check run`, `check laws`, `check packages`, `check types`, `check proofs`, `check tests`, `check lint`, `check build` (`bun run test`, `lint` and `build`), `ci preflight` and pre-push hook (the push and each of its steps), on a workstation or on GitHub's runner, writes a record to `~/.cache/beep/check-records/<host>.ndjson` (under `XDG_CACHE_HOME` when it is set); `BEEP_CHECK_RECORD=0` turns it off and `BEEP_CHECK_LABEL` labels the runs. " +
      'A number not measured says "not measured" and why. A run with no end is "going" while its process (its pid with its start time) lives, and "unended" once it is gone. The last line counts the lines that could not be read.'
  ),
  examples([
    { does: "The newest twenty runs on this host" },
    { words: "--kind Push --steps", does: "Each push with its steps under it" },
    { words: "--label baseline-2026-12-05 --summary", does: "The medians and ranges of a baseline's runs" },
    { words: "--paths mi4x1a2b-3c4d", does: "The paths one run's change covered" }
  ])
)
