/**
 * The meter (`ProcessMeter.service.ts`) on a fixture `/proc` that a test changes between samples: the peak is the
 * largest sum at one sample, CPU is the change in this process's own counters with its reaped children's, windows open
 * at once share one sampler and keep their own maxima, the sampler runs while a window is open, and a host with no
 * `/proc` is not measured, with the reason, never a zero.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type { PlatformError } from "effect/PlatformError"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as TestClock from "effect/testing/TestClock"

import type { MeterReading } from "../src/commands/Check/CheckRecord.schema.ts"
import { CpuUsage, MemoryUsage } from "../src/commands/Check/CheckRecord.schema.ts"
import { HostBudget } from "../src/commands/Check/HostBudget.service.ts"
import { ProcessMeter } from "../src/commands/Check/ProcessMeter.service.ts"
import { ProcessTable } from "../src/commands/Check/ProcessTable.service.ts"
import type { FixtureProcess } from "./support/proc.ts"
import { meminfoText, procFiles, tableInMemory, writeProc } from "./support/proc.ts"
import { testHost } from "./support/tree.ts"

/** This process in the fixture. */
const self = 100

/**
 * The fixture's processes: this one (bun), turbo under it, tsrs and a vitest under turbo, a sibling and a parent that
 * are not its tree, and a kernel thread. `anon` gives each tree member's RssAnon in KiB, in the order 100 to 103.
 */
const processesWith = (input: {
  readonly anon: readonly [number, number, number, number]
  readonly ownTicks: number
  readonly reapedTicks: number
}): ReadonlyArray<FixtureProcess> => [
  { pid: 1, name: "systemd", ppid: 0, memory: { anon: 9000, resident: 9000, peak: 9000 } },
  { pid: 2, name: "kthreadd", ppid: 0 },
  {
    pid: self,
    name: "bun",
    ppid: 1,
    utime: input.ownTicks,
    cutime: input.reapedTicks,
    memory: { anon: input.anon[0], resident: input.anon[0] * 2, peak: input.anon[0] * 3 },
    cmdline: ["bun", "src/bin.main.ts", "check"]
  },
  {
    pid: 101,
    name: "turbo",
    ppid: self,
    threads: 12,
    memory: { anon: input.anon[1], resident: input.anon[1] * 2, peak: input.anon[1] * 3 }
  },
  {
    pid: 102,
    name: "tsrs",
    ppid: 101,
    threads: 48,
    memory: { anon: input.anon[2], resident: input.anon[2] * 2, peak: input.anon[2] * 3 }
  },
  {
    pid: 103,
    name: "bun",
    ppid: 101,
    memory: { anon: input.anon[3], resident: input.anon[3] * 2, peak: input.anon[3] * 3 },
    cmdline: ["bun", "/x/node_modules/.bin/vitest", "run"]
  },
  { pid: 200, name: "sibling", ppid: 1, memory: { anon: 70000, resident: 70000, peak: 70000 } }
]

/** The fixture `/proc` with the tree's RssAnon at `anon` and this process's counters, the host at `available` KiB. */
const filesWith = (input: {
  readonly anon: readonly [number, number, number, number]
  readonly ownTicks?: number
  readonly reapedTicks?: number
  readonly available?: number
}) =>
  procFiles({
    processes: processesWith({
      anon: input.anon,
      ownTicks: input.ownTicks ?? 0,
      reapedTicks: input.reapedTicks ?? 0
    }),
    host: {
      meminfo: meminfoText({
        total: 67108864,
        available: input.available ?? 41943040,
        swapTotal: 8388608,
        swapFree: 6291456
      }),
      loadavg: "3.50 2.00 1.00 2/900 41\n",
      pressure: O.none()
    }
  })

