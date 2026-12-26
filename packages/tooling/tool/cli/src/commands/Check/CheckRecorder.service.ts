/**
 * The recorder of check runs: it runs a check as one recorded run, writing `Started` and `Ended` lines to the host's
 * records file (`~/.cache/beep/check-records/<host>.ndjson`), with a meter window open between them, and reads the
 * lines back for `check history`.
 *
 * **Details**
 *
 * The one thing not to break: recording never changes the check. Its value, failure, interruption, exit code and
 * output are what they would be without it, but for the one line the run prints when it ends; a record that cannot
 * be written is said in one sentence on standard error and passed over. A check on GitHub's runner records as one on
 * the workstation does, into the runner's cache home; what stays of it is the one line in the job's log.
 *
 * Each line is appended whole, in one write to a file opened for appending, so two runs that end at once never
 * interleave their lines. The file is under the cache home: `XDG_CACHE_HOME` when it is set, `$HOME/.cache` when
 * not. A hook step's child, whose `HOME` is a folder of its clone, records nothing of its own: the hook tells it the
 * recording that measures it, or that recording is off. Past `recordLimit` the file is moved to an archive beside it
 * before the next `Ended` line, and only the newest `archivesKept` archives stay; a move that fails (another run
 * moved it first) never keeps the `Ended` line out.
 *
 * The records also tell a run what it may come to hold. Before the run starts, the recorder reads the peaks of the
 * last runs of its kind and hands the largest on as `ExpectedPeak`, so a host with slots reserves that memory for it.
 * A kind with no measured run gets the fallback, `unmeasuredPeakKib`, and one whose runs are not known to have done
 * any work gets at least that.
 *
 * @packageDocumentation
 */

import * as Os from "node:os"
import * as Process from "node:process"

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Cause from "effect/Cause"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as FileSystem from "effect/FileSystem"
import * as Formatter from "effect/Formatter"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as Random from "effect/Random"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { Repo } from "../../Repo.service.ts"
import { onCi } from "../../internal/ci.ts"
import { $I } from "../../internal/identity.ts"
import { branchPaths } from "./CheckChange.task.ts"
import type { CoveredPaths, RunStart, RunSubject, TurboNote } from "./CheckRecord.schema.ts"
import {
  CheckRecordLine,
  CheckRecordText,
  RecordId,
  RunLabel,
  RunOutcome,
  archivesKept,
  coveredPathsOf,
  expectedPeakKib,
  labelVariable,
  ofAChange,
  recordLimit,
  recordVariable,
  recordedByVariable,
  runSentence
} from "./CheckRecord.schema.ts"
import { CheckRunFailed } from "./CheckSummary.schema.ts"
import { unmeasuredPeakKib } from "./HostBudget.schema.ts"
import { ExpectedPeak, HostBudget, setVariable } from "./HostBudget.service.ts"
import type { MeterWindow } from "./ProcessMeter.service.ts"
import { ProcessMeter } from "./ProcessMeter.service.ts"
import { ProcessTable } from "./ProcessTable.service.ts"

/**
 * The run being recorded in this fiber, which the check runner tells of each turbo run it makes.
 *
 * @category models
 */
export interface Recording {
  /** The run's id, which its two lines share. */
  readonly id: RecordId
  /** Adds one turbo run to the run's `Ended` line. */
  readonly note: (note: TurboNote) => Effect.Effect<void>
  /** Sets the paths the run's change covered on its `Ended` line, paths only; the last one given is kept. */
  readonly cover: (covered: CoveredPaths) => Effect.Effect<void>
}

/**
 * The run being recorded in this fiber, none outside a recorded run. A reference, so a reader of it (the check runner)
 * asks for no service and a test that records nothing provides nothing.
 *
 * @category services
 */
export const CurrentRecording = Context.Reference<O.Option<Recording>>($I.id("CurrentRecording"), {
  defaultValue: O.none
})

/**
 * What a command asks of the recorder.
 *
 * @category services
 */
