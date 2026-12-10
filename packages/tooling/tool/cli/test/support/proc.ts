/**
 * A fixture `/proc` for a test of the process table and the meter: the text the kernel writes for one process's stat,
 * status and command line, and for the host's memory and load, and a folder of them written where a test says. For a
 * test of a guard: a table held in memory over a list of processes a test changes, a sender of signals that only
 * records them, and a spawner whose one child is a guard that never runs.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type { BadArgument, PlatformError } from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { ProcessSignalsShape } from "../../src/commands/Check/ProcessSignals.service.ts"
import { ProcessSignals } from "../../src/commands/Check/ProcessSignals.service.ts"
import type { ProcMemory, ProcStat } from "../../src/commands/Check/ProcessTable.schema.ts"
import { procMemoryOf, procStatOf } from "../../src/commands/Check/ProcessTable.schema.ts"
import type { ProcessTableShape } from "../../src/commands/Check/ProcessTable.service.ts"
import { ProcUnreadable, ProcessTable } from "../../src/commands/Check/ProcessTable.service.ts"
import type { RunGuardShape } from "../../src/commands/Guard/RunGuard.service.ts"

/** One fixture process: what its stat, status and command line say. */
export interface FixtureProcess {
  readonly pid: number
  readonly name: string
  readonly ppid: number
  readonly group?: number
  readonly utime?: number
  readonly stime?: number
  readonly cutime?: number
  readonly cstime?: number
  readonly threads?: number
  readonly start?: number
  /** Field 3: S, sleeping, by default; Z for a zombie, ended with only its exit status left. */
  readonly state?: "S" | "Z"
  /** KiB; none writes a status with no Rss lines, as a kernel thread's. */
  readonly memory?: { readonly anon: number; readonly resident: number; readonly peak: number }
  readonly cmdline?: ReadonlyArray<string>
}

/** CPU time fields, absent values represented as zero. */
const cpuTimes = (process: FixtureProcess): string =>
  `${process.utime ?? 0} ${process.stime ?? 0} ${process.cutime ?? 0} ${process.cstime ?? 0}`

/** A process's `/proc/<pid>/stat` line, fields 1 to 24, as the kernel writes it. */
export const statLine = (process: FixtureProcess): string =>
  A.join(
    [
      `${process.pid} (${process.name}) ${process.state ?? "S"}`,
      `${process.ppid} ${process.group ?? process.pid}`,
      "0 0 -1 4194304 10 0 0 0",
      cpuTimes(process),
      `20 0 ${process.threads ?? 1} 0 ${process.start ?? 1000}`,
      "1048576 256"
    ],
    " "
  )

/** A process's `/proc/<pid>/status`: its memory lines, or none of them for a kernel thread. */
export const statusText = (process: FixtureProcess): string =>
  A.join(
    [
      `Name:\t${process.name}`,
      "State:\tS (sleeping)",
      `Pid:\t${process.pid}`,
      `PPid:\t${process.ppid}`,
      ...(process.memory === undefined
        ? []
        : [
            `VmHWM:\t${process.memory.peak} kB`,
            `VmRSS:\t${process.memory.resident} kB`,
            `RssAnon:\t${process.memory.anon} kB`,
            "RssFile:\t100 kB"
          ]),
      `Threads:\t${process.threads ?? 1}`,
      ""
    ],
    "\n"
  )

/** `/proc/meminfo` with the four lines read, in KiB. */
export const meminfoText = (host: {
  readonly total: number
  readonly available: number
  readonly swapTotal: number
  readonly swapFree: number
}): string =>
  A.join(
    [
      `MemTotal:       ${host.total} kB`,
      "MemFree:          123 kB",
      `MemAvailable:   ${host.available} kB`,
      "Buffers:           12 kB",
      `SwapTotal:      ${host.swapTotal} kB`,
      `SwapFree:       ${host.swapFree} kB`,
      ""
    ],
    "\n"
  )

/** `/proc/pressure/memory` with `some avg10` at `avg10`. */
export const pressureText = (avg10: number): string =>
  `some avg10=${avg10.toFixed(2)} avg60=0.00 avg300=0.00 total=12\nfull avg10=0.00 avg60=0.00 avg300=0.00 total=3\n`

/** A host for the fixture: 64 GiB, 40 GiB available, 8 GiB of swap with 6 free, a load of 3.5 and some pressure. */
export const fixtureHost = {
  meminfo: meminfoText({ total: 67108864, available: 41943040, swapTotal: 8388608, swapFree: 6291456 }),
  loadavg: "3.50 2.00 1.00 2/900 41\n",
  pressure: O.some(pressureText(1.25))
}

