/**
 * The check runner leaves turbo's output live and appends diagnostics only when it fails.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as Random from "effect/Random"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import type { Entry } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import { compilerThreadEnv } from "../../internal/toolThreads.ts"
import { cacheLine, planArgs, planEnv } from "../Cache/TurboCache.schema.ts"
import { TurboCache } from "../Cache/TurboCache.service.ts"
import type { RunGuardShape } from "../Guard/RunGuard.service.ts"
import { RunGuard } from "../Guard/RunGuard.service.ts"
import type { TurboCounts } from "./CheckRecord.schema.ts"
import { TurboNote, TurboRunCounts, noteWords, recordWidthOf } from "./CheckRecord.schema.ts"
import { CurrentRecording } from "./CheckRecorder.service.ts"
import { CheckFinding, CheckRunFailed, TurboRun } from "./CheckSummary.schema.ts"
import { checkRuns, checkSentence, checkSummary } from "./CheckSummary.task.ts"
import type { HostReadings, HostRun } from "./HostBudget.schema.ts"
import {
  MemoryAtStart,
  MemoryFloor,
  Width,
  ciMemoryWaitLimit,
  hostRunEnv,
  limitByPartition,
  memoryFloorOf,
  memoryPollEvery,
  memoryShort,
  memoryStartSentence,
  memoryWaitingSentence,
  runWidths,
  turboWidthArgs,
  uncountedRun,
  vitestWidthEnv,
  widthsSentence
} from "./HostBudget.schema.ts"
import { HostBudget } from "./HostBudget.service.ts"
import type { HostMemory } from "./ProcessTable.schema.ts"

/**
 * Where a run's log goes: a file of this run's own, which it removes after; the file `--log-file` names; or, for a
 * bare `--log-file`, the newest of turbo's own logs, the named file (or this run's own) when there is none.
 */
const LogChoice = S.TaggedUnion({
  Owned: { path: S.String.pipe(S.annotateKey({ description: "This run's own log, removed after" })) },
  Given: { path: S.String.pipe(S.annotateKey({ description: "The log --log-file names" })) },
  Latest: { fallback: S.String.pipe(S.annotateKey({ description: "The log read when turbo kept none" })) }
}).pipe(
  withStatics((schema) => ({
    /** The log's path as the arguments name it, or this run's own. */
    pathOf: schema.match({
      Owned: ({ path }) => path,
      Given: ({ path }) => path,
      Latest: ({ fallback }) => fallback
    })
  }))
)
type LogChoice = typeof LogChoice.Type

/** The runner's own words: those before turbo's `--`, after which every word is a task's. */
const runnerWords = (args: ReadonlyArray<string>): ReadonlyArray<string> => A.takeWhile(args, (arg) => arg !== "--")

/**
 * Where the arguments put the log, `--log-file=<path>` before `--log-file <path>`; `own` when they name none. Only the
 * words before turbo's `--` are read: a `--log-file` after it is a task's.
 */
const logChoiceOf = (input: { readonly args: ReadonlyArray<string>; readonly own: string }): LogChoice => {
  const { own } = input
  const args = runnerWords(input.args)
  const supplied = O.map(
    A.findFirst(args, (arg) => Str.startsWith("--log-file=")(arg)),
    Str.slice(11)
  )
  const bare = A.findFirstIndex(args, (arg) => arg === "--log-file")
  const barePath = O.flatMap(bare, (index) => A.get(args, index + 1).pipe(O.filter((arg) => !Str.startsWith("-")(arg))))
  const given = O.orElse(supplied, () => barePath)
  if (O.isSome(bare) && O.isNone(barePath)) {
    return LogChoice.cases.Latest.make({ fallback: O.getOrElse(supplied, () => own) })
  }
  return O.match(given, {
    onNone: () => LogChoice.cases.Owned.make({ path: own }),
    onSome: (path) => LogChoice.cases.Given.make({ path })
  })
}

/**
 * Of the records that appeared during a run, the one whose command names every task the run asked for (the words
 * after `run`), when exactly one does. A record that cannot be read names nothing.
 */
