/**
 * What the host says about how wide a check run may go, read when the run starts: `TURBO_CONCURRENCY` and
 * `VITEST_MAX_WORKERS`, the host's budget file (`~/.config/beep/host-budget.json`), and the CPUs and memory this
 * process may use. The widths are chosen from these by `checkWidths` (`HostBudget.schema.ts`); the check runner is the
 * one reader, so every check that starts turbo is bounded the same way.
 *
 * **Details**
 *
 * It also counts the check runs on the host, so runs at the same time share its CPUs. A run is a file of its own under
 * `~/.cache/beep/host-runs/`, named `<pid>-<random>`, there from the run's start to its end. It counts while its
 * process is alive and it is under two hours old; a reader removes one that is not. Any tool on the host that bounds
 * itself by the host's budget writes its runs there too.
 *
 * A run started by another that is already counted is counted as that one: the pre-push hook is one run for the whole
 * push, and its steps, which run with a home of their own, are told the push's run file (`BEEP_HOST_RUN`) and the
 * budget file (`BEEP_HOST_BUDGET`) by path. A step writes no run file of its own while the push's still counts. The
 * two ceilings (`BEEP_TURBO_CEILING`, `BEEP_VITEST_CEILING`) are read here too, for `ceilingWidths`.
 *
 * It reads the host's memory too, from `/proc/meminfo` (`MemTotal`, `MemAvailable`, `SwapFree`), anew each time it
 * is asked, so a run waiting for memory sees it return; and `BEEP_MEMORY_FLOOR_GIB` and `CI`, from which the runner
 * chooses the floor a run waits above (`memoryFloorOf`).
 *
 * The one thing not to break: nothing here fails a check. A variable that is not a width and a budget file that is
 * missing, unreadable or not `fleet-host-budget/v1` are passed over (the two that are wrong with a sentence), and the
 * next source gives the width; and a run that cannot be counted is taken as the only one.
 *
 * @packageDocumentation
 */

import * as Os from "node:os"
import * as Process from "node:process"

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Random from "effect/Random"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import { onCi } from "../../internal/ci.ts"
import { $I } from "../../internal/identity.ts"
import {
  CeilingText,
  HostBudgetFile,
  HostReadings,
  HostRun,
  MemoryFloorText,
  RunFileName,
  WidthText,
  WorkerCountText,
  hostVariables,
  runsFolderName,
  uncountedRun
} from "./HostBudget.schema.ts"
import type { HostMemory } from "./ProcessTable.schema.ts"
import { hostMemoryOf } from "./ProcessTable.schema.ts"

/**
 * What the check runner asks of the host.
 *
 * @category services
 */
export interface HostBudgetShape {
  /**
   * What the host says about a check run's widths, read anew each time a run starts: the two width variables, the two
   * ceilings, and the budget file, looked for at `BEEP_HOST_BUDGET` when that is an absolute path (one that is not is
   * said and passed over) and otherwise at the budget file under the home, with where it was looked for.
   */
  readonly readings: Effect.Effect<HostReadings>
  /**
   * Counts this run among the host's check runs until the scope closes, and gives how many there are, this one too,
   * and the run file that counts it. When `BEEP_HOST_RUN` names, by an absolute path, a run still going (a push), this
   * run is counted as that one and writes no file of its own; otherwise it writes `<pid>-<random>` beside that file,
   * or in the runs folder under the home when the variable is not set or names no run file in a folder named
   * `runsFolderName`. It is one run with no file when the runs cannot be counted.
   */
  readonly joined: Effect.Effect<HostRun, never, Scope.Scope>
  /**
   * The check runs of other processes on the host that still count, by the rule `joined` counts by, without counting
   * this one or the run `BEEP_HOST_RUN` names, which this one is counted as. It is 0 when the runs cannot be counted.
   */
  readonly others: Effect.Effect<number>
  /**
   * The host's memory now, read anew each time: its total, what is available and the swap that is free. None where
   * `/proc/meminfo` cannot be read, and a run is then held by no floor.
   */
  readonly memory: Effect.Effect<O.Option<HostMemory>>
}

/** How long a run's file counts when its process is still alive: no check runs this long. */
const runLifetime = Duration.hours(2)