export interface CheckRecorderShape {
  /**
   * Runs `self` as one recorded run, unchanged in value, failure and interruption: appends `Started`, opens a meter
   * window, provides `CurrentRecording`, then appends `Ended` with how it ended and prints one line. It records
   * nothing, and `self` runs as it is, when `BEEP_CHECK_RECORDED_BY` names a recording already measuring this tree, or
   * when `BEEP_CHECK_RECORD` is `0`.
   */
  readonly recorded: {
    /**
     * Data-last: the start first, for a pipe.
     *
     * **Example** (Recording a run in a pipe)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import { RunStart, RunSubject } from "./CheckRecord.schema.ts"
     * import type { CheckRecorderShape } from "./CheckRecorder.service.ts"
     * import { CheckRecorder } from "./CheckRecorder.service.ts"
     *
     * const start = RunStart.make({ subject: RunSubject.cases.Types.make({}), args: [], where: O.none() })
     * const twice = (recorder: CheckRecorderShape) => Effect.succeed(2).pipe(recorder.recorded(start))
     * Effect.service(CheckRecorder).pipe(Effect.flatMap(twice), Effect.provide(CheckRecorder.layerNone), Effect.runSync)
     * // => 2
     * ```
     */
    (start: RunStart): <A, E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
    /**
     * Data-first: the run and its start.
     *
     * **Example** (Recording one run)
     *
     * ```ts
     * import * as Effect from "effect/Effect"
     * import * as O from "effect/Option"
     * import { RunStart, RunSubject } from "./CheckRecord.schema.ts"
     * import type { CheckRecorderShape } from "./CheckRecorder.service.ts"
     * import { CheckRecorder } from "./CheckRecorder.service.ts"
     *
     * const start = RunStart.make({ subject: RunSubject.cases.Types.make({}), args: [], where: O.none() })
     * const thrice = (recorder: CheckRecorderShape) => recorder.recorded(Effect.succeed(3), start)
     * Effect.service(CheckRecorder).pipe(Effect.flatMap(thrice), Effect.provide(CheckRecorder.layerNone), Effect.runSync)
     * // => 3
     * ```
     */
    <A, E, R>(self: Effect.Effect<A, E, R>, start: RunStart): Effect.Effect<A, E, R>
  }
  /**
   * Every line of this host's file and its archives, oldest first, how many could not be read, the file, and how many
   * archives were read.
   */
  readonly lines: Effect.Effect<{
    readonly lines: ReadonlyArray<CheckRecordLine>
    readonly unread: number
    readonly file: string
    readonly archives: number
  }>
}

/** What the recorder reads from the environment each time a run starts. */
interface RecorderEnvironment {
  readonly recordedBy: O.Option<string>
  readonly record: O.Option<string>
  readonly label: O.Option<string>
  readonly ci: O.Option<string>
  readonly cacheHome: O.Option<string>
  readonly home: O.Option<string>
}

/** The environment a run starts in, as far as the recorder reads it. */
const environment: Effect.Effect<RecorderEnvironment> = Effect.all(
  {
    recordedBy: setVariable(recordedByVariable),
    record: setVariable(recordVariable),
    label: setVariable(labelVariable),
    ci: setVariable("CI"),
    cacheHome: setVariable("XDG_CACHE_HOME"),
    home: setVariable("HOME")
  },
  { concurrency: 1 }
)

/**
 * Whether a run starting in `env` is recorded: on every host, GitHub's runner included, but not inside a recording
 * that measures it, nor when turned off.
 */
const recordsRun = (env: RecorderEnvironment): boolean => O.isNone(env.recordedBy) && !O.contains(env.record, "0")

/** The peak the records name for a run of `subject`, in KiB, or the fallback where none was measured. */
const peakOrFallback = (input: {
  readonly lines: ReadonlyArray<CheckRecordLine>
  readonly subject: RunSubject
}): O.Option<number> => O.orElseSome(expectedPeakKib(input), () => unmeasuredPeakKib)

/** A sentence for whatever a recorder step failed with. */
const causeText = (cause: Cause.Cause<unknown>): string =>
  cause.pipe(
    Cause.findErrorOption,
    O.match({
      onNone: () =>
        cause.pipe(
          Cause.pretty,
          Str.split("\n"),
          A.head,
          O.getOrElse(() => "an unknown failure")
        ),
      onSome: (error) =>
        P.hasProperty(error, "message") && P.isString(error.message) && Str.isNonEmpty(error.message)
          ? error.message
          : Formatter.format(error)
    })
  )