const ownRecord = Effect.fnUntraced(function* (input: {
  readonly records: ReadonlyArray<Entry>
  readonly asked: ReadonlyArray<string>
}): Effect.fn.Return<O.Option<Entry>, never, Repo> {
  // A run that asked for no task by name (not `turbo run <task>…`) has nothing to tell its record by.
  if (A.isReadonlyArrayEmpty(input.asked)) return O.none()
  const repo = yield* Repo
  const named = yield* Effect.filter(input.records, (record) =>
    repo
      .json(TurboRun)(record.path)
      .pipe(
        Effect.map((run) =>
          O.exists(run.execution.command, (command) => {
            const words = Str.split(" ")(command)
            return A.every(input.asked, (task) => A.contains(words, task))
          })
        ),
        Effect.orElseSucceed(() => false)
      )
  )
  return named.length === 1 ? A.head(named) : O.none()
})

/**
 * How long turbo has to stop after SIGINT before its whole process group gets SIGKILL: turbo's own graceful stop of
 * its tasks runs inside it.
 */
const turboGrace = Duration.seconds(20)

/**
 * What the child is given for its cache. Only turbo is given a plan: its words and its environment, with the run's
 * one line printed. Reading the plan never fails: what cannot be read gives a local run, said in that line.
 */
const childCache = Effect.fnUntraced(function* (input: {
  readonly command: string
  readonly words: ReadonlyArray<string>
}): Effect.fn.Return<
  { readonly args: ReadonlyArray<string>; readonly env: ReturnType<typeof planEnv> },
  never,
  TurboCache
> {
  if (input.command !== "turbo") return { args: A.empty<string>(), env: {} }
  const turboCache = yield* TurboCache
  const { plan, inputs } = yield* turboCache.read(input.words)
  yield* Console.log(cacheLine({ plan, home: inputs.environment.home }))
  return { args: planArgs(plan), env: planEnv(plan) }
})

/** The flags the runner sets itself, which it takes out of the caller's words so turbo reads each once. */
const ownFlag = (arg: string): boolean =>
  arg === "--continue" ||
  Str.startsWith("--continue=")(arg) ||
  arg === "--summarize" ||
  Str.startsWith("--summarize=")(arg)

/**
 * Turbo's words for a run, the runner's own before turbo's `--` so that none reaches a task.
 *
 * **Details**
 *
 * The caller's words before turbo's `--` (without `--continue` and `--summarize`, which the runner sets), then
 * `--continue`, `--summarize`, the width words, the cache words (`--cache-dir` for the machine's shared folder) and the
 * log words, then `--` and the task words when the caller gave a `--`. The slow tests' `run test:slow -- --no-cache` becomes `run test:slow --continue --summarize --concurrency=2 --
 * --no-cache`.
 *
 * @category converting
 */
export const turboWords = (input: {
  readonly args: ReadonlyArray<string>
  readonly widthArgs: ReadonlyArray<string>
  readonly cacheArgs: ReadonlyArray<string>
  readonly logArgs: ReadonlyArray<string>
}): ReadonlyArray<string> => {
  const before = runnerWords(input.args)
  const after = A.drop(input.args, before.length)
  return [
    // A partition ceiling can replace a caller width. Leave task flags after the separator alone.
    ...A.filter(
      before,
      (arg, index) =>
        !ownFlag(arg) &&
        (A.isReadonlyArrayEmpty(input.widthArgs) ||
          !(
            Str.startsWith("--concurrency=")(arg) ||
            arg === "--concurrency" ||
            O.contains(A.get(before, index - 1), "--concurrency")
          ))
    ),
    "--continue",
    "--summarize",
    ...input.widthArgs,
    ...input.cacheArgs,
    ...input.logArgs,
    ...after
  ]
}

/**
 * Read the memory every `memoryPollEvery` until it is back at the floor, or the wait reaches its limit, and say how the
 * run starts. Memory that can no longer be read holds the run to nothing, as at the start: it starts with no memory cap.
 */