/** A meter over a fixture `/proc` at a folder of the test's own, sampling every `every`, and where to write the table. */
const meterOver = Effect.fnUntraced(function* (input: {
  readonly every: Duration.Duration
  readonly present: boolean
}): Effect.fn.Return<
  { readonly meter: ProcessMeter["Service"]; readonly root: string },
  PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const folder = yield* fs.makeTempDirectoryScoped({ prefix: "meter-" })
  const root = path.join(folder, "proc")
  if (input.present) yield* writeProc({ root, files: filesWith({ anon: [1, 1, 1, 1] }) })
  const built = yield* Layer.build(
    ProcessMeter.layerEvery(input.every).pipe(
      Layer.provide(Layer.mergeAll(ProcessTable.layerAt({ procRoot: root, self }), HostBudget.layerOf(testHost)))
    )
  )
  return { meter: Context.get(built, ProcessMeter), root }
})

/** The memory a reading says, when it was measured. */
const measured = (reading: MeterReading) =>
  MemoryUsage.guards.Measured(reading.memory) ? O.some(reading.memory) : O.none()

/** KiB as a byte size. */
const kib = (n: number) => ByteSize.kibibytes(n)

/** A sampler that never fires on its own within a test, so only `open` and `end` sample. */
const never = Duration.hours(1)

layer(NodeServices.layer)("the meter", (it) => {
  it.effect(
    "takes the peak as the largest sum at one sample, never the sum of each process's own peak",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const { meter, root } = yield* meterOver({ every: never, present: true })
      yield* writeProc({ root, files: filesWith({ anon: [100, 1000, 10, 10], available: 40000000 }) })
      const window = yield* meter.open
      yield* writeProc({ root, files: filesWith({ anon: [100, 10, 999, 10], available: 30000000 }) })
      const reading = yield* window.end
      const memory = O.getOrThrow(measured(reading))
      // The samples sum to 1,120 and 1,119 KiB; the processes' own peaks would sum to 2,109.
      expect(memory.peakAnon).toEqual(kib(1120))
      expect(memory.peakResident).toEqual(kib(2240))
      expect(memory.largestProcess).toEqual(kib(3000))
      expect(memory.processesMost).toBe(4)
      expect(memory.threadsMost).toBe(1 + 12 + 48 + 1)
      expect(memory.samples).toBe(2)
      expect(memory.leftRunning).toBe(3)
      expect(A.map(memory.heaviest, (peak) => [peak.program, peak.processesMost, peak.threadsMost])).toEqual([
        ["turbo", 1, 12],
        ["tsrs", 1, 48],
        ["bun bin.main.ts check", 1, 1],
        ["bun vitest", 1, 1]
      ])
      expect(O.map(reading.host, (host) => host.leastAvailable)).toEqual(O.some(kib(30000000)))
      expect(O.map(reading.host, (host) => host.mostSwapUsed)).toEqual(O.some(kib(2097152)))
      expect(O.flatMap(reading.host, (host) => host.mostMemoryPressure10)).toEqual(O.none())
      expect(reading.besideMost).toBe(0)
    })
  )

  it.effect(
    "counts CPU as the change in this process's own counters, its reaped children's too",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const { meter, root } = yield* meterOver({ every: never, present: true })
      yield* writeProc({ root, files: filesWith({ anon: [1, 1, 1, 1], ownTicks: 10, reapedTicks: 0 }) })
      const window = yield* meter.open
      yield* writeProc({ root, files: filesWith({ anon: [1, 1, 1, 1], ownTicks: 25, reapedTicks: 1230 }) })
      const reading = yield* window.end
      expect(reading.cpu).toEqual(CpuUsage.cases.Measured.make({ time: Duration.millis(12450) }))
    })
  )

  it.effect(
    "keeps a descendant reparented out of the tree, and its children, until it ends",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const { meter, root } = yield* meterOver({ every: never, present: true })
      const own: FixtureProcess = { pid: self, name: "bun", ppid: 1, memory: { anon: 10, resident: 10, peak: 10 } }
      const left = (ppid: number): FixtureProcess => ({
        pid: 104,
        name: "esbuild",
        ppid,
        memory: { anon: 500, resident: 500, peak: 500 }
      })
      yield* writeProc({ root, files: procFiles({ processes: [own, left(self)] }) })
      const window = yield* meter.open
      // Its parent exited without waiting for it: the subreaper (here pid 1) is its parent now, and it started a child.
      const child: FixtureProcess = { pid: 105, name: "sh", ppid: 104, memory: { anon: 40, resident: 40, peak: 40 } }
      yield* writeProc({ root, files: procFiles({ processes: [own, left(1), child] }) })
      const reading = yield* window.end
      const memory = O.getOrThrow(measured(reading))
      expect([memory.peakAnon, memory.processesMost, memory.leftRunning]).toEqual([kib(550), 3, 2])
    })
  )

  it.effect(
    "keeps each window's own maxima when windows are open at once",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const { meter, root } = yield* meterOver({ every: never, present: true })
      const at = (anon: number) => writeProc({ root, files: filesWith({ anon: [anon, 0, 0, 0] }) })
      yield* at(500)
      const outer = yield* meter.open
      yield* at(300)
      const inner = yield* meter.open
      yield* at(200)
      const innerReading = yield* inner.end
      yield* at(50)
      const outerReading = yield* outer.end
      const innerMemory = O.getOrThrow(measured(innerReading))
      const outerMemory = O.getOrThrow(measured(outerReading))
      expect([innerMemory.peakAnon, innerMemory.samples]).toEqual([kib(300), 2])
      // The outer window saw its own opening, the inner's opening and end, and its own end: one sampler for both.
      expect([outerMemory.peakAnon, outerMemory.samples]).toEqual([kib(500), 4])
      // Ending a window twice gives the same reading and takes no sample.
      const again = yield* inner.end
      expect(again).toEqual(innerReading)
    })
  )

  it.effect(
    "measures nothing where there is no /proc, and says why, never with a zero",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      PlatformError,
      FileSystem.FileSystem | Path.Path | Scope.Scope
    > {
      const { meter } = yield* meterOver({ every: never, present: false })
      const window = yield* meter.open
      const reading = yield* window.end
      expect(reading.cpu).toEqual(CpuUsage.cases.NotMeasured.make({ reason: "there is no /proc on this host" }))
      expect(reading.memory).toEqual(MemoryUsage.cases.NotMeasured.make({ reason: "there is no /proc on this host" }))
      expect(reading.host).toEqual(O.none())
      const host = yield* meter.host
      expect(host).toEqual(O.none())
    })
  )
})

