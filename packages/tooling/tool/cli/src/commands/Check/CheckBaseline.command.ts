/**
 * `bun run beep check baseline <case>`: runs one case of the baseline of what a check costs a number of times, each run
 * recorded under a label, and prints the summary of the label's runs; with `--dry` it prints what it would start and
 * for how long, and starts nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { examples } from "../../Door.data.ts"
import { Repo } from "../../Repo.service.ts"
import type { BaselineChild } from "./CheckBaseline.schema.ts"
import {
  BaselineCase,
  BaselineRequest,
  baselineDryLines,
  baselineFile,
  baselineRefusal,
  baselineRounds,
  caseEstimate,
  caseRecords,
  hostLine
} from "./CheckBaseline.schema.ts"
import { historySummary, wallOf } from "./CheckHistory.schema.ts"
import { HistoryRun, RunLabel, RunOutcome, historyRuns, labelVariable } from "./CheckRecord.schema.ts"
import { CheckRecorder } from "./CheckRecorder.service.ts"
import { ProcessMeter } from "./ProcessMeter.service.ts"

/**
 * Starts one child of the baseline and gives its exit code: the command's own spawns `bun` with the child's words in
 * its folder, the label in `BEEP_CHECK_LABEL` and its output on the terminal; a test gives one of its own.
 *
 * @category models
 */
export type BaselineLaunch = (child: BaselineChild) => Effect.Effect<number, RepoError>