/** The host's memory from the `meminfo` of the `/proc` at `procRoot`, read anew each time; none where it cannot be. */
const memoryAt = Effect.fn("HostBudget.memory")(function* (
  procRoot: string
): Effect.fn.Return<O.Option<HostMemory>, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const text = yield* Effect.option(fs.readFileString(path.join(procRoot, "meminfo")))
  return O.flatMap(text, hostMemoryOf)
})

/**
 * An environment variable's value when it is set and not empty; none when it is not, or cannot be read.
 *
 * @category programs
 */
export const setVariable = (name: string): Effect.Effect<O.Option<string>> =>
  Config.String(name).pipe(
    Config.option,
    Effect.map(O.filter(Str.isNonEmpty)),
    Effect.orElseSucceed(() => O.none<string>())
  )

/**
 * The host a check runs on, as far as how wide the run may go.
 *
 * @category services
 */
export class HostBudget extends Context.Service<HostBudget, HostBudgetShape>()($I.id("HostBudget")) {
  /**
   * The real host: the process's environment, the budget file under `$HOME`, `node:os` for the CPUs (a CPU quota and
   * a cpuset are honoured) and the memory, and `/proc/meminfo` for the memory available and the swap free.
   */
  static readonly layer: Layer.Layer<HostBudget, never, FileSystem.FileSystem | Path.Path> = Layer.effect(
    HostBudget,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path

      /** A variable read as a width its tool takes; one set to anything else is said and passed over. */
      const widthVariable = Effect.fnUntraced(function* (variable: {
        readonly name: string
        readonly schema: typeof WidthText | typeof WorkerCountText | typeof CeilingText | typeof MemoryFloorText
        readonly expected: string
      }): Effect.fn.Return<O.Option<string>> {
        const { name, schema, expected } = variable
        const text = yield* setVariable(name)
        if (O.isNone(text)) return O.none()
        const width = S.decodeOption(schema)(Str.trim(text.value))
        if (O.isNone(width)) yield* Console.error(`${name}=${text.value} is not ${expected}, so it is passed over.`)
        return width
      })

      /** A variable naming a file by its absolute path; one set to a relative path is said and passed over. */
      const absolute = Effect.fnUntraced(function* (name: string): Effect.fn.Return<O.Option<string>> {
        const text = yield* setVariable(name)
        if (O.isNone(text) || path.isAbsolute(text.value)) return text
        yield* Console.error(`${name}=${text.value} is not an absolute path, so it is passed over.`)
        return O.none()
      })

      /** Where the budget file is looked for: `BEEP_HOST_BUDGET`, else under `$HOME`; none without either. */
      const budgetPath = Effect.fnUntraced(function* (): Effect.fn.Return<O.Option<string>> {
        const named = yield* absolute(hostVariables.budget)
        if (O.isSome(named)) return named
        const home = yield* setVariable("HOME")
        return O.map(home, (folder) => path.join(folder, ".config", "beep", "host-budget.json"))
      })

      /** The budget file at `where`: missing or unreadable is passed over, and one that does not decode is said too. */
      const budgetFile = Effect.fnUntraced(function* (
        where: O.Option<string>
      ): Effect.fn.Return<O.Option<HostBudgetFile>> {
        if (O.isNone(where)) return O.none()
        const text = yield* Effect.option(fs.readFileString(where.value))
        if (O.isNone(text)) return O.none()
        const file = HostBudgetFile.FromJson.decodeOption(text.value)
        if (O.isNone(file))
          yield* Console.error(`${where.value} is not a fleet-host-budget/v1 budget, so it is passed over.`)
        return file
      })

      const readings: HostBudgetShape["readings"] = Effect.gen(function* () {
        const turboVariable = yield* widthVariable({
          name: "TURBO_CONCURRENCY",
          schema: WidthText,
          expected: "a width (a count of at least 1, or a percentage such as 50%)"
        })
        // Vitest reads this variable with Number.parseInt, so a percentage would start that many workers.
        const vitestVariable = yield* widthVariable({
          name: "VITEST_MAX_WORKERS",
          schema: WorkerCountText,
          expected: "a worker count (a count of at least 1; vitest reads no percentage here)"
        })
        const turboCeiling = yield* widthVariable({
          name: hostVariables.turboCeiling,
          schema: CeilingText,
          expected: "a ceiling (a count of at least 1, and no percentage)"
        })
        const vitestCeiling = yield* widthVariable({
          name: hostVariables.vitestCeiling,
          schema: CeilingText,
          expected: "a ceiling (a count of at least 1, and no percentage)"
        })
        const memoryFloor = yield* widthVariable({
          name: hostVariables.memoryFloor,
          schema: MemoryFloorText,
          expected: "a memory floor (GiB as a number, such as 24 or 12.5; 0 turns it off)"
        })
        const ciVariable = yield* setVariable("CI")
        const pushRun = yield* setVariable(hostVariables.run)
        const where = yield* budgetPath()
        const file = yield* budgetFile(where)
        return HostReadings.make({
          turboVariable,
          vitestVariable,
          file,
          cpus: Math.max(1, Os.availableParallelism()),
          memoryBytes: Os.totalmem(),
          turboCeiling,
          vitestCeiling,
          budgetPath: where,
          memoryFloor,
          ci: onCi(ciVariable),
          pushStep: O.isSome(pushRun)
        })
      }).pipe(Effect.withSpan("HostBudget.readings"))

      /** Whether a process of this user is alive: signal 0, which stops nothing, reaches it. */
      const alive = (pid: number) =>
        Effect.try({ try: () => Process.kill(pid, 0), catch: () => "not reached" as const }).pipe(Effect.isSuccess)

      /** Whether the run file `name` in `folder` is a run still going; one that is not is removed. */
      const going = Effect.fnUntraced(function* (input: {
        readonly folder: string
        readonly name: string
        readonly now: DateTime.Utc
      }): Effect.fn.Return<boolean> {
        const file = path.join(input.folder, input.name)
        const pid = O.flatMap(A.head(Str.split("-")(input.name)), S.decodeOption(S.NumberFromString.check(S.isInt())))
        const modified = yield* fs.stat(file).pipe(
          Effect.map((info) => O.flatMap(info.mtime, S.decodeOption(S.DateTimeUtcFromDate))),
          Effect.orElseSucceed(() => O.none<DateTime.Utc>())
        )
        const young = O.exists(modified, (modifiedAt) =>
          modifiedAt.pipe(DateTime.distance(input.now), Duration.isLessThan(runLifetime))
        )
        const counted = young && O.isSome(pid) && (yield* alive(pid.value))
        if (!counted)
          yield* fs
            .remove(file)
            .pipe(Effect.ignore({ log: "Debug", message: "A run file that no longer counts could not be removed" }))
        return counted
      })

      /** The folder of the host's run files, under `$HOME`; none without a home. */
      const runsFolder = Effect.map(
        setVariable("HOME"),
        O.map((home) => path.join(home, ".cache", "beep", runsFolderName))
      )

      /**
       * The run file `BEEP_HOST_RUN` names, by its folder and its name, when it is an absolute path to a file named as a
       * run is in a folder named as the host's runs are. Any other value is said and passed over: the runs folder is
       * swept of what no longer counts, so a value naming some other folder would sweep that one.
       */
      const parentRun = Effect.flatMap(absolute(hostVariables.run), (named) =>
        O.match(named, {
          onNone: () => Effect.succeed(O.none<{ readonly folder: string; readonly name: string }>()),
          onSome: (file) => {
            const folder = path.dirname(file)
            const name = path.basename(file)
            return path.basename(folder) === runsFolderName && RunFileName.is(name)
              ? Effect.succeedSome({ folder, name })
              : Console.error(
                  `${hostVariables.run}=${file} is not a run file in a ${runsFolderName} folder, so it is passed over.`
                ).pipe(Effect.as(O.none<{ readonly folder: string; readonly name: string }>()))
          }
        })
      )

      /** The folder runs are counted in: the one `BEEP_HOST_RUN`'s file is in, else the one under `$HOME`. */
      const countedIn = Effect.fnUntraced(function* (
        parent: O.Option<{ readonly folder: string }>
      ): Effect.fn.Return<O.Option<string>> {
        return O.isSome(parent) ? O.some(parent.value.folder) : yield* runsFolder
      })

      /** Writes this run's own file in `folder` until the scope closes; its path, when it could be written. */
      const ownRun = Effect.fnUntraced(function* (
        folder: string
      ): Effect.fn.Return<O.Option<string>, never, Scope.Scope> {
        const random = yield* Random.nextIntBetween(0, 2_147_483_647)
        const file = path.join(folder, `${Process.pid}-${random.toString(36)}`)
        return yield* Effect.acquireRelease(
          fs.makeDirectory(folder, { recursive: true }).pipe(
            Effect.andThen(fs.writeFileString(file, "")),
            Effect.as(O.some(file)),
            Effect.orElseSucceed(() => O.none<string>()),
            Effect.tap((written) =>
              O.isNone(written)
                ? Effect.logDebug("This run could not be counted among the host's, so others do not see it")
                : Effect.void
            )
          ),
          (written) =>
            O.isNone(written)
              ? Effect.void
              : fs.remove(file).pipe(
                  Effect.ignore({
                    log: "Debug",
                    message: "This run's file could not be removed; it stops counting with its process"
                  })
                )
        )
      })

      const joined: HostBudgetShape["joined"] = Effect.gen(function* () {
        const parent = yield* parentRun
        const where = yield* countedIn(parent)
        if (O.isNone(where)) return uncountedRun
        const folder = where.value
        const now = yield* DateTime.now
        // A run the push still counts: this one is counted as it, and writes nothing of its own.
        const asParent =
          O.isSome(parent) && (yield* going({ folder, name: parent.value.name, now }))
            ? O.some(path.join(folder, parent.value.name))
            : O.none<string>()
        const file = O.isSome(asParent) ? asParent : yield* ownRun(folder)
        const names = yield* fs.readDirectory(folder).pipe(Effect.orElseSucceed(() => []))
        const runs = yield* Effect.filter(names, (name) => going({ folder, name, now }), { concurrency: 1 })
        return HostRun.make({ runs: Math.max(1, runs.length), file })
      }).pipe(Effect.withSpan("HostBudget.joined"))

      const others: HostBudgetShape["others"] = Effect.gen(function* () {
        const parent = yield* parentRun
        const where = yield* countedIn(parent)
        if (O.isNone(where)) return 0
        const folder = where.value
        const names = yield* fs.readDirectory(folder).pipe(Effect.orElseSucceed(() => []))
        const own = `${Process.pid}-`
        const counted = (name: string) =>
          !Str.startsWith(own)(name) && !O.exists(parent, (named) => named.name === name)
        const now = yield* DateTime.now
        const runs = yield* Effect.filter(A.filter(names, counted), (name) => going({ folder, name, now }), {
          concurrency: 1
        })
        return runs.length
      }).pipe(Effect.withSpan("HostBudget.others"))

      const memory: HostBudgetShape["memory"] = memoryAt("/proc").pipe(
        Effect.provideService(FileSystem.FileSystem, fs),
        Effect.provideService(Path.Path, path)
      )

      return HostBudget.of({ readings, joined, others, memory })
    })
  )

  /**
   * The real host but for its memory, read from the `meminfo` of the `/proc` at `procRoot`: for a test, a folder whose
   * `meminfo` it writes, and writes again to make memory return.
   */
  static readonly layerAt = (input: {
    readonly procRoot: string
  }): Layer.Layer<HostBudget, never, FileSystem.FileSystem | Path.Path> =>
    Layer.effect(
      HostBudget,
      Effect.gen(function* () {
        const real = yield* HostBudget
        const services = yield* Effect.context<FileSystem.FileSystem | Path.Path>()
        const readings: HostBudgetShape["readings"] = real.readings
        const joined: HostBudgetShape["joined"] = real.joined
        const others: HostBudgetShape["others"] = real.others
        const memory: HostBudgetShape["memory"] = memoryAt(input.procRoot).pipe(Effect.provideContext(services))
        return HostBudget.of({ readings, joined, others, memory })
      })
    ).pipe(Layer.provide(HostBudget.layer))

  /**
   * A host that says exactly `readings` and counts this run alone: for a test, so no width depends on the machine it
   * runs on. Its memory is none, so no floor holds a run.
   */
  static readonly layerOf = (host: HostReadings): Layer.Layer<HostBudget> =>
    Layer.sync(HostBudget, () => {
      const readings: HostBudgetShape["readings"] = Effect.succeed(host)
      const joined: HostBudgetShape["joined"] = Effect.succeed(uncountedRun)
      const others: HostBudgetShape["others"] = Effect.succeed(0)
      const memory: HostBudgetShape["memory"] = Effect.succeedNone
      return HostBudget.of({ readings, joined, others, memory })
    })
}
