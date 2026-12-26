/**
 * The one reader of `/proc` (`ProcessTable.schema.ts`, `ProcessTable.service.ts`): a stat line whose name holds
 * spaces and brackets is read field by field, a kernel thread's status reads as zeros, the host's files give its
 * memory and load, a process's tree is its descendants by parent and nothing else, a program is named for the script
 * bun or node runs, a process that is gone mid-scan is skipped, a task whose links refuse to be read is
 * passed over, and a host with no `/proc` says so.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type { PlatformError } from "effect/PlatformError"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { ProcStat } from "../src/commands/Check/ProcessTable.schema.ts"
import {
  hostSampleOf,
  procMemoryOf,
  procStatOf,
  programOf,
  treeOf,
  uptimeOf
} from "../src/commands/Check/ProcessTable.schema.ts"
import { ProcessTable } from "../src/commands/Check/ProcessTable.service.ts"
import { fixtureHost, meminfoText, procFiles, statLine, statusText, writeProc } from "./support/proc.ts"

/** The stat of a fixture process, read through `procStatOf`. */
const statOf = (process: Parameters<typeof statLine>[0]): ProcStat => O.getOrThrow(procStatOf(statLine(process)))

describe("a process's stat line", () => {
  it("reads every field after a name holding spaces and brackets, cut at the last bracket", () => {
    const stat = procStatOf(
      statLine({
        pid: 4242,
        name: "bun (x) ) y",
        ppid: 17,
        group: 4200,
        utime: 300,
        stime: 45,
        cutime: 1200,
        cstime: 80,
        threads: 9,
        start: 987654
      })
    )
    expect(O.map(stat, (s) => Struct.assign(s, {}))).toEqual(
      O.some({
        pid: 4242,
        name: "bun (x) ) y",
        zombie: false,
        ppid: 17,
        group: 4200,
        ownTicks: 345,
        reapedTicks: 1280,
        threads: 9,
        startTicks: 987654
      })
    )
  })

  it("reads a zombie from field 3, and every other field as before", () => {
    const line = statLine({ pid: 301, name: "vitest", ppid: 300, group: 300, start: 5200, state: "Z" })
    expect(O.map(procStatOf(line), (s) => Struct.assign(s, {}))).toEqual(
      O.some({
        pid: 301,
        name: "vitest",
        zombie: true,
        ppid: 300,
        group: 300,
        ownTicks: 0,
        reapedTicks: 0,
        threads: 1,
        startTicks: 5200
      })
    )
    expect(O.map(procStatOf(Str.replace(") Z ", ") X ")(line)), (s) => s.zombie)).toEqual(O.some(true))
  })

  it("is none for text that is not a stat line", () => {
    expect(procStatOf("")).toEqual(O.none())
    expect(procStatOf("12 bun S 1 12")).toEqual(O.none())
    expect(procStatOf("12 (bun) S 1")).toEqual(O.none())
    expect(procStatOf("x (bun) S 1 12 0 0 -1 0 0 0 0 0 1 1 1 1 20 0 1 0 5 0 0")).toEqual(O.none())
  })
})

describe("a process's memory", () => {
  it("reads RssAnon, VmRSS and VmHWM in KiB", () => {
    const memory = procMemoryOf(
      statusText({ pid: 9, name: "tsrs", ppid: 1, memory: { anon: 51200, resident: 90000, peak: 120000 } })
    )
    expect(Struct.assign(memory, {})).toEqual({ anonKib: 51200, residentKib: 90000, peakKib: 120000 })
  })

  it("reads a kernel thread, which has no Rss lines, as zeros", () => {
    const memory = procMemoryOf(statusText({ pid: 2, name: "kthreadd", ppid: 0 }))
    expect(Struct.assign(memory, {})).toEqual({ anonKib: 0, residentKib: 0, peakKib: 0 })
  })
})

describe("the host's sample", () => {
  it("reads memory, swap, load and memory pressure from the host's files", () => {
    const sample = hostSampleOf(fixtureHost)
    expect(O.map(sample, (s) => Struct.assign(s, {}))).toEqual(
      O.some({
        totalKib: 67108864,
        availableKib: 41943040,
        swapTotalKib: 8388608,
        swapFreeKib: 6291456,
        load1: 3.5,
        memoryPressure10: O.some(1.25)
      })
    )
  })

  it("has no pressure where the kernel has no PSI, and is none without meminfo's lines", () => {
    expect(O.map(hostSampleOf({ ...fixtureHost, pressure: O.none() }), (s) => s.memoryPressure10)).toEqual(
      O.some(O.none())
    )
    expect(hostSampleOf({ ...fixtureHost, meminfo: "" })).toEqual(O.none())
    expect(
      hostSampleOf({
        ...fixtureHost,
        meminfo: meminfoText({ total: 1, available: 1, swapTotal: 0, swapFree: 0 }),
        loadavg: ""
      })
    ).toEqual(O.none())
  })
})

