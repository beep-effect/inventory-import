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
 * On a host with slots the run file also holds the most memory the run expects to hold (`ExpectedPeak`), and whether it
 * has started (`RunClaim`). A run with a slot starts beside others only when that fits in what they will leave, and
 * writes that it has started before it does, so two runs never count the same free memory. A reservation ends with its
 * file, which counts only while its process is alive. The wait for a slot and the one for memory end after an hour
 * together, and the run then goes ahead beside the others; the runner's own memory floor may still hold it.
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
import * as Clock from "effect/Clock"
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
import * as Result from "effect/Result"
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
  RunClaim,
  RunFileName,
  WidthText,
  WorkerCountText,
  hostVariables,
  runsFolderName,
  uncountedRun,
  unmeasuredPeakKib
} from "./HostBudget.schema.ts"
import type { HostMemory, ProcStat } from "./ProcessTable.schema.ts"
import { hostMemoryOf, treeOf } from "./ProcessTable.schema.ts"
import { ProcessTable } from "./ProcessTable.service.ts"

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
   * Registers before any lease or memory wait. Off CI, a budget with CPU counts admits the oldest runs first.
   * The scope owns the registration through waiting and running. Returns the live count, including this run,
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

/** The birth time of a live run whose file could not be read: it may hold a slot, so it counts ahead of every other. */
const unreadBorn = 0

/** How many readings in a row a waiting run may miss, five seconds apart, before it starts on shared widths. */
const missedLimit = 12

/** How long an empty run file is taken for one still being written. */
const claimWrittenWithin = Duration.toMillis(Duration.seconds(10))

/** How long a run waits for a slot before it starts on shared widths. */
const slotWaitMillis = Duration.toMillis(Duration.hours(1))

/** How often a waiting run says that it still waits. */
const noticeMillis = Duration.toMillis(Duration.minutes(5))

/** The process a run file is named after; none when its name does not start with a process id. */
const pidOf = (name: string): O.Option<number> =>
  A.head(Str.split("-")(name)).pipe(
    O.flatMap(S.decodeOption(S.NumberFromString.check(S.isInt()))),
    O.filter((pid) => pid > 0)
  )

/** Whether a process of this user is alive: signal 0, which stops nothing, reaches it. */
const alive = (pid: number): Effect.Effect<boolean> =>
  Effect.try({ try: () => Process.kill(pid, 0), catch: () => "not reached" as const }).pipe(Effect.isSuccess)

/** When a run file was last refreshed and when it was made, falling back to the refresh; none without a time. */
const fileTimes = (info: FileSystem.File.Info): O.Option<{ readonly modified: number; readonly born: number }> =>
  O.map(info.mtime, (date) => {
    const modified = date.getTime()
    const born = O.match(info.birthtime, { onNone: () => modified, onSome: (made) => made.getTime() || modified })
    return { modified, born }
  })

/** How many runs a listing counts, this one too: one when the runs could not be listed. */
const runsIn = (live: O.Option<ReadonlyArray<HostRun.Registration>>): number =>
  O.match(live, { onNone: () => 1, onSome: (entries) => Math.max(1, entries.length) })

/** What a waiting run knows after a reading of the queue. */
interface QueueReading {
  readonly live: ReadonlyArray<HostRun.Registration>
  readonly runs: O.Option<number>
  readonly ahead: O.Option<number>
  readonly missed: number
}

/** How a wait ends: whether the run holds a slot, and the start and the end of the sentence that says so. */
interface WaitEnd {
  readonly admitted: boolean
  readonly why: string
  readonly how: string
}

const registryUnavailable: WaitEnd = {
  admitted: false,
  why: "Host registry unavailable. Starting",
  how: " with shared widths."
}
const slotFree: WaitEnd = { admitted: true, why: "Host slot available. Starting", how: "." }
const memoryFree: WaitEnd = { admitted: true, why: "Memory for this run is free. Starting", how: "." }
const memoryTimedOut: WaitEnd = {
  admitted: true,
  why: "Memory wait timed out. Going ahead beside the other runs",
  how: ", once the memory floor allows it."
}
const slotTimedOut: WaitEnd = {
  admitted: false,
  why: "Host slot wait timed out. Starting anyway with shared widths",
  how: "."
}

/** The end of a wait whose last reading missed: none while more readings may be missed. */
const endUnread = (input: { readonly missed: number; readonly elapsed: number }): O.Option<WaitEnd> =>
  input.missed < missedLimit && input.elapsed < slotWaitMillis ? O.none() : O.some(registryUnavailable)