/** How a run ended, from its exit: a check's failure keeps its exit code. */
const outcomeOf = <A, E>(exit: Exit.Exit<A, E>): RunOutcome =>
  Exit.match(exit, {
    onSuccess: () => RunOutcome.cases.Passed.make({}),
    onFailure: (cause) =>
      cause.pipe(
        Cause.findErrorOption,
        O.match({
          onSome: (error) =>
            CheckRunFailed.is(error)
              ? RunOutcome.cases.Failed.make({ code: error.code })
              : RunOutcome.cases.Stopped.make({ message: causeText(cause) }),
          onNone: () =>
            Cause.hasInterruptsOnly(cause)
              ? RunOutcome.cases.Interrupted.make({})
              : RunOutcome.cases.Stopped.make({ message: causeText(cause) })
        })
      )
  })

/** Says once, on standard error, that the run was not recorded and why; the run goes on as it is. */
const notRecorded = (what: string) => (cause: Cause.Cause<unknown>) =>
  Console.error(`${what} was not recorded: ${causeText(cause)}.`)

/** Archives of a host's file, by name: `<host>.<base-36 millis>-<base-36 random>.ndjson`. */
const archivePattern = (host: string) =>
  new RegExp(`^${Str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")(host)}\\.[0-9a-z]+-[0-9a-z]+\\.ndjson$`)