describe("a process's tree", () => {
  it("is the process and its descendants by parent, without a sibling, its parent or an orphan taken in by pid 1", () => {
    const stats = [
      statOf({ pid: 1, name: "systemd", ppid: 0 }),
      statOf({ pid: 50, name: "zsh", ppid: 1 }),
      statOf({ pid: 100, name: "bun", ppid: 50 }),
      statOf({ pid: 101, name: "turbo", ppid: 100 }),
      statOf({ pid: 102, name: "tsrs", ppid: 101 }),
      statOf({ pid: 103, name: "bun", ppid: 101 }),
      statOf({ pid: 104, name: "node", ppid: 103 }),
      statOf({ pid: 200, name: "sibling", ppid: 50 }),
      statOf({ pid: 300, name: "orphan", ppid: 1 })
    ]
    expect(A.map(treeOf({ stats, root: 100 }), (stat) => stat.pid)).toEqual([100, 101, 102, 103, 104])
    expect(treeOf({ stats, root: 999 })).toEqual([])
  })

  it("stops on a table that names a process its own child", () => {
    const stats = [statOf({ pid: 7, name: "loop", ppid: 7 })]
    expect(A.map(treeOf({ stats, root: 7 }), (stat) => stat.pid)).toEqual([7])
  })
})

describe("the host's uptime", () => {
  it("is the first number of /proc/uptime, and none for text that is not one", () => {
    expect(uptimeOf("2000.50 7000.00\n")).toEqual(O.some(2000.5))
    expect(uptimeOf("12 3")).toEqual(O.some(12))
    expect(uptimeOf("not a number")).toEqual(O.none())
  })
})

describe("a program's name", () => {
  it("is the name, and for bun and node the script they run", () => {
    expect(programOf({ name: "tsrs", cmdline: O.some("tsrs\u0000-p\u0000tsconfig.json\u0000") })).toBe("tsrs")
    expect(
      programOf({ name: "bun", cmdline: O.some("/usr/bin/bun\u0000--bun\u0000/x/node_modules/.bin/vitest\u0000") })
    ).toBe("bun vitest")
    expect(programOf({ name: "node", cmdline: O.some("node\u0000tsserver.js\u0000") })).toBe("node tsserver.js")
    expect(programOf({ name: "bun", cmdline: O.some("bun\u0000") })).toBe("bun")
    expect(programOf({ name: "bun", cmdline: O.none() })).toBe("bun")
  })

  it("names what bun runs past its run, x and exec, so turbo's package tasks and tools are told apart", () => {
    expect(programOf({ name: "bun", cmdline: O.some("bun\u0000run\u0000check\u0000") })).toBe("bun check")
    expect(programOf({ name: "bun", cmdline: O.some("bun\u0000x\u0000vitest\u0000run\u0000") })).toBe("bun vitest")
    expect(programOf({ name: "bun", cmdline: O.some("bun\u0000--bun\u0000x\u0000tsgo\u0000") })).toBe("bun tsgo")
    expect(programOf({ name: "bun", cmdline: O.some("bun\u0000run\u0000--silent\u0000beep\u0000") })).toBe("bun beep")
    const law = "bun\u0000/x/src/bin.main.ts\u0000laws\u0000schema-operations\u0000--staged\u0000"
    expect(programOf({ name: "bun", cmdline: O.some(law) })).toBe("bun bin.main.ts laws schema-operations")
    const push = "bun\u0000beep-cli\u0000preflight\u0000/home/someone/secret\u0000token\u0000"
    expect(programOf({ name: "bun", cmdline: O.some(push) })).toBe("bun beep-cli preflight")
  })
})

/** A process table over a fixture `/proc` of `files` in a folder of the test's own, with `self` taken as this process. */
const tableOver = Effect.fnUntraced(function* (input: {
  readonly files: O.Option<R.ReadonlyRecord<string, string>>
  readonly self: number
}): Effect.fn.Return<ProcessTable["Service"], PlatformError, FileSystem.FileSystem | Path.Path | Scope.Scope> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const folder = yield* fs.makeTempDirectoryScoped({ prefix: "proc-" })
  const root = path.join(folder, "proc")
  if (O.isSome(input.files)) yield* writeProc({ root, files: input.files.value })
  const built = yield* Layer.build(ProcessTable.layerAt({ procRoot: root, self: input.self }))
  return Context.get(built, ProcessTable)
})