const waitForMemory = Effect.fnUntraced(function* ({
  floor,
  limit
}: {
  readonly floor: ReturnType<typeof memoryFloorOf>
  readonly limit: O.Option<Duration.Duration>
}): Effect.fn.Return<Gate, never, HostBudget> {
  const budget = yield* HostBudget
  const since = yield* Clock.currentTimeMillis
  while (true) {
    yield* Effect.sleep(memoryPollEvery)
    const waited = Duration.millis((yield* Clock.currentTimeMillis) - since)
    const next = yield* budget.memory
    if (O.isNone(next)) {
      yield* Console.log(
        `Memory could not be read after ${Duration.format(waited)} of waiting, so it starts, held by no floor.`
      )
      return { start: O.none<MemoryAtStart>(), waited }
    }
    const back = !memoryShort({ memory: next.value, floor })
    const gaveUp = !back && O.exists(limit, (most) => Duration.isGreaterThanOrEqualTo(waited, most))
    if (back || gaveUp) {
      yield* Console.log(memoryStartSentence({ memory: next.value, floor, waited, gaveUp }))
      return { start: O.some(MemoryAtStart.make({ memory: next.value, floor })), waited }
    }
  }
})

/**
 * Waits while the host's available memory is under the floor, then gives what it read and how long it waited.
 *
 * **Details**
 *
 * The floor is `memoryFloorOf`'s: `BEEP_MEMORY_FLOOR_GIB`, else none on CI, else the workstation's. Above it the run
 * starts at once; under it, it prints one line saying it waits, with the floor and the reading, reads the memory again
 * every `memoryPollEvery`, and starts when available memory is back at the floor, printing one line more. A run on CI
 * waits at most `ciMemoryWaitLimit`, then starts and says so. A run whose host's memory cannot be read starts at once,
 * held by no floor, and its memory is none. The run takes its host slot before this wait.
 *
 * @category programs
 */
export const memoryGate = Effect.fn("Check.memoryGate")(function* (
  host: HostReadings
): Effect.fn.Return<
  { readonly start: O.Option<MemoryAtStart>; readonly waited: Duration.Duration },
  never,
  HostBudget
> {
  const budget = yield* HostBudget
  const first = yield* budget.memory
  if (O.isNone(first)) return { start: O.none(), waited: Duration.zero }
  const floor = memoryFloorOf({ host, memory: first })
  const startOf = (memory: HostMemory) => O.some(MemoryAtStart.make({ memory, floor }))
  if (!memoryShort({ memory: first.value, floor })) {
    yield* Console.log(memoryStartSentence({ memory: first.value, floor, waited: Duration.zero, gaveUp: false }))
    return { start: startOf(first.value), waited: Duration.zero }
  }
  const limit = host.ci ? O.some(ciMemoryWaitLimit) : O.none<Duration.Duration>()
  yield* Console.log(memoryWaitingSentence({ memory: first.value, floor, limit }))
  return yield* waitForMemory({ floor, limit })
})

/** How long a run waited for memory, and what it read when it started. */
interface Gate {
  readonly start: O.Option<MemoryAtStart>
  readonly waited: Duration.Duration
}

/** A run's place among the host's check runs: the host's readings, its memory gate, its count and its widths. */
interface Placed {
  readonly host: O.Option<HostReadings>
  readonly gate: Gate
  readonly run: HostRun
  readonly widths: O.Option<ReturnType<typeof runWidths>>
}

/** What a caller asks of a check run. */
interface CheckRunInput {
  readonly args: ReadonlyArray<string>
  readonly run?: HostRun
  readonly lanes?: number
  readonly partitionWidth?: O.Option<number>
  readonly memory?: Gate
}

/**
 * Place a run among the host's: only turbo is given widths, and any other command (`check run -- <command>`) runs as
 * it is written. A turbo run joins before waiting for memory. Parallel lanes reuse both decisions.
 */
const placeRun = Effect.fnUntraced(function* (
  input: CheckRunInput & { readonly command: string }
): Effect.fn.Return<Placed, never, HostBudget | Scope.Scope> {
  const budget = yield* HostBudget
  if (input.command !== "turbo")
    return { host: O.none(), gate: { start: O.none(), waited: Duration.zero }, run: uncountedRun, widths: O.none() }
  const readings = yield* budget.readings
  const run = input.run ?? (yield* budget.joined)
  const gate = input.memory ?? (yield* memoryGate(readings))
  const budgeted = runWidths({
    args: A.drop(input.args, 1),
    host: readings,
    run,
    lanes: input.lanes ?? 1,
    ...O.match(gate.start, { onNone: () => ({}), onSome: (memory) => ({ memory }) })
  })
  const widths = limitByPartition({ widths: budgeted, limit: input.partitionWidth ?? O.none(), cpus: readings.cpus })
  yield* Console.log(widthsSentence({ widths, run }))
  return { host: O.some(readings), gate, run, widths: O.some(widths) }
})