/** A process's `/proc/<pid>/cmdline`: its words, each ended by NUL; its name alone when none are given. */
const cmdlineOf = (process: FixtureProcess): string =>
  A.join(
    A.map(process.cmdline ?? [process.name], (word) => `${word}\u0000`),
    ""
  )

/** The files of a fixture `/proc` by path from its root. */
export const procFiles = (input: {
  readonly processes: ReadonlyArray<FixtureProcess>
  readonly host?: { readonly meminfo: string; readonly loadavg: string; readonly pressure: O.Option<string> }
}): Readonly<Record<string, string>> => {
  const host = input.host ?? fixtureHost
  return R.fromEntries([
    ["meminfo", host.meminfo],
    ["loadavg", host.loadavg],
    ...O.match(host.pressure, {
      onNone: (): ReadonlyArray<readonly [string, string]> => [],
      onSome: (text): ReadonlyArray<readonly [string, string]> => [["pressure/memory", text]]
    }),
    ...A.flatMap(input.processes, (process): ReadonlyArray<readonly [string, string]> => [
      [`${process.pid}/stat`, statLine(process)],
      [`${process.pid}/status`, statusText(process)],
      [`${process.pid}/cmdline`, cmdlineOf(process)]
    ])
  ])
}

/** Writes `files` under `root`, replacing what is there, so a test can change the table between two samples. */
export const writeProc = Effect.fnUntraced(function* (input: {
  readonly root: string
  readonly files: Readonly<Record<string, string>>
}): Effect.fn.Return<void, PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  yield* fs.remove(input.root, { recursive: true, force: true })
  yield* Effect.forEach(
    R.toEntries(input.files),
    ([file, text]) =>
      fs
        .makeDirectory(path.dirname(path.join(input.root, file)), { recursive: true })
        .pipe(Effect.andThen(fs.writeFileString(path.join(input.root, file), text))),
    { concurrency: 1, discard: true }
  )
})

const unknownCwd: ProcessTableShape["cwd"] = Effect.fn("ProcessTable.cwd")(function* (
  _pid: number
): Effect.fn.Return<O.Option<string>> {
  return yield* Effect.succeedNone
})

/**
 * A process table held in memory over the reads a fixture gives: the host's uptime, boot, namespace and mounts are
 * unknown, no process ignores a hangup, and no process's folder or open files are read.
 */
const heldTable = (
  reads: Pick<ProcessTableShape, "stats" | "stat" | "memory" | "commandLine" | "self" | "gone">
): Layer.Layer<ProcessTable> =>
  Layer.sync(ProcessTable, () => {
    const stats: ProcessTableShape["stats"] = reads.stats
    const stat: ProcessTableShape["stat"] = reads.stat
    const memory: ProcessTableShape["memory"] = reads.memory
    const commandLine: ProcessTableShape["commandLine"] = reads.commandLine
    const self: ProcessTableShape["self"] = reads.self
    const gone: ProcessTableShape["gone"] = reads.gone
    const cwd: ProcessTableShape["cwd"] = unknownCwd
    const openPaths: ProcessTableShape["openPaths"] = Effect.succeed(A.empty<string>())
    const uptime: ProcessTableShape["uptime"] = Effect.succeedNone
    const host: ProcessTableShape["host"] = Effect.succeedNone
    const boot: ProcessTableShape["boot"] = Effect.succeedNone
    const pidNamespace: ProcessTableShape["pidNamespace"] = Effect.succeedNone
    const mounts: ProcessTableShape["mounts"] = Effect.succeedNone
    const hangupIgnored: ProcessTableShape["hangupIgnored"] = Effect.succeed(false)
    return ProcessTable.of({
      stats,
      stat,
      memory,
      commandLine,
      cwd,
      openPaths,
      uptime,
      host,
      self,
      boot,
      pidNamespace,
      gone,
      mounts,
      hangupIgnored
    })
  })

/**
 * A process table held in memory: this process (pid 100) alone, so a sample does no I/O and the test clock alone drives
 * it. Each listing of the table adds one to `listings`, so a test counts the samples taken.
 */