/** The recorder over a folder (or the cache home's), a host's name and a file's limit. */
const recorderAt = Effect.fnUntraced(function* (input: {
  readonly folder: O.Option<string>
  readonly host: string
  readonly limit: ByteSize.ByteSize
}): Effect.fn.Return<
  CheckRecorderShape,
  never,
  FileSystem.FileSystem | Path.Path | Repo | HostBudget | ProcessMeter | ProcessTable
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const repo = yield* Repo
  const budget = yield* HostBudget
  const meter = yield* ProcessMeter
  const table = yield* ProcessTable
  const fileName = `${input.host}.ndjson`
  const isArchive = (name: string) => archivePattern(input.host).test(name)

  /** The folder the host's records go in: the given one, or `<cache home>/beep/check-records`. */
  const folderOf = (env: RecorderEnvironment): O.Option<string> =>
    O.orElse(input.folder, () =>
      env.cacheHome.pipe(
        O.filter((home) => path.isAbsolute(home)),
        O.orElse(() => O.map(env.home, (home) => path.join(home, ".cache"))),
        O.map((cache) => path.join(cache, "beep", "check-records"))
      )
    )

  /** Appends one line whole: one write to a file opened for appending, so another run's line never cuts into it. */
  const append = Effect.fnUntraced(function* (line: {
    readonly folder: string
    readonly line: CheckRecordLine
  }): Effect.fn.Return<void, S.SchemaError | PlatformError.PlatformError> {
    const text = yield* CheckRecordText.encodeEffect(line.line)
    yield* fs.makeDirectory(line.folder, { recursive: true })
    yield* fs.writeFileString(path.join(line.folder, fileName), `${text}\n`, { flag: "a" })
  })

  /** Moves a file past its limit to an archive, and removes the archives past the newest `archivesKept`. */
  const rotate = Effect.fnUntraced(function* (folder: string): Effect.fn.Return<void, PlatformError.PlatformError> {
    const file = path.join(folder, fileName)
    const info = yield* Effect.option(fs.stat(file))
    if (O.isNone(info) || !ByteSize.isGreaterThan(info.value.size, input.limit)) return
    const now = yield* DateTime.now
    const random = yield* Random.nextIntBetween(0, 2_147_483_647)
    const archive = `${input.host}.${DateTime.toEpochMillis(now).toString(36)}-${random.toString(36)}.ndjson`
    yield* fs.rename(file, path.join(folder, archive))
    const names = yield* fs.readDirectory(folder)
    const archives = A.sort(A.filter(names, isArchive), Order.flip(Order.String))
    yield* Effect.forEach(A.drop(archives, archivesKept), (name) => fs.remove(path.join(folder, name)), {
      concurrency: 1,
      discard: true
    })
  })

  /** The run's `Started` line: what, where, when, and the host beside it. */
  const startedLine = Effect.fnUntraced(function* (run: {
    readonly start: RunStart
    readonly env: RecorderEnvironment
  }): Effect.fn.Return<CheckRecordLine.Started> {
    const { start, env } = run
    const now = yield* DateTime.now
    const random = yield* Random.nextIntBetween(0, 2_147_483_647)
    const id = RecordId.make(`${DateTime.toEpochMillis(now).toString(36)}-${random.toString(36)}`)
    const own = yield* Effect.option(table.self)
    const label = O.flatMap(env.label, (text) => RunLabel.decodeOption(text))
    if (O.isSome(env.label) && O.isNone(label))
      yield* Console.error(
        `${labelVariable}=${env.label.value} is not a label (lower-case letters, digits and dashes, at most 64), so the run is recorded without one.`
      )
    const where = yield* O.match(start.where, {
      onSome: (given) => Effect.succeed(given),
      onNone: () =>
        repo.run("git", ["rev-parse", "HEAD"]).pipe(
          Effect.map((answer) => ({
            worktree: repo.root,
            commit: answer.code === 0 ? O.some(Str.trim(answer.stdout)) : O.none<string>()
          })),
          Effect.orElseSucceed(() => ({ worktree: repo.root, commit: O.none<string>() }))
        )
    })
    const load = yield* meter.host
    const beside = yield* budget.others
    return CheckRecordLine.cases.Started.make({
      v: 1,
      id,
      pid: O.match(own, { onNone: () => Process.pid, onSome: (stat) => stat.pid }),
      startTicks: O.map(own, (stat) => stat.startTicks),
      host: input.host,
      ci: onCi(env.ci),
      label,
      subject: start.subject,
      worktree: where.worktree,
      commit: where.commit,
      args: start.args,
      at: now,
      beside,
      load
    })
  })

  /** Ends a recorded run: closes its window, moves a full file aside if it can, appends `Ended` and says it. */
  const endRun = Effect.fnUntraced(function* <A, E>(run: {
    readonly folder: string
    readonly started: CheckRecordLine.Started
    readonly window: MeterWindow
    readonly notes: Ref.Ref<ReadonlyArray<TurboNote>>
    readonly covered: Ref.Ref<O.Option<CoveredPaths>>
    readonly exit: Exit.Exit<A, E>
  }): Effect.fn.Return<void, S.SchemaError | PlatformError.PlatformError> {
    const reading = yield* run.window.end
    const ended = CheckRecordLine.cases.Ended.make({
      v: 1,
      id: run.started.id,
      at: yield* DateTime.now,
      outcome: outcomeOf(run.exit),
      cpu: reading.cpu,
      memory: reading.memory,
      host: reading.host,
      besideMost: reading.besideMost,
      turbo: yield* Ref.get(run.notes),
      covered: yield* Ref.get(run.covered)
    })
    // Rotation is best effort and apart from the append: when another run ending at once moved the file first, or
    // the folder refuses the move, the Ended line still goes in.
    yield* rotate(run.folder).pipe(
      Effect.ignore({ log: "Debug", message: "The full records file was not moved aside; the next run tries again" })
    )
    yield* append({ folder: run.folder, line: ended })
    yield* Console.log(runSentence({ started: run.started, ended }))
  })

  /** One run, recorded: everything but `self` itself runs uninterrupted, so an interrupted run still writes `Ended`. */
  const recordedRun = Effect.fnUntraced(function* <A, E, R>(run: {
    readonly self: Effect.Effect<A, E, R>
    readonly start: RunStart
    readonly restore: <AX, EX, RX>(effect: Effect.Effect<AX, EX, RX>) => Effect.Effect<AX, EX, RX>
  }): Effect.fn.Return<A, E, R> {
    const { self, start, restore } = run
    const env = yield* environment
    if (!recordsRun(env)) return yield* restore(self)
    const folder = folderOf(env)
    if (O.isNone(folder)) {
      yield* Console.error("This run was not recorded: there is no HOME to keep its record under.")
      return yield* restore(self)
    }
    const begun = yield* startedLine({ start, env }).pipe(
      Effect.tap((started) => append({ folder: folder.value, line: started })),
      Effect.asSome,
      Effect.catchCause((cause) => cause.pipe(notRecorded("This run"), Effect.as(O.none<CheckRecordLine.Started>())))
    )
    if (O.isNone(begun)) return yield* restore(self)
    const started = begun.value
    const notes = yield* Ref.make<ReadonlyArray<TurboNote>>(A.empty())
    const covered = yield* Ref.make(O.none<CoveredPaths>())
    // A run of the whole tree keeps the branch's paths against main, read at its start; a run of a change says its own.
    if (!started.ci && !ofAChange(started.subject))
      yield* branchPaths().pipe(
        Effect.flatMap((paths) => Ref.set(covered, O.some(coveredPathsOf(paths)))),
        Effect.provideService(Repo, repo),
        Effect.ignore({ log: "Debug", message: "The branch's paths were not read; the run keeps none" })
      )
    const scope = yield* Scope.make()
    const window = yield* meter.open.pipe(Scope.provide(scope))
    const recording: Recording = {
      id: started.id,
      note: (note) => Ref.update(notes, A.append(note)),
      cover: (paths) => Ref.set(covered, O.some(paths))
    }
    // What this run may come to hold, from the runs before it: the budget admits it beside others by it.
    const before = yield* lines
    const peakKib = peakOrFallback({ lines: before.lines, subject: started.subject })
    const counted = self.pipe(
      Effect.provideService(CurrentRecording, O.some(recording)),
      Effect.provideService(ExpectedPeak, peakKib)
    )
    const exit = yield* Effect.exit(restore(counted))
    yield* endRun({ folder: folder.value, started, window, notes, covered, exit }).pipe(
      Effect.catchCause(notRecorded(`The end of run ${started.id}`)),
      Effect.ensuring(Scope.close(scope, Exit.void))
    )
    return yield* exit
  })

  const recorded: CheckRecorderShape["recorded"] = dual(
    2,
    <A, E, R>(self: Effect.Effect<A, E, R>, start: RunStart): Effect.Effect<A, E, R> =>
      Effect.uninterruptibleMask((restore) => recordedRun({ self, start, restore }))
  )

  const lines: CheckRecorderShape["lines"] = Effect.gen(function* () {
    const env = yield* environment
    const folder = O.getOrElse(folderOf(env), () => path.join(".cache", "beep", "check-records"))
    const file = path.join(folder, fileName)
    const names = yield* fs.readDirectory(folder).pipe(Effect.orElseSucceed(() => A.empty<string>()))
    const archives = A.sort(A.filter(names, isArchive), Order.String)
    const files = [...archives, ...(A.contains(names, fileName) ? [fileName] : [])]
    const texts = yield* Effect.forEach(
      files,
      (name) => fs.readFileString(path.join(folder, name)).pipe(Effect.orElseSucceed(() => "")),
      { concurrency: 1 }
    )
    const written = A.filter(
      A.flatMap(texts, (text) => Str.split("\n")(text)),
      (line) => Str.isNonEmpty(Str.trim(line))
    )
    const decoded = A.map(written, (line) => CheckRecordText.decodeOption(line))
    return { lines: A.getSomes(decoded), unread: A.filter(decoded, O.isNone).length, file, archives: archives.length }
  })

  return { recorded, lines }
})