/** Answers git in a folder: its output, trimmed, or none when git fails. */
const gitIn = Effect.fnUntraced(function* (input: {
  readonly folder: string
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<O.Option<string>, never, Repo> {
  const repo = yield* Repo
  const answer = yield* Effect.option(repo.run("git", ["-C", input.folder, ...input.args]))
  return O.flatMap(answer, (given) => (given.code === 0 ? O.some(Str.trim(given.stdout)) : O.none()))
})

/** The worktrees with changes, and those whose HEAD is not origin/main, of the folders a check case runs in. */
const worktreeFacts = Effect.fnUntraced(function* (
  folders: ReadonlyArray<string>
): Effect.fn.Return<{ readonly dirty: ReadonlyArray<string>; readonly offMain: ReadonlyArray<string> }, never, Repo> {
  const facts = yield* Effect.forEach(
    A.dedupe(folders),
    Effect.fnUntraced(function* (
      folder: string
    ): Effect.fn.Return<{ readonly folder: string; readonly dirty: boolean; readonly offMain: boolean }, never, Repo> {
      const status = yield* gitIn({ folder, args: ["status", "--porcelain"] })
      const head = yield* gitIn({ folder, args: ["rev-parse", "HEAD"] })
      const main = yield* gitIn({ folder, args: ["rev-parse", "origin/main"] })
      return {
        folder,
        // A folder git cannot read counts as changed: the baseline runs only where it can see a clean tree.
        dirty: O.match(status, { onNone: () => true, onSome: Str.isNonEmpty }),
        offMain: O.isNone(head) || O.isNone(main) || head.value !== main.value
      }
    }),
    { concurrency: 1 }
  )
  return {
    dirty: A.map(
      A.filter(facts, (fact) => fact.dirty),
      (fact) => fact.folder
    ),
    offMain: A.map(
      A.filter(facts, (fact) => fact.offMain),
      (fact) => fact.folder
    )
  }
})

/** The middle of some numbers; none for none. */
const median = (values: ReadonlyArray<number>): O.Option<number> => {
  const sorted = A.sort(values, Order.Number)
  return A.isReadonlyArrayEmpty(sorted)
    ? O.none()
    : sorted.length % 2 === 1
      ? A.get(sorted, Math.floor(sorted.length / 2))
      : O.map(
          O.all([A.get(sorted, sorted.length / 2 - 1), A.get(sorted, sorted.length / 2)]),
          ([low, high]) => (low + high) / 2
        )
}

/** How long one run of a case takes: the median of this host's recorded runs of it, or the plan's estimate. */
const estimateOf = Effect.fnUntraced(function* (
  request: BaselineRequest
): Effect.fn.Return<{ readonly each: Duration.Duration; readonly from: string }, never, CheckRecorder> {
  const recorder = yield* CheckRecorder
  const read = yield* recorder.lines
  const walls = A.getSomes(
    A.map(
      A.filter(
        historyRuns({ lines: read.lines, alive: () => false }),
        // A run that failed, stopped or was interrupted ended early, so only one that passed says how long a run takes.
        (run) =>
          HistoryRun.guards.Finished(run) &&
          RunOutcome.guards.Passed(run.ended.outcome) &&
          caseRecords({ case: request.case, subject: run.started.subject })
      ),
      wallOf
    )
  )
  return O.match(median(A.map(walls, Duration.toMillis)), {
    onNone: () => ({
      each: caseEstimate(request.case),
      from: "the plan's estimate: this host has recorded no run of the case that passed"
    }),
    onSome: (millis) => ({
      each: Duration.seconds(Math.round(millis / 1000)),
      from: `the median of ${walls.length} recorded ${walls.length === 1 ? "run" : "runs"} of the case on this host that passed`
    })
  })
})

/**
 * Runs one child; for the one-file case, its line is appended to the file first and the file's bytes are put back
 * after, however the child ends, an interrupted one too.
 */
const runChild = Effect.fnUntraced(function* (input: {
  readonly child: BaselineChild
  readonly launch: BaselineLaunch
}): Effect.fn.Return<number, RepoError, FileSystem.FileSystem | Path.Path> {
  const { child, launch } = input
  if (O.isNone(child.edit)) return yield* launch(child)
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const file = path.join(child.cwd, baselineFile)
  const unreadable = (cause: unknown) =>
    RepoError.make({ path: file, message: `The one-file case could not edit ${file}: ${Formatter.format(cause)}` })
  const line = child.edit.value
  return yield* Effect.acquireUseRelease(
    fs.readFile(file).pipe(
      Effect.tap(() => fs.writeFileString(file, `\n${line}\n`, { flag: "a" })),
      Effect.mapError(unreadable)
    ),
    () => launch(child),
    // The bytes go back however the child ended; if they cannot, the person is told which file to restore by hand.
    (bytes) =>
      fs
        .writeFile(file, bytes)
        .pipe(
          Effect.catch((cause) =>
            Console.error(
              `${file} could not be put back after the run (${Formatter.format(cause)}): restore it with git checkout -- ${baselineFile}.`
            )
          )
        )
  )
})

/**
 * Runs a case of the baseline, or with `dry` prints what it would run and for how long. Before anything it refuses, in
 * one sentence, what the case cannot be measured from: a push case without `--ref`, a check case's worktree with
 * changes, the one-file case off `origin/main`, more copies at once than worktrees.
 *
 * **Details**
 *
 * The rounds run one after another and the copies of a round at once. Before each round it prints the host's load;
 * after each child, its exit code. A failing check does not stop the baseline: its outcome is in its record. At the
 * end it prints the summary of the label's runs, the warm-up left out, as `check history --label <label> --summary`
 * does. `launch` starts a child: the command's own spawns `bun`, a test gives one of its own.
 *
 * @category programs
 */
export const checkBaseline = Effect.fn("Check.baseline")(function* (input: {
  readonly request: BaselineRequest
  readonly dry: boolean
  readonly launch: BaselineLaunch
}): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem | Path.Path | CheckRecorder | ProcessMeter> {
  const { request } = input
  const repo = yield* Repo
  const path = yield* Path.Path
  const resolved = BaselineRequest.make(
    Struct.assign(request, {
      worktrees: A.map(request.worktrees, (folder) => path.resolve(repo.root, folder))
    })
  )
  const isPush = resolved.case === "push-code" || resolved.case === "push-document"
  const facts = isPush
    ? { dirty: A.empty<string>(), offMain: A.empty<string>() }
    : yield* worktreeFacts(A.isReadonlyArrayNonEmpty(resolved.worktrees) ? resolved.worktrees : [repo.root])
  // The worktree the command runs in is named in words: an error's paths are written from the root, where it is "."
  const named = (folders: ReadonlyArray<string>) =>
    A.map(folders, (folder) => (folder === repo.root ? "this worktree" : folder))
  const refusal = baselineRefusal({ request: resolved, dirty: named(facts.dirty), offMain: named(facts.offMain) })
  if (O.isSome(refusal)) return yield* RepoError.make({ path: "check baseline", message: refusal.value })
  const rounds = baselineRounds({ request: resolved, here: repo.root })
  if (input.dry) {
    const estimate = yield* estimateOf(resolved)
    const lines = baselineDryLines({ request: resolved, rounds, each: estimate.each, from: estimate.from })
    yield* Effect.forEach(lines, (line) => Console.log(line), { concurrency: 1, discard: true })
    return
  }
  const meter = yield* ProcessMeter
  yield* Effect.forEach(
    rounds,
    Effect.fnUntraced(function* (
      round: ReadonlyArray<BaselineChild>
    ): Effect.fn.Return<void, RepoError, FileSystem.FileSystem | Path.Path> {
      const load = yield* meter.host
      yield* load.pipe(hostLine, Console.log)
      const codes = yield* Effect.forEach(round, (child) => runChild({ child, launch: input.launch }), {
        concurrency: round.length
      })
      yield* Effect.forEach(
        A.zip(round, codes),
        ([child, code]) =>
          Console.log(
            `round ${child.round}${round.length > 1 ? `, copy ${child.copy}` : ""}${child.warmup ? " (warm-up)" : ""}: ${code === 0 ? "passed" : `exit ${code}`}`
          ),
        { concurrency: 1, discard: true }
      )
    }),
    { concurrency: 1, discard: true }
  )
  const recorder = yield* CheckRecorder
  const read = yield* recorder.lines
  const labelled = A.filter(historyRuns({ lines: read.lines, alive: () => false }), (run) =>
    O.contains(run.started.label, resolved.label)
  )
  const summary = historySummary(labelled)
  yield* Effect.forEach(summary, (line) => Console.log(line), { concurrency: 1, discard: true })
})

/** Starts a child as `bun <words>` in its folder, its label in the environment and its output on the terminal. */
const spawnLaunch = Effect.map(
  ChildProcessSpawner.ChildProcessSpawner,
  (spawner): BaselineLaunch =>
    (child) =>
      spawner
        .spawn(
          ChildProcess.make("bun", child.words, {
            cwd: child.cwd,
            env: { [labelVariable]: child.label },
            extendEnv: true,
            stdin: "inherit",
            stdout: "inherit",
            stderr: "inherit"
          })
        )
        .pipe(
          Effect.flatMap((handle) => handle.exitCode),
          Effect.scoped,
          Effect.mapBoth({
            onSuccess: (code) => Number(code),
            onFailure: (cause) =>
              RepoError.make({
                path: "bun",
                message: `bun ${A.join(child.words, " ")} could not run: ${Formatter.format(cause)}`
              })
          })
        )
)

/** Today's label: baseline-<yyyy-mm-dd>, in UTC. */
const todayLabel = Effect.map(DateTime.now, (now) => RunLabel.make(`baseline-${DateTime.formatIsoDate(now)}`))

/**
 * `check baseline <case>` and its flags: refuses what the case cannot be measured from, then runs it, or with `--dry`
 * prints what it would run.
 *
 * @category programs
 */
export const checkBaselineCommand = Command.make(
  "baseline",
  {
    case: Argument.Literals("case", BaselineCase.literals).pipe(
      Argument.withDescription("The case: warm, changed-one-file, push-code, push-document, types, promises or tests")
    ),
    runs: Flag.Int("runs").pipe(
      Flag.withDescription("How many runs, one after another; no default, so no long baseline starts by accident")
    ),
    atOnce: Flag.Int("at-once").pipe(
      Flag.withDescription("Copies of each run started at once; a check case needs as many --worktrees"),
      Flag.withDefault(1)
    ),
    label: Flag.String("label").pipe(
      Flag.withDescription("The label each run is recorded under; baseline-<today> by default"),
      Flag.optional
    ),
    ref: Flag.String("ref").pipe(
      Flag.withDescription("The commit a push case checks with ci preflight, which pushes nothing; push cases only"),
      Flag.optional
    ),
    worktrees: Flag.String("worktrees").pipe(
      Flag.withDescription("The worktrees, comma-separated, the copies of a check case run in; this one by default"),
      Flag.optional
    ),
    dry: Flag.Boolean("dry").pipe(
      Flag.withDescription("Print each run it would start and how long they would take, and start nothing"),
      Flag.withDefault(false)
    )
  },
  Effect.fnUntraced(function* (flags): Effect.fn.Return<
    void,
    RepoError,
    Repo | FileSystem.FileSystem | Path.Path | CheckRecorder | ProcessMeter | ChildProcessSpawner.ChildProcessSpawner
  > {
    const today = yield* todayLabel
    const label = yield* O.match(flags.label, {
      onNone: () => Effect.succeed(today),
      onSome: (text) =>
        S.decodeEffect(RunLabel)(text).pipe(
          Effect.mapError(() =>
            RepoError.make({
              path: "--label",
              message: `${text} is not a label: lower-case letters, digits and dashes, at most 64.`
            })
          )
        )
    })
    const request = yield* S.decodeEffect(BaselineRequest)({
      case: flags.case,
      runs: flags.runs,
      atOnce: flags.atOnce,
      label,
      ...O.match(flags.ref, { onNone: () => ({}), onSome: (ref) => ({ ref }) }),
      worktrees: O.match(flags.worktrees, {
        onNone: () => A.empty<string>(),
        onSome: (text) => A.filter(A.map(Str.split(",")(text), Str.trim), Str.isNonEmpty)
      })
    }).pipe(
      Effect.mapError((error) =>
        RepoError.make({
          path: "check baseline",
          message: `--runs and --at-once are whole numbers of 1 or more: ${error.message}`
        })
      )
    )
    const launch = yield* spawnLaunch
    yield* checkBaseline({ request, dry: flags.dry, launch })
  })
).pipe(
  Command.withShortDescription(
    "Run a case of the check-footprint baseline a number of times, each run recorded under a label; --dry starts nothing"
  ),
  Command.withDescription(
    "Run one case of the check-footprint baseline `--runs` times, one after another, each recorded under a label (`baseline-<today>` unless `--label` names one), then print the label's summary as `check history --label <label> --summary` does. " +
      "The cases: `warm` (`bun run check`, after one warm-up run), `changed-one-file` (`bun run check:changed` after a comment line is appended to one file of a package nothing depends on, the file's bytes put back after each run, an interrupted one too), `push-code` and `push-document` (`ci preflight <ref>`, the hook's own work with no push), and `types`, `promises` and `tests` (one task of the tooling package through `check run`). " +
      "`--at-once <k>` starts k copies of each run at once, a check case in as many clean worktrees (`--worktrees a,b,...`), a push case all from this worktree, since each preflight clones its own. " +
      "It refuses, in one sentence and before starting anything, a push case without `--ref`, a worktree with changes, the one-file case off `origin/main`, and more copies than worktrees. `--runs` has no default, so a long baseline never starts by accident; `--dry` prints each run it would start and how long they would take, from this host's records of the case or the plan's estimate."
  ),
  examples([
    {
      words: "warm --runs 10 --dry",
      does: "What ten warm checks would run and how long they would take; starts nothing"
    },
    { words: "push-code --ref <commit> --runs 3", does: "Three preflights of a code change, one after another" }
  ])
)