export const tableInMemory = (listings: Ref.Ref<number>): Layer.Layer<ProcessTable> =>
  Layer.unwrap(
    Effect.sync(() => {
      const pid = 100
      const own = O.getOrThrow(procStatOf(statLine({ pid, name: "bun", ppid: 1 })))
      const held = procMemoryOf(statusText({ pid, name: "bun", ppid: 1, memory: { anon: 1, resident: 2, peak: 3 } }))
      const stats: ProcessTableShape["stats"] = listings.pipe(Ref.update(Num.increment), Effect.as(A.make(own)))
      const stat: ProcessTableShape["stat"] = Effect.fn("ProcessTable.stat")(function* (
        _pid: number
      ): Effect.fn.Return<O.Option<ProcStat>> {
        return yield* Effect.succeedSome(own)
      })
      const memory: ProcessTableShape["memory"] = Effect.fn("ProcessTable.memory")(function* (
        _pid: number
      ): Effect.fn.Return<O.Option<ProcMemory>> {
        return yield* Effect.succeedSome(held)
      })
      const commandLine: ProcessTableShape["commandLine"] = Effect.fn("ProcessTable.commandLine")(function* (
        _pid: number
      ): Effect.fn.Return<O.Option<string>> {
        return yield* Effect.succeedNone
      })
      // Nothing of the host is read: no boot, no namespace, no mounts, and no pid ever proved gone.
      return heldTable({
        stats,
        stat,
        memory,
        commandLine,
        self: Effect.succeed(own),
        gone: Effect.fn("ProcessTable.gone")(function* (_pid: number): Effect.fn.Return<boolean> {
          return yield* Effect.succeed(false)
        })
      })
    })
  )

/** The stat of each fixture process, as the kernel's line reads. */
const statsOf = (processes: ReadonlyArray<FixtureProcess>): ReadonlyArray<ProcStat> =>
  A.getSomes(A.map(processes, (process) => procStatOf(statLine(process))))

/**
 * A process table held in memory over `processes`, which a test changes between two polls: every read is a read of
 * the list now, a pid not in it is proved gone (a `/proc` that lists everyone), and `self` is the process of that pid.
 * Nothing touches the disk, so the test clock alone drives a guard over it.
 *
 * `direct`, when given, answers the reads of one process (`stat`, `gone`, `self`, `commandLine`) in place of
 * `processes`, which then answers the listing alone: a process that changes between a poll's listing and the read right
 * before a signal. The listing fails while `listed` holds false. A pid in `hidden` is in neither the listing nor a read
 * and is never proved gone, as a `/proc` under `hidepid` hides another user's process.
 */
export const tableOver = (input: {
  readonly processes: Ref.Ref<ReadonlyArray<FixtureProcess>>
  readonly self: number
  readonly direct?: Ref.Ref<ReadonlyArray<FixtureProcess>>
  readonly listed?: Ref.Ref<boolean>
  readonly hidden?: ReadonlyArray<number>
}): Layer.Layer<ProcessTable> =>
  Layer.unwrap(
    Effect.sync(() => {
      const direct = input.direct ?? input.processes
      const listed = input.listed ?? Ref.makeUnsafe(true)
      const hidden = input.hidden ?? []
      const shown = (rows: ReadonlyArray<FixtureProcess>) => A.filter(rows, (row) => !A.contains(hidden, row.pid))
      const now = direct.pipe(
        Ref.get,
        Effect.map((rows) => statsOf(shown(rows)))
      )
      const stats: ProcessTableShape["stats"] = listed.pipe(
        Ref.get,
        Effect.flatMap((readable) =>
          readable
            ? input.processes.pipe(
                Ref.get,
                Effect.map((rows) => statsOf(shown(rows)))
              )
            : Effect.fail(ProcUnreadable.make({ reason: "/proc could not be listed" }))
        )
      )
      const stat: ProcessTableShape["stat"] = Effect.fn("ProcessTable.stat")(function* (
        pid: number
      ): Effect.fn.Return<O.Option<ProcStat>> {
        const rows = yield* now
        return A.findFirst(rows, (row) => row.pid === pid)
      })
      const memory: ProcessTableShape["memory"] = Effect.fn("ProcessTable.memory")(function* (
        _pid: number
      ): Effect.fn.Return<O.Option<ProcMemory>> {
        return yield* Effect.succeedNone
      })
      const commandLine: ProcessTableShape["commandLine"] = Effect.fn("ProcessTable.commandLine")(function* (
        pid: number
      ): Effect.fn.Return<O.Option<string>> {
        const rows = yield* Ref.get(direct)
        return O.map(
          A.findFirst(shown(rows), (row) => row.pid === pid),
          cmdlineOf
        )
      })
      return heldTable({
        stats,
        stat,
        memory,
        commandLine,
        self: Effect.flatMap(stat(input.self), (own) =>
          Effect.fromOption(own, () => ProcUnreadable.make({ reason: `${input.self}/stat could not be read` }))
        ),
        gone: Effect.fn("ProcessTable.gone")(function* (pid: number): Effect.fn.Return<boolean> {
          const rows = yield* Ref.get(direct)
          return !A.contains(hidden, pid) && !A.some(rows, (row) => row.pid === pid)
        })
      })
    })
  )

/**
 * A sender of signals that sends nothing: each call is written to `sent` as one line, `SIGINT group 200` for a group
 * and `SIGKILL 301` for one process, and answered as taken.
 */