/**
 * Records check runs on the host they run on.
 *
 * @category services
 */
export class CheckRecorder extends Context.Service<CheckRecorder, CheckRecorderShape>()($I.id("CheckRecorder")) {
  /**
   * The real host: `<cache home>/beep/check-records/<hostname>.ndjson`, the cache home being `XDG_CACHE_HOME` or
   * `$HOME/.cache`.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<
    CheckRecorder,
    never,
    FileSystem.FileSystem | Path.Path | Repo | HostBudget | ProcessMeter | ProcessTable
  > = recorderAt({ folder: O.none(), host: Os.hostname(), limit: recordLimit }).pipe(
    Effect.map(CheckRecorder.of),
    Layer.effect(CheckRecorder)
  )

  /**
   * Records into `folder` and nowhere else, under a fixed host name and, when given, a smaller file limit: for a test.
   *
   * @category layers
   */
  static readonly layerAt = (input: {
    readonly folder: string
    readonly host: string
    readonly limit?: ByteSize.ByteSize
  }): Layer.Layer<
    CheckRecorder,
    never,
    FileSystem.FileSystem | Path.Path | Repo | HostBudget | ProcessMeter | ProcessTable
  > =>
    recorderAt({ folder: O.some(input.folder), host: input.host, limit: input.limit ?? recordLimit }).pipe(
      Effect.map(CheckRecorder.of),
      Layer.effect(CheckRecorder)
    )