/**
 * The end of a wait with `ahead` runs before this one: a free slot with nothing to hold the run back, or the longest
 * wait. A run that waited for memory says so when it ends.
 */
const endInLine = (input: {
  readonly ahead: number
  readonly slots: number
  readonly held: O.Option<string>
  readonly elapsed: number
  readonly forMemory: boolean
}): O.Option<WaitEnd> => {
  const { ahead, slots, held, elapsed, forMemory } = input
  if (ahead < slots && O.isNone(held)) return O.some(forMemory ? memoryFree : slotFree)
  if (elapsed < slotWaitMillis) return O.none()
  return O.some(ahead < slots ? memoryTimedOut : slotTimedOut)
}

/** Whether a wait ends on this reading, and how; none while the run goes on waiting. */
const waitEnd = (input: {
  readonly reading: QueueReading
  readonly slots: number
  readonly held: O.Option<string>
  readonly elapsed: number
  readonly forMemory: boolean
}): O.Option<WaitEnd> => {
  const { reading, slots, held, elapsed, forMemory } = input
  if (reading.missed > 0) return endUnread({ missed: reading.missed, elapsed })
  return O.match(reading.ahead, {
    onNone: () => O.some(registryUnavailable),
    onSome: (ahead) => endInLine({ ahead, slots, held, elapsed, forMemory })
  })
}

/** What a waiting run has said: when it speaks next, 0 before the first sentence, and whether one was about memory. */
interface WaitNotice {
  readonly next: number
  readonly forMemory: boolean
}

