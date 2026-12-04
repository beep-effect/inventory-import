/**
 * What the host says about how wide a check run may go, read when the run starts: `TURBO_CONCURRENCY` and
 * `VITEST_MAX_WORKERS`, the host's budget file (`~/.config/beep/host-budget.json`), and the CPUs and memory this
 * process may use. The widths are chosen from these by `checkWidths` (`HostBudget.schema.ts`); the check runner is the
 * one reader, so every check that starts turbo is bounded the same way.
 *
 * It also counts the check runs on the host, so runs at the same time share its CPUs. A run is a file of its own under
 * `~/.cache/beep/host-runs/`, named `<pid>-<random>`, there from the run's start to its end. It counts while its
 * process is alive and it is under two hours old; a reader removes one that is not. Any tool on the host that bounds
 * itself by the host's budget writes its runs there too.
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

import { $I } from "../../internal/identity.ts"
import { HostBudgetFile, HostReadings, WidthText, WorkerCountText } from "./HostBudget.schema.ts"

/**
 * What the check runner asks of the host.
 *
 * @category services
 */
export interface HostBudgetShape {
  /** What the host says about a check run's widths, read anew each time a run starts. */
  readonly readings: Effect.Effect<HostReadings>
  /**
   * Counts this run among the host's check runs until the scope closes, and gives how many there are, this one too.
   * It is 1 when the runs cannot be counted.
   */
  readonly joined: Effect.Effect<number, never, Scope.Scope>
  /**
   * The check runs of other processes on the host that still count, by the rule `joined` counts by, without counting
   * this one. It is 0 when the runs cannot be counted.
   */
  readonly others: Effect.Effect<number>
}

/** How long a run's file counts when its process is still alive: no check runs this long. */
const runLifetime = Duration.hours(2)

/**
 * The host a check runs on, as far as how wide the run may go.
 *
 * @category services
 */
export class HostBudget extends Context.Service<HostBudget, HostBudgetShape>()($I.id("HostBudget")) {
  /**
   * The real host: the process's environment, the budget file under `$HOME`, and `node:os` for the CPUs (a CPU quota
   * and a cpuset are honoured) and the memory.
   */
  static readonly layer: Layer.Layer<HostBudget, never, FileSystem.FileSystem | Path.Path> = Layer.effect(
    HostBudget,
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path

      /** A variable's value when it is set and not empty. */
      const given = (name: string) =>
        Config.String(name).pipe(
          Config.option,
          Effect.map(O.filter(Str.isNonEmpty)),
          Effect.orElseSucceed(() => O.none<string>())
        )

      /** A variable read as a width its tool takes; one set to anything else is said and passed over. */
      const widthVariable = Effect.fnUntraced(function* (variable: {
        readonly name: string
        readonly schema: typeof WidthText | typeof WorkerCountText
        readonly expected: string
      }): Effect.fn.Return<O.Option<string>> {
        const { name, schema, expected } = variable
        const text = yield* given(name)
        if (O.isNone(text)) return O.none()
        const width = S.decodeOption(schema)(Str.trim(text.value))
        if (O.isNone(width)) yield* Console.error(`${name}=${text.value} is not ${expected}, so it is passed over.`)
        return width
      })

      /** The budget file under `$HOME`: missing or unreadable is passed over, and one that does not decode is said too. */
      const budgetFile = Effect.fnUntraced(function* (): Effect.fn.Return<O.Option<HostBudgetFile>> {
        const home = yield* given("HOME")
        if (O.isNone(home)) return O.none()
        const where = path.join(home.value, ".config", "beep", "host-budget.json")
        const text = yield* Effect.option(fs.readFileString(where))
        if (O.isNone(text)) return O.none()
        const file = S.decodeOption(S.fromJsonString(HostBudgetFile))(text.value)
        if (O.isNone(file)) yield* Console.error(`${where} is not a fleet-host-budget/v1 budget, so it is passed over.`)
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
        const file = yield* budgetFile()
        return HostReadings.make({
          turboVariable,
          vitestVariable,
          file,
          cpus: Math.max(1, Os.availableParallelism()),
          memoryBytes: Os.totalmem()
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
          Duration.isLessThan(DateTime.distance(modifiedAt, input.now), runLifetime)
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
        given("HOME"),
        O.map((home) => path.join(home, ".cache", "beep", "host-runs"))
      )

      const joined: HostBudgetShape["joined"] = Effect.gen(function* () {
        const where = yield* runsFolder
        if (O.isNone(where)) return 1
        const folder = where.value
        const random = yield* Random.nextIntBetween(0, 2_147_483_647)
        const own = `${Process.pid}-${random.toString(36)}`
        yield* Effect.acquireRelease(
          fs.makeDirectory(folder, { recursive: true }).pipe(
            Effect.andThen(fs.writeFileString(path.join(folder, own), "")),
            Effect.ignore({
              log: "Debug",
              message: "This run could not be counted among the host's, so others do not see it"
            })
          ),
          () =>
            fs.remove(path.join(folder, own)).pipe(
              Effect.ignore({
                log: "Debug",
                message: "This run's file could not be removed; it stops counting with its process"
              })
            )
        )
        const names = yield* fs.readDirectory(folder).pipe(Effect.orElseSucceed(() => []))
        const now = yield* DateTime.now
        const runs = yield* Effect.filter(names, (name) => going({ folder, name, now }), { concurrency: 1 })
        return Math.max(1, runs.length)
      }).pipe(Effect.withSpan("HostBudget.joined"))

      const others: HostBudgetShape["others"] = Effect.gen(function* () {
        const where = yield* runsFolder
        if (O.isNone(where)) return 0
        const folder = where.value
        const names = yield* fs.readDirectory(folder).pipe(Effect.orElseSucceed(() => []))
        const own = `${Process.pid}-`
        const started = yield* DateTime.now
        const now = DateTime.toEpochMillis(started)
        const runs = yield* Effect.filter(
          A.filter(names, (name) => !Str.startsWith(own)(name)),
          (name) => going({ folder, name, now }),
          { concurrency: 1 }
        )
        return runs.length
      }).pipe(Effect.withSpan("HostBudget.others"))

      return HostBudget.of({ readings, joined, others })
    })
  )

  /**
   * A host that says exactly `readings` and counts this run alone: for a test, so no width depends on the machine it
   * runs on.
   */
  static readonly layerOf = (host: HostReadings): Layer.Layer<HostBudget> =>
    Layer.sync(HostBudget, () => {
      const readings: HostBudgetShape["readings"] = Effect.succeed(host)
      const joined: HostBudgetShape["joined"] = Effect.succeed(1)
      const others: HostBudgetShape["others"] = Effect.succeed(0)
      return HostBudget.of({ readings, joined, others })
    })
}