/** A meter sampling every 10 ms over a table in memory, and the count of the table's listings it made. */
const meterInMemory = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly meter: ProcessMeter["Service"]; readonly listings: Ref.Ref<number> },
  never,
  Scope.Scope
> {
  const listings = yield* Ref.make(0)
  const built = yield* Layer.build(
    ProcessMeter.layerEvery(Duration.millis(10)).pipe(
      Layer.provide(Layer.mergeAll(tableInMemory(listings), HostBudget.layerOf(testHost)))
    )
  )
  return { meter: Context.get(built, ProcessMeter), listings }
})

describe("the meter's sampler", () => {
  it.effect(
    "runs one sampler however many windows are open, and stops it when the last one ends",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { meter, listings } = yield* meterInMemory()
      const outer = yield* meter.open
      const inner = yield* meter.open
      const opened = yield* Ref.get(listings)
      yield* TestClock.adjust(Duration.millis(100))
      // Ten intervals of 10 ms: one sampler lists the table about ten times, two would list it about twenty.
      const sampled = (yield* Ref.get(listings)) - opened
      expect(sampled).toBeGreaterThanOrEqual(8)
      expect(sampled).toBeLessThanOrEqual(12)
      yield* inner.end
      yield* outer.end
      const ended = yield* Ref.get(listings)
      yield* TestClock.adjust(Duration.millis(100))
      const later = yield* Ref.get(listings)
      expect(later).toBe(ended)
    })
  )

  it.effect(
    "samples on its own every interval while a window is open",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const { meter } = yield* meterInMemory()
      const window = yield* meter.open
      yield* TestClock.adjust(Duration.millis(100))
      const reading = yield* window.end
      const memory = O.getOrThrow(measured(reading))
      expect(memory.samples).toBeGreaterThanOrEqual(5)
      expect(memory.every).toEqual(Duration.millis(10))
    })
  )
})