/** The time a wait of `elapsed` may still take. */
const timeLeft = (elapsed: number): string => {
  const minutes = Math.ceil((slotWaitMillis - elapsed) / Duration.toMillis(Duration.minutes(1)))
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`
}

/**
 * Says what the run waits for: at once when it starts to wait for a slot or for memory, with the time that is left, and
 * then every five minutes. It says nothing on a reading that missed the queue. What has been said by then.
 */
const sayWaiting = Effect.fnUntraced(function* (input: {
  readonly ahead: O.Option<number>
  readonly slots: number
  readonly held: O.Option<string>
  readonly elapsed: number
  readonly notice: WaitNotice
}): Effect.fn.Return<WaitNotice> {
  const { ahead, slots, held, elapsed, notice } = input
  if (O.isNone(ahead)) return notice
  const forMemory = notice.forMemory || O.isSome(held)
  const first = notice.next === 0 || forMemory !== notice.forMemory
  if (!first && elapsed < notice.next) return notice
  const reason = O.match(held, {
    onNone: () => `Waiting for a host slot. ${ahead.value} ahead, limit ${slots}.`,
    onSome: (why) => `Waiting for memory. ${why}`
  })
  const since = first ? `Will wait up to ${timeLeft(elapsed)}.` : `Waited ${Duration.format(Duration.millis(elapsed))}.`
  yield* Console.log(`${reason} ${since}`)
  return { next: elapsed + noticeMillis, forMemory }
})

/** Says how a wait ended, for a run that said it waits. */
const sayEnd = (input: {
  readonly end: WaitEnd
  readonly elapsed: number
  readonly notice: WaitNotice
}): Effect.Effect<void> => {
  const { end, elapsed, notice } = input
  if (notice.next === 0) return Effect.void
  return Console.log(`${end.why} after ${Duration.format(Duration.millis(elapsed))}${end.how}`)
}

/**
 * The most private memory the run about to start is expected to hold, in KiB, which the recorder names from earlier
 * runs of its kind; none where no record measured one, and the run then counts as `unmeasuredPeakKib`.
 *
 * @category services
 */
export const ExpectedPeak: Context.Reference<O.Option<number>> = Context.Reference<O.Option<number>>(
  $I.id("ExpectedPeak"),
  { defaultValue: O.none<number> }
)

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
  static readonly layer: Layer.Layer<HostBudget, never, FileSystem.FileSystem | Path.Path> = Layer.suspend(() =>
    HostBudget.layerAt({ procRoot: "/proc" })
  )

  /**
   * The real host but for its memory and what its processes hold, read from the `/proc` at `procRoot`: for a test, a
   * folder whose `meminfo` it writes, and writes again to make memory return.
   */
  static readonly layerAt = (input: {
    readonly procRoot: string
  }): Layer.Layer<HostBudget, never, FileSystem.FileSystem | Path.Path> =>
    Layer.effect(
      HostBudget,
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const processes = yield* ProcessTable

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

        /**
         * The queue key of a live run. Refreshing mtime must leave its birth order intact. A live run whose file cannot be
         * read keeps its place, ahead of every other.
         */
        const going = Effect.fnUntraced(function* (input: {
          readonly folder: string
          readonly name: string
          readonly now: number
        }): Effect.fn.Return<O.Option<HostRun.Registration>> {
          const { folder, name, now } = input
          const file = path.join(folder, name)
          const running = yield* O.match(pidOf(name), { onNone: () => Effect.succeed(false), onSome: alive })
          const read = yield* fs.stat(file).pipe(
            Effect.asSome,
            Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone),
            Effect.result
          )
          if (Result.isFailure(read)) return O.filter(O.some({ name, born: unreadBorn }), () => running)
          const times = O.flatMap(read.success, fileTimes)
          if (O.isNone(times)) return O.none()
          const fresh = now - times.value.modified < Duration.toMillis(runLifetime)
          if (A.every([running, fresh, RunFileName.is(name)], (holds) => holds))
            return O.some({ name, born: times.value.born })
          yield* fs.remove(file).pipe(Effect.ignore({ log: "Debug", message: "A stale run file could not be removed" }))
          return O.none()
        })

        /** The live runs of `folder`, or none when it could not be listed. */
        const liveRuns = Effect.fnUntraced(function* (
          folder: string
        ): Effect.fn.Return<O.Option<ReadonlyArray<HostRun.Registration>>> {
          const names = yield* Effect.option(fs.readDirectory(folder))
          if (O.isNone(names)) return O.none()
          const now = yield* Clock.currentTimeMillis
          const entries = yield* Effect.forEach(names.value, (name) => going({ folder, name, now }), { concurrency: 1 })
          return O.some(A.getSomes(entries))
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
        const ownRun = Effect.fnUntraced(function* (own: {
          readonly folder: string
          readonly text: string
        }): Effect.fn.Return<O.Option<string>, never, Scope.Scope> {
          const { folder, text } = own
          const random = yield* Random.nextIntBetween(0, 2_147_483_647)
          const file = path.join(folder, `${Process.pid}-${random.toString(36)}`)
          return yield* Effect.acquireRelease(
            fs.makeDirectory(folder, { recursive: true }).pipe(
              Effect.andThen(fs.writeFileString(file, text, { flag: "wx" })),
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

        // Only the owner refreshes the registration. Its scope stops this fiber before removing the file.
        const refresh = Effect.fnUntraced(function* (file: string): Effect.fn.Return<void> {
          const now = yield* DateTime.nowAsDate
          yield* fs
            .utimes(file, now, now)
            .pipe(Effect.ignore({ log: "Debug", message: "Could not refresh the host run" }))
        })

        /** The run `BEEP_HOST_RUN` names, when it is still going: this run is counted as that one, with its slot. */
        const inheritedRun = Effect.fnUntraced(function* (input: {
          readonly parent: O.Option<{ readonly folder: string; readonly name: string }>
          readonly now: number
        }): Effect.fn.Return<O.Option<HostRun>> {
          const { parent, now } = input
          if (O.isNone(parent)) return O.none()
          const { folder, name } = parent.value
          const entry = yield* going({ folder, name, now })
          if (O.isNone(entry)) return O.none()
          const file = path.join(folder, name)
          const slot = yield* setVariable(hostVariables.slot)
          const live = yield* liveRuns(folder)
          return O.some(HostRun.make({ runs: runsIn(live), file: O.some(file), admitted: O.contains(slot, file) }))
        })

        /** How many runs may hold a slot here; none on CI and where the budget file does not say. */
        const hostSlots = Effect.fnUntraced(function* (): Effect.fn.Return<O.Option<number>> {
          const ci = yield* setVariable("CI")
          if (onCi(ci)) return O.none()
          const where = yield* budgetPath()
          const budget = yield* budgetFile(where)
          return O.flatMap(budget, HostBudgetFile.slots)
        })

        /**
         * One reading of the queue. A run that cannot see the queue, or its own place in it, has missed the reading and
         * takes no slot on it.
         */
        const readQueue = Effect.fnUntraced(function* (input: {
          readonly folder: string
          readonly name: string
          readonly missed: number
        }): Effect.fn.Return<QueueReading> {
          const live = yield* liveRuns(input.folder)
          const own = O.flatMap(
            live,
            A.findFirst((entry) => entry.name === input.name)
          )
          const runs = O.map(live, (entries) => Math.max(1, entries.length))
          if (O.isNone(live) || O.exists(own, (entry) => entry.born === unreadBorn))
            return { live: [], runs, ahead: O.none(), missed: input.missed + 1 }
          return {
            live: live.value,
            runs,
            ahead: O.map(own, (entry) => HostRun.ahead({ live: live.value, own: entry })),
            missed: 0
          }
        })

        /** The private memory of a run's process and of every process under it, in KiB; 0 where it cannot be read. */
        const heldBy = Effect.fnUntraced(function* (name: string): Effect.fn.Return<number> {
          const stats = yield* Effect.orElseSucceed(processes.stats, (): ReadonlyArray<ProcStat> => [])
          const tree = O.match(pidOf(name), {
            onNone: (): ReadonlyArray<ProcStat> => [],
            onSome: (root) => treeOf({ stats, root })
          })
          const read = yield* Effect.forEach(tree, ({ pid }) => processes.memory(pid), { concurrency: 1 })
          return A.reduce(A.getSomes(read), 0, (sum, { anonKib }) => sum + anonKib)
        })

        /**
         * The other live runs with what each claims and holds, without those that take no memory of their own
         * (`RunClaim.seen`).
         */
        const holdings = Effect.fnUntraced(function* (line: {
          readonly folder: string
          readonly name: string
          readonly slots: number
          readonly live: ReadonlyArray<HostRun.Registration>
        }): Effect.fn.Return<ReadonlyArray<RunClaim.Holding>> {
          const { folder, name, slots, live } = line
          const now = yield* Clock.currentTimeMillis
          const own = O.match(
            A.findFirst(live, (entry) => entry.name === name),
            { onNone: () => A.length(live), onSome: (entry) => HostRun.ahead({ live, own: entry }) }
          )
          const names = A.map(live, (entry) => entry.name)
          const seen = yield* Effect.forEach(
            A.filter(live, (entry) => entry.name !== name),
            Effect.fnUntraced(function* (entry): Effect.fn.Return<O.Option<RunClaim.Holding>> {
              const place = HostRun.ahead({ live, own: entry })
              const text = yield* Effect.option(fs.readFileString(path.join(folder, entry.name)))
              const run = RunClaim.seen({
                name: entry.name,
                text,
                live: names,
                inSlots: place < slots,
                fresh: now - entry.born < claimWrittenWithin
              })
              if (O.isNone(run)) return O.none()
              const { started, peakKib } = run.value
              const heldKib = started ? yield* heldBy(entry.name) : 0
              return O.some({ earlier: place < own, started, peakKib, heldKib })
            }),
            { concurrency: 1 }
          )
          return A.getSomes(seen)
        })

        /**
         * Why a run with a slot must still wait for memory; none where it is the only run, where the floor is turned off
         * and where the host's memory cannot be read. The available memory is read before and after what the others
         * hold, and the lower reading counts: memory a run takes or frees in between is then never counted as free twice.
         */
        const heldBack = Effect.fnUntraced(function* (line: {
          readonly folder: string
          readonly name: string
          readonly slots: number
          readonly live: ReadonlyArray<HostRun.Registration>
          readonly peakKib: number
        }): Effect.fn.Return<O.Option<string>> {
          if (A.length(line.live) < 2) return O.none()
          const floor = yield* setVariable(hostVariables.memoryFloor)
          const off = floor.pipe(
            O.flatMap(S.decodeOption(S.FiniteFromString)),
            O.exists((gib) => gib === 0)
          )
          if (off) return O.none()
          const before = yield* memory
          if (O.isNone(before)) return O.none()
          const others = yield* holdings(line)
          const after = yield* memory
          if (O.isNone(after)) return O.none()
          const availableKib = Math.min(before.value.availableKib, after.value.availableKib)
          return RunClaim.waitsFor({ peakKib: line.peakKib, availableKib, others })
        })

        /** Writes that this run has started, over the claim it registered with: in place, so its birth time stays. */
        const claimStarted = Effect.fnUntraced(function* (own: {
          readonly file: string
          readonly peakKib: number
        }): Effect.fn.Return<void> {
          const { file, peakKib } = own
          const text = yield* RunClaim.textOf({ peakKib, started: true })
          yield* fs
            .writeFileString(file, text, { flag: "r+" })
            .pipe(Effect.ignore({ log: "Debug", message: "Could not write that this run has started" }))
        })

        /**
         * Waits until this run is among the oldest `slots` runs and what it expects to hold fits beside the others, or for
         * an hour at most. It writes that it has started before it does.
         */
        const waitForSlot = Effect.fnUntraced(function* (input: {
          readonly folder: string
          readonly file: string
          readonly slots: number
          readonly started: number
          readonly peakKib: number
        }): Effect.fn.Return<HostRun> {
          const { folder, file, slots, started, peakKib } = input
          const name = path.basename(file)
          let notice: WaitNotice = { next: 0, forMemory: false }
          let missed = 0
          let runs = 1
          while (true) {
            const reading = yield* readQueue({ folder, name, missed })
            const now = yield* Clock.currentTimeMillis
            const elapsed = now - started
            missed = reading.missed
            runs = O.getOrElse(reading.runs, () => runs)
            const held = O.exists(reading.ahead, (ahead) => ahead < slots)
              ? yield* heldBack({ folder, name, slots, live: reading.live, peakKib })
              : O.none<string>()
            const end = waitEnd({ reading, slots, held, elapsed, forMemory: notice.forMemory })
            if (O.isSome(end)) {
              yield* claimStarted({ file, peakKib })
              yield* sayEnd({ end: end.value, elapsed, notice })
              return HostRun.make({ runs, file: O.some(file), admitted: end.value.admitted })
            }
            notice = yield* sayWaiting({ ahead: reading.ahead, slots, held, elapsed, notice })
            yield* Effect.sleep(Duration.millis(Math.min(5000, slotWaitMillis - elapsed)))
          }
        })

        /** The run this process counts as, once it may start: at once where the host has no slots. */
        const admittedRun = Effect.fnUntraced(function* (input: {
          readonly folder: string
          readonly file: string
          readonly started: number
          readonly slots: O.Option<number>
          readonly peakKib: number
        }): Effect.fn.Return<HostRun> {
          const { slots } = input
          if (O.isSome(slots)) return yield* waitForSlot({ ...input, slots: slots.value })
          const live = yield* liveRuns(input.folder)
          return HostRun.make({ runs: runsIn(live), file: O.some(input.file) })
        })

        const joined: HostBudgetShape["joined"] = Effect.gen(function* () {
          const parent = yield* parentRun
          const where = yield* countedIn(parent)
          if (O.isNone(where)) return uncountedRun
          const started = yield* Clock.currentTimeMillis
          const inherited = yield* inheritedRun({ parent, now: started })
          if (O.isSome(inherited)) return inherited.value
          const slots = yield* hostSlots()
          const expected = yield* ExpectedPeak
          const peakKib = O.getOrElse(expected, () => unmeasuredPeakKib)
          const text = O.isSome(slots) ? yield* RunClaim.textOf({ peakKib, started: false }) : ""
          const file = yield* ownRun({ folder: where.value, text })
          if (O.isNone(file)) return uncountedRun
          yield* refresh(file.value).pipe(Effect.delay(Duration.minutes(5)), Effect.forever, Effect.forkScoped)
          return yield* admittedRun({ folder: where.value, file: file.value, started, slots, peakKib })
        }).pipe(Effect.withSpan("HostBudget.joined"))

        const others: HostBudgetShape["others"] = Effect.gen(function* () {
          const parent = yield* parentRun
          const where = yield* countedIn(parent)
          if (O.isNone(where)) return 0
          const own = `${Process.pid}-`
          const listed = yield* liveRuns(where.value)
          const live = O.getOrElse(listed, () => [])
          return A.filter(
            live,
            ({ name }) => !Str.startsWith(own)(name) && !O.exists(parent, (named) => named.name === name)
          ).length
        }).pipe(Effect.withSpan("HostBudget.others"))

        const memory: HostBudgetShape["memory"] = memoryAt(input.procRoot).pipe(
          Effect.provideService(FileSystem.FileSystem, fs),
          Effect.provideService(Path.Path, path)
        )

        return HostBudget.of({ readings, joined, others, memory })
      })
    ).pipe(Layer.provide(ProcessTable.layerAt({ procRoot: input.procRoot, self: Process.pid })))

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