  /**
   * Records nothing: every run goes as it is and prints no line, and there are no lines to read. For a test of a
   * command that records, so its output is the same on every machine and nothing is written outside its folder.
   *
   * @category layers
   */
  static readonly layerNone: Layer.Layer<CheckRecorder> = Layer.sync(CheckRecorder, () => {
    const recorded: CheckRecorderShape["recorded"] = dual(
      2,
      <A, E, R>(self: Effect.Effect<A, E, R>, _start: RunStart): Effect.Effect<A, E, R> => self
    )
    const lines: CheckRecorderShape["lines"] = Effect.succeed({ lines: [], unread: 0, file: "", archives: 0 })
    return CheckRecorder.of({ recorded, lines })
  })
}

/**
 * Runs `self` as one recorded run, by the recorder the command is given: what each recorded check command wraps its
 * work in.
 *
 * @category combinators
 */
export const recordedAs: {
  /**
   * Data-last: the start first, for a pipe.
   *
   * **Example** (Recording a command's work in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { RunStart, RunSubject } from "./CheckRecord.schema.ts"
   * import { CheckRecorder, recordedAs } from "./CheckRecorder.service.ts"
   *
   * const start = RunStart.make({ subject: RunSubject.cases.Packages.make({}), args: [], where: O.none() })
   * Effect.succeed(4).pipe(recordedAs(start), Effect.provide(CheckRecorder.layerNone), Effect.runSync)
   * // => 4
   * ```
   */
  (start: RunStart): <A, E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R | CheckRecorder>
  /**
   * Data-first: the work and its start.
   *
   * **Example** (Recording a command's work)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { RunStart, RunSubject } from "./CheckRecord.schema.ts"
   * import { CheckRecorder, recordedAs } from "./CheckRecorder.service.ts"
   *
   * const start = RunStart.make({ subject: RunSubject.cases.Packages.make({}), args: [], where: O.none() })
   * const work = Effect.succeed(5)
   * recordedAs(work, start).pipe(Effect.provide(CheckRecorder.layerNone), Effect.runSync)
   * // => 5
   * ```
   */
  <A, E, R>(self: Effect.Effect<A, E, R>, start: RunStart): Effect.Effect<A, E, R | CheckRecorder>
} = dual(2, <A, E, R>(self: Effect.Effect<A, E, R>, start: RunStart): Effect.Effect<A, E, R | CheckRecorder> =>
  CheckRecorder.pipe(
    Effect.service,
    Effect.flatMap((recorder) => recorder.recorded(self, start))
  )
)

/**
 * Runs `self` as one recorded run when a recorder is given, and as it is when none is: for a program some callers
 * run without one (the pre-push check, which `pr ready` also runs).
 *
 * @category combinators
 */