layer(NodeServices.layer)("the process table", (it) => {
  it.effect(
    "lists every process, skipping one that is gone between the listing and the read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const files = {
        ...procFiles({
          processes: [
            { pid: 10, name: "bun", ppid: 1, memory: { anon: 10, resident: 20, peak: 30 } },
            { pid: 11, name: "kworker/0:1", ppid: 2 }
          ]
        }),
        // A process whose folder is listed but whose files are gone, as one that ended mid-scan.
        "12/environ": "",
        "self/stat": "not read"
      }
      const table = yield* tableOver({ files: O.some(files), self: 10 })
      const stats = yield* Effect.orElseSucceed(table.stats, (): ReadonlyArray<ProcStat> => [])
      const gone = yield* table.memory(12)
      const goneStat = yield* table.stat(12)
      const thread = yield* table.memory(11)
      const self = yield* Effect.result(table.self)
      expect(A.map(stats, (stat) => stat.pid)).toEqual([10, 11])
      expect(gone).toEqual(O.none())
      expect(goneStat).toEqual(O.none())
      expect(O.map(thread, (memory) => memory.anonKib)).toEqual(O.some(0))
      expect(Result.map(self, (stat) => stat.pid)).toEqual(Result.succeed(10))
    })
  )

  it.effect(
    "says there is no /proc on a host without one, and never gives an empty table for it",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const table = yield* tableOver({ files: O.none(), self: 10 })
      const stats = yield* Effect.result(table.stats)
      const self = yield* Effect.result(table.self)
      const host = yield* table.host
      expect(Result.mapError(stats, (failure) => failure.reason)).toEqual(Result.fail("there is no /proc on this host"))
      expect(Result.mapError(self, (failure) => failure.reason)).toEqual(Result.fail("there is no /proc on this host"))
      expect(host).toEqual(O.none())
    })
  )

  it.effect(
    "reads the folder a process works in through its cwd link, and the host's uptime; none for a process gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const folder = yield* fs.makeTempDirectoryScoped({ prefix: "proc-" })
      const root = path.join(folder, "proc")
      const work = path.join(folder, "work")
      yield* writeProc({
        root,
        files: { ...procFiles({ processes: [{ pid: 10, name: "bun", ppid: 1 }] }), uptime: "2000.50 7000.00\n" }
      })
      yield* fs.makeDirectory(work)
      yield* fs.symlink(work, path.join(root, "10", "cwd"))
      const built = yield* Layer.build(ProcessTable.layerAt({ procRoot: root, self: 10 }))
      const table = Context.get(built, ProcessTable)
      const cwd = yield* table.cwd(10)
      const gone = yield* table.cwd(12)
      const uptime = yield* table.uptime
      expect(cwd).toEqual(O.some(work))
      expect(gone).toEqual(O.none())
      expect(uptime).toEqual(O.some(2000.5))
    })
  )

  it.effect.runIf(process.platform === "linux" && process.getuid?.() !== 0)(
    "lists the paths a readable task has open, and passes over a task whose links refuse to be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const fs = yield* FileSystem.FileSystem
      const path = yield* Path.Path
      const folder = yield* fs.makeTempDirectoryScoped({ prefix: "proc-" })
      const root = path.join(folder, "proc")
      const work = path.join(folder, "work")
      const held = path.join(folder, "held")
      yield* writeProc({
        root,
        files: {
          ...procFiles({
            processes: [
              { pid: 10, name: "bun", ppid: 1 },
              { pid: 11, name: "ssh-agent", ppid: 1 }
            ]
          }),
          "self/mountinfo": "22 1 0:21 / /proc rw,nosuid shared:5 - proc proc rw\n",
          "11/task/11/fd/.keep": ""
        }
      })
      yield* fs.makeDirectory(work)
      yield* fs.writeFileString(held, "")
      yield* fs.makeDirectory(path.join(root, "10", "task", "10", "fd"), { recursive: true })
      yield* fs.symlink(work, path.join(root, "10", "task", "10", "cwd"))
      yield* fs.symlink(held, path.join(root, "10", "task", "10", "fd", "3"))
      // A task that is not dumpable: its folder refuses every read, as /proc does for one.
      const refused = path.join(root, "11", "task", "11")
      yield* fs.chmod(refused, 0o000)
      yield* Effect.addFinalizer(() => Effect.ignore(fs.chmod(refused, 0o755)))
      const built = yield* Layer.build(ProcessTable.layerAt({ procRoot: root, self: 10 }))
      const table = Context.get(built, ProcessTable)
      const open = yield* Effect.result(table.openPaths)
      expect(Result.map(open, (paths) => A.sort(paths, Str.Order))).toEqual(
        Result.succeed(A.sort([work, held], Str.Order))
      )
    })
  )

  it.effect.runIf(process.platform === "linux")(
    "reads the real /proc of this host, this process among it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, FileSystem.FileSystem | Path.Path | Scope.Scope> {
      const built = yield* Layer.build(ProcessTable.layer)
      const table = Context.get(built, ProcessTable)
      const self = yield* Effect.result(table.self)
      const stats = yield* Effect.orElseSucceed(table.stats, (): ReadonlyArray<ProcStat> => [])
      const host = yield* table.host
      expect(Result.map(self, (stat) => stat.pid)).toEqual(Result.succeed(process.pid))
      expect(A.some(stats, (stat) => stat.pid === process.pid)).toBe(true)
      expect(O.getOrThrow(host).totalKib).toBeGreaterThan(0)
    })
  )
})