/** The compiler's thread count for a turbo run given widths, on a workstation or in the push step's run. */
const threadEnvOf = ({ host, widths }: Placed) =>
  O.isSome(host) && O.isSome(widths) && (!host.value.ci || host.value.pushStep)
    ? compilerThreadEnv(Width.widthText(widths.value.vitest))
    : Effect.succeed({})

/**
 * This run's record is the one new record. Two or more mean another check ran here at the same time: this run's is
 * then the one whose command names every task this run asked for (`check laws` runs its longest laws beside the rest,
 * each in a run of its own). None is taken when that does not settle it, rather than one that may be the other's.
 */
const freshRecord = ({
  appeared,
  args
}: {
  readonly appeared: O.Option<ReadonlyArray<Entry>>
  readonly args: ReadonlyArray<string>
}): Effect.Effect<O.Option<Entry>, never, Repo> =>
  O.match(appeared, {
    onNone: () => Effect.succeed(O.none<Entry>()),
    onSome: (records) =>
      records.length === 1
        ? Effect.succeed(A.head(records))
        : ownRecord({
            records,
            asked: O.match(
              A.findFirstIndex(args, (arg) => arg === "run"),
              {
                onNone: () => A.empty<string>(),
                onSome: (index) => A.filter(runnerWords(A.drop(args, index + 1)), (arg) => !Str.startsWith("-")(arg))
              }
            )
          })
  })

/**
 * The run being recorded, when there is one, is told of this turbo run, a failing one too: its widths, the runs the
 * budget counted, and turbo's counts from this run's own summary (none when no summary is this run's).
 */
const noteTurbo = Effect.fnUntraced(function* ({
  command,
  args,
  placed: { host, gate, run, widths },
  fresh,
  stopped
}: {
  readonly command: string
  readonly args: ReadonlyArray<string>
  readonly placed: Placed
  readonly fresh: O.Option<Entry>
  readonly stopped: boolean
}): Effect.fn.Return<void, never, Repo> {
  const recording = yield* CurrentRecording
  if (O.isNone(recording) || command !== "turbo") return
  const repo = yield* Repo
  const counts = yield* O.match(fresh, {
    onNone: () => Effect.succeed(O.none<TurboCounts>()),
    onSome: (record) =>
      repo
        .json(TurboRunCounts)(record.path)
        .pipe(
          Effect.map((summary) => O.some(summary.execution)),
          Effect.orElseSucceed(() => O.none<TurboCounts>())
        )
  })
  yield* recording.value.note(
    TurboNote.make({
      words: noteWords(args),
      turbo: O.map(widths, (chosen) => recordWidthOf(chosen.turbo)),
      vitest: O.map(widths, (chosen) => recordWidthOf(chosen.vitest)),
      runs: O.map(host, () => run.runs),
      counts,
      waited: O.map(host, () => gate.waited),
      floorGib: O.flatMap(gate.start, (start) => MemoryFloor.floorGibOf(start.floor)),
      stopped
    })
  )
})

/** Keep the task output beside this run's record: its own log, or turbo's newest for a bare `--log-file`. */
const keepTaskOutput = Effect.fnUntraced(function* ({
  fresh,
  choice,
  structuredPath
}: {
  readonly fresh: O.Option<Entry>
  readonly choice: LogChoice
  readonly structuredPath: string
}): Effect.fn.Return<void, never, Repo> {
  if (O.isNone(fresh)) return
  const repo = yield* Repo
  let output = repo.resolve(repo.root, structuredPath)
  if (LogChoice.guards.Latest(choice)) {
    const logs = yield* repo.entries(repo.join(repo.root, ".turbo/logs")).pipe(Effect.orElseSucceed(() => []))
    const latest = A.head(
      A.sort(logs, (a: { readonly name: string }, b: { readonly name: string }) =>
        a.name < b.name ? 1 : a.name > b.name ? -1 : 0
      )
    )
    output = latest.pipe(
      O.map((entry) => entry.path),
      O.getOrElse(() => output)
    )
  }
  yield* repo.text(output).pipe(
    Effect.flatMap((text) => repo.write(Str.replace(/\.json$/, ".log")(fresh.value.path), text)),
    Effect.catchTag("RepoError", (error) => Console.error(`Task output could not be saved: ${error.message}`))
  )
})