export const recordedWhenGiven: {
  /**
   * Data-last: the start first, for a pipe.
   *
   * **Example** (Running unrecorded when no recorder is given)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { RunStart, RunSubject } from "./CheckRecord.schema.ts"
   * import { recordedWhenGiven } from "./CheckRecorder.service.ts"
   *
   * const start = RunStart.make({ subject: RunSubject.cases.Proofs.make({ nightly: false }), args: [], where: O.none() })
   * Effect.succeed(6).pipe(recordedWhenGiven(start), Effect.runSync)
   * // => 6
   * ```
   */
  (start: RunStart): <A, E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  /**
   * Data-first: the program and its start.
   *
   * **Example** (Running a program with no recorder)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { RunStart, RunSubject } from "./CheckRecord.schema.ts"
   * import { recordedWhenGiven } from "./CheckRecorder.service.ts"
   *
   * const start = RunStart.make({ subject: RunSubject.cases.Proofs.make({ nightly: false }), args: [], where: O.none() })
   * const program = Effect.succeed(7)
   * recordedWhenGiven(program, start).pipe(Effect.runSync)
   * // => 7
   * ```
   */
  <A, E, R>(self: Effect.Effect<A, E, R>, start: RunStart): Effect.Effect<A, E, R>
} = dual(2, <A, E, R>(self: Effect.Effect<A, E, R>, start: RunStart): Effect.Effect<A, E, R> =>
  CheckRecorder.pipe(
    Effect.serviceOption,
    Effect.flatMap(O.match({ onNone: () => self, onSome: (recorder) => recorder.recorded(self, start) }))
  )
)

/**
 * Runs `self` with the memory a run of `subject` is expected to hold as its `ExpectedPeak`: for a run that joins the
 * host before its recording starts (a push). With no recorder given, or no measured run, it is the fallback.
 *
 * @category combinators
 */
export const expectingPeakOf: {
  /**
   * Data-last: the subject first, for a pipe.
   *
   * **Example** (Expecting the fallback when no recorder is given)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { RunSubject } from "./CheckRecord.schema.ts"
   * import { expectingPeakOf } from "./CheckRecorder.service.ts"
   * import { ExpectedPeak } from "./HostBudget.service.ts"
   *
   * const expected = Effect.service(ExpectedPeak).pipe(expectingPeakOf(RunSubject.cases.Types.make({})), Effect.runSync)
   * expected.pipe(O.isSome)
   * // => true
   * ```
   */
  (subject: RunSubject): <A, E, R>(self: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  /**
   * Data-first: the program and its subject.
   *
   * **Example** (Expecting the fallback in KiB)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import { RunSubject } from "./CheckRecord.schema.ts"
   * import { expectingPeakOf } from "./CheckRecorder.service.ts"
   * import { ExpectedPeak } from "./HostBudget.service.ts"
   *
   * const expected = expectingPeakOf(Effect.service(ExpectedPeak), RunSubject.cases.Types.make({}))
   * expected.pipe(Effect.runSync, O.getOrNull)
   * // => 12582912
   * ```
   */
  <A, E, R>(self: Effect.Effect<A, E, R>, subject: RunSubject): Effect.Effect<A, E, R>
} = dual(2, <A, E, R>(self: Effect.Effect<A, E, R>, subject: RunSubject): Effect.Effect<A, E, R> =>
  CheckRecorder.pipe(
    Effect.serviceOption,
    Effect.flatMap(
      O.match({
        onNone: () => Effect.succeed(A.empty<CheckRecordLine>()),
        onSome: (recorder) => Effect.map(recorder.lines, (read) => read.lines)
      })
    ),
    Effect.flatMap((lines) => Effect.provideService(self, ExpectedPeak, peakOrFallback({ lines, subject })))
  )
)

/**
 * Tells the run being recorded in this fiber the paths its change covered, kept as `coveredPathsOf` keeps them; outside
 * a recorded run it does nothing. Paths only: what a file holds is never read for it.
 *
 * **Example** (Telling a run its paths)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { coverRecording } from "./CheckRecorder.service.ts"
 *
 * coverRecording(["docs/index.md"]).pipe(Effect.runSync)
 * // => undefined
 * ```
 *
 * @category programs
 */
export const coverRecording = (changed: ReadonlyArray<string>): Effect.Effect<void> =>
  CurrentRecording.pipe(
    Effect.flatMap(
      O.match({ onNone: () => Effect.void, onSome: (recording) => recording.cover(coveredPathsOf(changed)) })
    )
  )