export const signalsRecorded = (sent: Ref.Ref<ReadonlyArray<string>>): Layer.Layer<ProcessSignals> =>
  Layer.sync(ProcessSignals, () => {
    const toProcess: ProcessSignalsShape["toProcess"] = (input) =>
      sent.pipe(Ref.update(A.append(`${input.signal} ${input.pid}`)), Effect.as(true))
    const toGroup: ProcessSignalsShape["toGroup"] = (input) =>
      sent.pipe(Ref.update(A.append(`${input.signal} group ${input.group}`)), Effect.as(true))
    return ProcessSignals.of({ toProcess, toGroup })
  })

/**
 * A spawner whose children never run: each command spawned is written to `commands`, and `spawn`, `unref` and each
 * `kill` (with its signal) to `events` in the order they came. The child exits with the code `exit` is given, and runs
 * until then. `released`, when given, is written to `events` when the scope the child was spawned in closes, where a
 * real spawner ends its child.
 */
export const guardSpawner = (input: {
  readonly commands: Ref.Ref<ReadonlyArray<ChildProcess.StandardCommand>>
  readonly events: Ref.Ref<ReadonlyArray<string>>
  readonly exit: Deferred.Deferred<number>
  readonly released?: string
  readonly statusLine?: string
  readonly supervisorExit?: ChildProcess.Signal
  readonly onControl?: Effect.Effect<void>
}): Layer.Layer<ChildProcessSpawner.ChildProcessSpawner> =>
  Layer.succeed(ChildProcessSpawner.ChildProcessSpawner)(
    ChildProcessSpawner.make(
      Effect.fnUntraced(function* (command): Effect.fn.Return<
        ChildProcessSpawner.ChildProcessHandle,
        PlatformError,
        Scope.Scope
      > {
        if (ChildProcess.isStandardCommand(command)) yield* Ref.update(input.commands, A.append(command))
        yield* Ref.update(input.events, A.append("spawn"))
        const released = input.released
        if (P.isNotUndefined(released)) yield* Effect.addFinalizer(() => Ref.update(input.events, A.append(released)))
        const { Exited, Signaled } = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()
        const exitCode = input.exit.pipe(Deferred.await, Effect.map(ChildProcessSpawner.ExitCode))
        const supervisorExit = O.fromUndefinedOr(input.supervisorExit)
        return ChildProcessSpawner.makeHandle({
          pid: ChildProcessSpawner.ProcessId(900),
          exitCode,
          exitStatus: Effect.map(exitCode, (code) =>
            O.match(supervisorExit, { onNone: () => Exited({ code }), onSome: (signal) => Signaled({ signal }) })
          ),
          isRunning: input.exit.pipe(
            Deferred.isDone,
            Effect.map((done) => !done)
          ),
          kill: (options) => Ref.update(input.events, A.append(`kill ${options?.killSignal ?? "SIGTERM"}`)),
          stdin: Sink.drain,
          stdout: Stream.empty,
          stderr: Stream.empty,
          all: Stream.empty,
          getInputFd: (fd) =>
            fd === 4
              ? Sink.forEach(() =>
                  Ref.update(input.events, A.append("stop fd 4")).pipe(Effect.andThen(input.onControl ?? Effect.void))
                )
              : Sink.drain,
          getOutputFd: (fd) => (fd === 3 ? Stream.make(input.statusLine ?? "").pipe(Stream.encodeText) : Stream.empty),
          unref: input.events.pipe(Ref.update(A.append("unref")), Effect.as(Effect.void))
        })
      })
    )
  )

/**
 * A guard that delegates spawning: each request is written to `watched` as one line, `SIGTERM 40000ms bun run x for 900`
 * (the signal, the grace, the command and the target), and `guard end` to `events` when the scope it was given closes.
 */
export const guardRecorded = (input: {
  readonly watched: Ref.Ref<ReadonlyArray<string>>
  readonly events: Ref.Ref<ReadonlyArray<string>>
  readonly spawnChild: (child: ChildProcess.StandardCommand) => ReturnType<RunGuardShape["spawn"]>
}): RunGuardShape => {
  const spawn: RunGuardShape["spawn"] = Effect.fn("RunGuard.spawn")(function* (
    call: Parameters<RunGuardShape["spawn"]>[0]
  ): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle, PlatformError | BadArgument, Scope.Scope> {
    yield* Effect.addFinalizer(() => Ref.update(input.events, A.append("guard end")))
    const handle = yield* input.spawnChild(call.child)
    yield* Ref.update(
      input.watched,
      A.append(`${call.signal} ${Duration.toMillis(call.grace)}ms ${call.command} for ${handle.pid}`)
    )
    return handle
  })
  return { spawn }
}