/** Say why a run failed: its record's summary, or that no record of it can be read. */
const reportFailures = Effect.fnUntraced(function* ({
  overlapped,
  fresh,
  before,
  structuredPath
}: {
  readonly overlapped: O.Option<ReadonlyArray<Entry>>
  readonly fresh: O.Option<Entry>
  readonly before: O.Option<ReadonlyArray<{ readonly name: string }>>
  readonly structuredPath: string
}): Effect.fn.Return<void, never, Repo> {
  yield* Console.error("\nCheck failures")
  if (O.isSome(overlapped)) {
    yield* Console.error(
      `Another check ran in this worktree at the same time: ${overlapped.value.length} new run records appeared, and none can be told to be this run's, so no failure summary is printed. This run's log is ${structuredPath}.`
    )
  }
  yield* (
    O.isSome(fresh)
      ? checkSummary(fresh.value.path)
      : Effect.succeed(
          O.isSome(before) && O.isNone(overlapped)
            ? [CheckFinding.cases.NoRun.make({ runs: ".turbo/runs (no new record from this run)" })]
            : []
        )
  ).pipe(
    Effect.flatMap((findings) =>
      Effect.forEach(findings, (finding) => Console.error(checkSentence(finding).text), {
        concurrency: 1,
        discard: true
      })
    ),
    Effect.catchTag("RepoError", (error) => Console.error(`Check summary unavailable: ${error.message}`))
  )
})

/** Remove this run's own log, kept only where a failure could not be summarized: the failure sentence names it. */
const dropOwnLog = Effect.fnUntraced(function* ({
  ownsLog,
  unsummarized,
  structuredPath
}: {
  readonly ownsLog: boolean
  readonly unsummarized: boolean
  readonly structuredPath: string
}): Effect.fn.Return<void, never, Repo> {
  if (!ownsLog || unsummarized) return
  const repo = yield* Repo
  yield* repo
    .remove(repo.resolve(repo.root, structuredPath))
    .pipe(Effect.ignore({ log: "Debug", message: "This run's own log could not be removed" }))
})

/** Keep the ten newest run records, with their logs. */
const pruneRecords = Effect.fnUntraced(function* (after: ReadonlyArray<Entry>): Effect.fn.Return<void, never, Repo> {
  const repo = yield* Repo
  yield* Effect.forEach(
    A.drop(after, 10),
    (entry) =>
      Effect.all([repo.remove(entry.path), repo.remove(Str.replace(/\.json$/, ".log")(entry.path))], {
        concurrency: 1,
        discard: true
      }),
    { concurrency: 1, discard: true }
  ).pipe(Effect.catchTag("RepoError", (error) => Console.error(`Run records could not be pruned: ${error.message}`)))
})

/**
 * Runs a check command in its place among the host's check runs, retaining exactly its exit code even when the
 * summary cannot be read.
 *
 * **Details**
 *
 * A turbo run is given the host's widths (`runWidths`): `--concurrency` unless the caller gave its own, and
 * `VITEST_MAX_WORKERS` for every task unless the environment already sets it. Runs without a slot
 * share those widths, and a caller's ceilings cap them. A run counts itself among the host's (`HostBudget.joined`)
 * unless its caller already did and says so with `run`: `check laws` joins once and gives each of its turbo runs that
 * run and how many turbo runs (`lanes`) split its part.
 *
 * After joining, a turbo run waits while available memory is under the floor (`memoryGate`).
 * Once it starts, turbo starts no more tasks at once than the memory
 * above the floor carries. A caller that already waited (`check laws`, once for its lanes) gives what it read as
 * `memory`.
 *
 * @category programs
 */
