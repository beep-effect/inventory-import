/**
 * A fixture `/proc` for a test of the process table and the meter: the text the kernel writes for one process's stat,
 * status and command line, and for the host's memory and load, and a folder of them written where a test says.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type { PlatformError } from "effect/PlatformError"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"

import type { ProcMemory, ProcStat } from "../../src/commands/Check/ProcessTable.schema.ts"
import { procMemoryOf, procStatOf } from "../../src/commands/Check/ProcessTable.schema.ts"
import type { ProcessTableShape } from "../../src/commands/Check/ProcessTable.service.ts"
import { ProcessTable } from "../../src/commands/Check/ProcessTable.service.ts"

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
  /** KiB; none writes a status with no Rss lines, as a kernel thread's. */
  readonly memory?: { readonly anon: number; readonly resident: number; readonly peak: number }
  readonly cmdline?: ReadonlyArray<string>
}

/** A process's `/proc/<pid>/stat` line, fields 1 to 24, as the kernel writes it. */
export const statLine = (process: FixtureProcess): string =>
  A.join(
    [
      `${process.pid} (${process.name}) S`,
      `${process.ppid} ${process.group ?? process.pid}`,
      "0 0 -1 4194304 10 0 0 0",
      `${process.utime ?? 0} ${process.stime ?? 0} ${process.cutime ?? 0} ${process.cstime ?? 0}`,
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
      [
        `${process.pid}/cmdline`,
        A.join(
          A.map(process.cmdline ?? [process.name], (word) => `${word}\u0000`),
          ""
        )
      ]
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

/**
 * A process table held in memory: this process (pid 100) alone, so a sample does no I/O and the test clock alone drives
 * it. Each listing of the table adds one to `listings`, so a test counts the samples taken.
 */
export const tableInMemory = (listings: Ref.Ref<number>): Layer.Layer<ProcessTable> =>
  Layer.sync(ProcessTable, () => {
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
    const cwd: ProcessTableShape["cwd"] = Effect.fn("ProcessTable.cwd")(function* (
      _pid: number
    ): Effect.fn.Return<O.Option<string>> {
      return yield* Effect.succeedNone
    })
    const uptime: ProcessTableShape["uptime"] = Effect.succeedNone
    const host: ProcessTableShape["host"] = Effect.succeedNone
    const self: ProcessTableShape["self"] = Effect.succeed(own)
    // Nothing of the host is read: no boot, no namespace, no mounts, and no pid ever proved gone.
    const boot: ProcessTableShape["boot"] = Effect.succeedNone
    const pidNamespace: ProcessTableShape["pidNamespace"] = Effect.succeedNone
    const gone: ProcessTableShape["gone"] = Effect.fn("ProcessTable.gone")(function* (
      _pid: number
    ): Effect.fn.Return<boolean> {
      return yield* Effect.succeed(false)
    })
    const mounts: ProcessTableShape["mounts"] = Effect.succeedNone
    const hangupIgnored: ProcessTableShape["hangupIgnored"] = Effect.succeed(false)
    const openPaths: ProcessTableShape["openPaths"] = Effect.succeed(A.empty<string>())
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