export const checkRunIn = Effect.fn("Check.run")(function* (
  input: CheckRunInput
): Effect.fn.Return<
  void,
  RepoError | CheckRunFailed,
  Repo | HostBudget | TurboCache | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const { args } = input
  const repo = yield* Repo
  const command = A.head(args)
  if (O.isNone(command))
    return yield* RepoError.make({ path: "check run", message: "Supply a command, for example turbo run check" })
  const placed = yield* placeRun({ ...input, command: command.value })
  // A log of this run's own: two checks at once in one worktree never write, nor remove, each other's.
  const own = (yield* Random.nextIntBetween(0, 2_147_483_647)).toString(36)
  const choice = logChoiceOf({ args, own: `.turbo/check-output.${own}.json` })
  const ownsLog = LogChoice.guards.Owned(choice)
  const structuredPath = LogChoice.pathOf(choice)
  // The records before the run, to know which one is this run's. Without them the check still runs and keeps its exit
  // code: only the attribution of a record, and so its diagnostics, is given up.
  const before = yield* checkRuns().pipe(
    Effect.asSome,
    Effect.catchTag("RepoError", (error) =>
      Console.error(
        `Check summary unavailable: the run records could not be listed before the run (${error.message}), so no record is taken as this run's. The check runs.`
      ).pipe(Effect.as(O.none<ReadonlyArray<{ readonly name: string }>>()))
    )
  )
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const cache = yield* childCache({ command: command.value, words: A.drop(args, 1) })
  const threads = yield* threadEnvOf(placed)
  const child = ChildProcess.make(
    command.value,
    turboWords({
      args: A.drop(args, 1),
      widthArgs: O.match(placed.widths, { onNone: () => A.empty<string>(), onSome: turboWidthArgs }),
      cacheArgs: cache.args,
      logArgs: ownsLog ? [`--log-file=${structuredPath}`] : []
    }),
    {
      cwd: repo.root,
      stdin: "inherit",
      stdout: "inherit",
      stderr: "inherit",
      env: {
        ...O.match(placed.host, {
          onNone: () => ({}),
          onSome: (readings) => hostRunEnv({ readings, run: placed.run })
        }),
        ...O.match(placed.widths, { onNone: () => ({}), onSome: vitestWidthEnv }),
        ...threads,
        ...cache.env
      },
      extendEnv: true,
      killSignal: "SIGINT",
      forceKillAfter: turboGrace
    }
  )
  const guard = yield* Effect.serviceOption(RunGuard)
  const spawn: ReturnType<RunGuardShape["spawn"]> = O.match(guard, {
    onNone: () => spawner.spawn(child),
    onSome: (owner) => owner.spawn({ child, command: command.value, signal: "SIGINT", grace: turboGrace })
  })
  // A run stopped while turbo runs notes that turbo run, its counts unknown, so its time is not lost from the record.
  const code = yield* Effect.gen(function* () {
    const handle = yield* spawn.pipe(
      Effect.mapError((cause) =>
        RepoError.make({ path: "turbo", message: `turbo could not be run: ${Formatter.format(cause)}` })
      )
    )
    // A child a signal stopped has no exit code: the platform fails, and the runner says so, naming the child.
    return yield* handle.exitCode.pipe(
      Effect.mapError((cause) =>
        RepoError.make({
          path: command.value,
          message: `${command.value} ended without an exit code, stopped by a signal: ${cause.message}`
        })
      ),
      Effect.tapError(() => noteTurbo({ command: command.value, args, placed, fresh: O.none(), stopped: true }))
    )
  }).pipe(Effect.onInterrupt(() => noteTurbo({ command: command.value, args, placed, fresh: O.none(), stopped: true })))
  const after = yield* checkRuns().pipe(
    Effect.catchTag("RepoError", (error) =>
      Console.error(`Check summary unavailable: ${error.message}`).pipe(Effect.as([]))
    )
  )
  const appeared = O.map(before, (known) =>
    A.filter(after, (entry) => !A.some(known, (old) => old.name === entry.name))
  )
  const fresh = yield* freshRecord({ appeared, args })
  const overlapped = O.filter(appeared, (records) => records.length > 1 && O.isNone(fresh))
  yield* noteTurbo({ command: command.value, args, placed, fresh, stopped: false })
  yield* keepTaskOutput({ fresh, choice, structuredPath })
  if (code !== 0) yield* reportFailures({ overlapped, fresh, before, structuredPath })
  yield* dropOwnLog({ ownsLog, unsummarized: O.isSome(overlapped) && code !== 0, structuredPath })
  yield* pruneRecords(after)
  if (code !== 0) return yield* CheckRunFailed.make({ code })
}, Effect.scoped)

/**
 * Runs a check command as a run of its own among the host's, retaining exactly its exit code even when the summary
 * cannot be read.
 *
 * @see {@link checkRunIn} for a run whose caller already counted it
 * @category programs
 */
export const checkRun = (args: ReadonlyArray<string>) => checkRunIn({ args })
