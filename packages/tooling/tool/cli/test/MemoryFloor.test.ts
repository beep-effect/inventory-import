/**
 * A check run waits only for memory (`memoryGate`, `HostBudget.schema.ts`): above the floor it starts at once, under it
 * it says it is waiting, with the floor and the reading, and starts when the reading rises; on CI it is held by no floor
 * unless one is named, and never waits forever. Once it starts, turbo starts no more tasks at once than the memory
 * above the floor carries. Every reading is a fixture `/proc/meminfo`, never the machine's.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type { PlatformError } from "effect/PlatformError"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import { vi } from "vitest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { checkRun, memoryGate } from "../src/commands/Check/CheckRunner.task.ts"
import type { CheckRunFailed } from "../src/commands/Check/CheckSummary.schema.ts"
import {
  CheckWidths,
  HostReadings,
  HostRun,
  MemoryAtStart,
  MemoryFloor,
  Width,
  ciMemoryWaitLimit,
  memoryBudget,
  memoryFloorOf,
  memoryPollEvery,
  memoryShort,
  memoryWidths,
  runWidths,
  tasksCarried
} from "../src/commands/Check/HostBudget.schema.ts"
import { HostBudget } from "../src/commands/Check/HostBudget.service.ts"
import type { HostMemory } from "../src/commands/Check/ProcessTable.schema.ts"
import { hostMemoryOf } from "../src/commands/Check/ProcessTable.schema.ts"
import { consoleMark, linesSince } from "./support/console.ts"
import { inTree, testHost } from "./support/tree.ts"

const kibPerGib = 1024 ** 2

/** A `/proc/meminfo` as the kernel writes one, with these figures in GiB; the lines not read are there too. */
const meminfo = (input: { readonly totalGib: number; readonly availableGib: number; readonly swapFreeGib: number }) =>
  A.join(
    [
      `MemTotal:       ${input.totalGib * kibPerGib} kB`,
      `MemFree:        ${Math.floor((input.availableGib * kibPerGib) / 2)} kB`,
      `MemAvailable:   ${input.availableGib * kibPerGib} kB`,
      "Buffers:          123456 kB",
      `SwapTotal:      ${48 * kibPerGib} kB`,
      `SwapFree:       ${input.swapFreeGib * kibPerGib} kB`,
      ""
    ],
    "\n"
  )

/** The host's memory a fixture `/proc/meminfo` says. */
const memoryOf = (input: {
  readonly totalGib: number
  readonly availableGib: number
  readonly swapFreeGib: number
}): HostMemory => O.getOrThrow(hostMemoryOf(meminfo(input)))

/** A workstation of 125 GiB with `availableGib` available. */
const workstation = (availableGib: number) => memoryOf({ totalGib: 125, availableGib, swapFreeGib: 30 })

/** A 12-CPU host on the workstation, not on CI, with no variable. */
const twelve = HostReadings.make(Struct.assign(testHost, { cpus: 12, memoryBytes: 125 * 1024 ** 3 }))

/** A host whose memory is read from `readings`, one more each time it is asked; the last is kept. */
const hostReading = (readings: Ref.Ref<ReadonlyArray<HostMemory>>) =>
  HostBudget.of({
    readings: Effect.succeed(twelve),
    joined: Effect.succeed(HostRun.make({ runs: 1, file: O.none() })),
    others: Effect.succeed(0),
    memory: Ref.modify(readings, (left) => [A.head(left), left.length > 1 ? A.drop(left, 1) : left] as const)
  })

/** Yields until the console has printed `text`, so the clock moves only once the run is asleep. */
const untilPrinted = Effect.fnUntraced(function* (input: {
  readonly mark: readonly [number, number]
  readonly text: string
}): Effect.fn.Return<void> {
  for (const _ of A.range(1, 200)) {
    const [logs] = yield* linesSince(input.mark)
    if (A.some(logs, (line) => Str.includes(input.text)(String(line)))) return
    yield* Effect.yieldNow
  }
})

describe("the memory floor", () => {
  it("is the workstation's 24 GiB, with what it rests on said beside it, and a task's figure beside that", () => {
    expect(memoryBudget.floor.gib).toBe(24)
    expect(memoryBudget.floor.source).toContain("2026-12-04")
    expect(memoryBudget.perTask.gib).toBe(3)
    expect(memoryBudget.perTask.source).toContain("9.1 GiB")
  })

  it("is the variable's when it is set, none at 0, none on CI unless named, and none when no wait could meet it", () => {
    const memory = O.some(workstation(61))
    expect(memoryFloorOf({ host: twelve, memory })).toEqual(MemoryFloor.cases.Budget.make({ gib: 24 }))
    expect(
      memoryFloorOf({ host: HostReadings.make(Struct.assign(twelve, { memoryFloor: O.some("12.5") })), memory })
    ).toEqual(MemoryFloor.cases.Environment.make({ gib: 12.5 }))
    expect(
      MemoryFloor.guards.Off(
        memoryFloorOf({ host: HostReadings.make(Struct.assign(twelve, { memoryFloor: O.some("0") })), memory })
      )
    ).toBe(true)
    expect(
      MemoryFloor.guards.Off(memoryFloorOf({ host: HostReadings.make(Struct.assign(twelve, { ci: true })), memory }))
    ).toBe(true)
    // A push's step sees CI=true, and is still held by the workstation's floor.
    expect(
      memoryFloorOf({ host: HostReadings.make(Struct.assign(twelve, { ci: true, pushStep: true })), memory })
    ).toEqual(MemoryFloor.cases.Budget.make({ gib: 24 }))
    expect(
      memoryFloorOf({ host: HostReadings.make(Struct.assign(twelve, { ci: true, memoryFloor: O.some("4") })), memory })
    ).toEqual(MemoryFloor.cases.Environment.make({ gib: 4 }))
    // A 16 GiB runner never meets the workstation's 24 GiB, so no floor holds it.
    const runner = O.some(memoryOf({ totalGib: 16, availableGib: 14, swapFreeGib: 4 }))
    expect(MemoryFloor.guards.Off(memoryFloorOf({ host: twelve, memory: runner }))).toBe(true)
    expect(MemoryFloor.guards.Off(memoryFloorOf({ host: twelve, memory: O.none() }))).toBe(true)
  })

  it("holds a run under it and lets one at or above it go", () => {
    const floor = MemoryFloor.cases.Budget.make({ gib: 24 })
    expect(memoryShort({ memory: workstation(8.5), floor })).toBe(true)
    expect(memoryShort({ memory: workstation(24), floor })).toBe(false)
    expect(memoryShort({ memory: workstation(8.5), floor: MemoryFloor.cases.Off.make({ reason: "test" }) })).toBe(false)
  })
})

describe("the tasks the memory above the floor carries", () => {
  const floor = MemoryFloor.cases.Budget.make({ gib: 24 })
  const threeByThree = CheckWidths.make({
    turbo: Width.cases.Derived.make({ count: 3 }),
    vitest: Width.cases.Derived.make({ count: 3 })
  })

  it("are the memory above the floor at about 3 GiB a task, at least one", () => {
    expect(tasksCarried({ memory: workstation(61), floor })).toEqual(O.some(12))
    expect(tasksCarried({ memory: workstation(30), floor })).toEqual(O.some(2))
    expect(tasksCarried({ memory: workstation(25), floor })).toEqual(O.some(1))
    expect(tasksCarried({ memory: workstation(30), floor: MemoryFloor.cases.Off.make({ reason: "test" }) })).toEqual(
      O.none()
    )
  })

  it("only lower turbo's width, never vitest's, and never a width the caller named", () => {
    expect(memoryWidths({ widths: threeByThree, memory: workstation(61), floor, cpus: 12 })).toEqual(threeByThree)
    expect(memoryWidths({ widths: threeByThree, memory: workstation(30), floor, cpus: 12 })).toEqual(
      CheckWidths.make({
        turbo: Width.cases.Memory.make({ count: 2, perTaskGib: 3 }),
        vitest: threeByThree.vitest
      })
    )
    const caller = CheckWidths.make(Struct.assign(threeByThree, { turbo: Width.cases.Caller.make({ text: "8" }) }))
    expect(memoryWidths({ widths: caller, memory: workstation(25), floor, cpus: 12 })).toEqual(caller)
  })

  it("are the last stage of a run's widths, after the sharing and the ceilings", () => {
    const run = HostRun.make({ runs: 1, file: O.none() })
    const alone = runWidths({ args: ["run", "check"], host: twelve, run, lanes: 1 })
    expect(alone.turbo).toEqual(Width.cases.Derived.make({ count: 3 }))
    const short = runWidths({
      args: ["run", "check"],
      host: twelve,
      run,
      lanes: 1,
      memory: MemoryAtStart.make({ memory: workstation(27), floor })
    })
    expect(short.turbo).toEqual(Width.cases.Memory.make({ count: 1, perTaskGib: 3 }))
  })
})

describe("a check run's wait for memory", () => {
  it.effect(
    "starts at once above the floor, saying so with the floor and the reading",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const readings = yield* Ref.make<ReadonlyArray<HostMemory>>([workstation(61)])
      const mark = yield* consoleMark
      const gate = yield* memoryGate(twelve).pipe(Effect.provideService(HostBudget, hostReading(readings)))
      expect(Duration.isZero(gate.waited)).toBe(true)
      expect(O.map(gate.start, (start) => start.floor)).toEqual(O.some(MemoryFloor.cases.Budget.make({ gib: 24 })))
      const [logs] = yield* linesSince(mark)
      expect(logs).toHaveLength(1)
      expect(String(logs[0])).toContain("Memory: started at once: 61.0 GiB available and 30.0 GiB of swap free")
      expect(String(logs[0])).toContain("the floor of 24 GiB")
      expect(String(logs[0])).toContain("carries 12 tasks at once")
    })
  )

  it.effect(
    "waits under the floor, saying so once, and starts when the reading rises",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const readings = yield* Ref.make<ReadonlyArray<HostMemory>>([workstation(8.5), workstation(9), workstation(30)])
      const mark = yield* consoleMark
      const fiber = yield* Effect.forkChild(
        memoryGate(twelve).pipe(Effect.provideService(HostBudget, hostReading(readings)))
      )
      yield* untilPrinted({ mark, text: "Waiting for memory" })
      yield* TestClock.adjust(memoryPollEvery)
      // Still under the floor after one look: no second line, and the run has not started.
      const [between] = yield* linesSince(mark)
      expect(between).toHaveLength(1)
      yield* TestClock.adjust(memoryPollEvery)
      const gate = yield* Fiber.join(fiber)
      expect(Duration.toMillis(gate.waited)).toBe(memoryPollEvery.pipe(Duration.times(2), Duration.toMillis))
      const [logs] = yield* linesSince(mark)
      expect(logs).toHaveLength(2)
      expect(String(logs[0])).toContain(
        "Waiting for memory: 8.5 GiB available and 30.0 GiB of swap free, under the floor of 24 GiB"
      )
      expect(String(logs[0])).toContain("about 3 GiB")
      expect(String(logs[1])).toContain("Memory returned after 10s, so it starts: 30.0 GiB available")
    })
  )

  it.effect(
    "on CI waits for a floor it was given at most its limit, then starts and says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const readings = yield* Ref.make<ReadonlyArray<HostMemory>>([workstation(2)])
      const mark = yield* consoleMark
      const host = HostReadings.make(Struct.assign(twelve, { ci: true, memoryFloor: O.some("8") }))
      const fiber = yield* Effect.forkChild(
        memoryGate(host).pipe(Effect.provideService(HostBudget, hostReading(readings)))
      )
      yield* untilPrinted({ mark, text: "Waiting for memory" })
      yield* TestClock.adjust(ciMemoryWaitLimit)
      const gate = yield* Fiber.join(fiber)
      expect(Duration.isGreaterThanOrEqualTo(gate.waited, ciMemoryWaitLimit)).toBe(true)
      const [logs] = yield* linesSince(mark)
      expect(String(logs[0])).toContain("since on CI a run never waits longer")
      expect(String(A.getUnsafe(logs, logs.length - 1))).toContain("the longest a run on CI waits, so it starts")
    })
  )

  it.effect(
    "starts at once on CI with no floor named, and where the host's memory cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const low = yield* Ref.make<ReadonlyArray<HostMemory>>([workstation(2)])
      const onCi = yield* memoryGate(HostReadings.make(Struct.assign(twelve, { ci: true }))).pipe(
        Effect.provideService(HostBudget, hostReading(low))
      )
      expect(Duration.isZero(onCi.waited)).toBe(true)
      const unread = yield* memoryGate(twelve).pipe(
        Effect.provideService(
          HostBudget,
          HostBudget.of({
            ...hostReading(low),
            memory: Effect.succeedNone
          })
        )
      )
      expect(unread.start).toEqual(O.none())
    })
  )
})

describe("a wait whose memory can no longer be read", () => {
  it.effect(
    "starts, held by no floor and with no memory cap, and says so",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const readings = yield* Ref.make<ReadonlyArray<O.Option<HostMemory>>>([O.some(workstation(8.5)), O.none()])
      const unused = yield* Ref.make<ReadonlyArray<HostMemory>>([])
      const host = HostBudget.of({
        ...hostReading(unused),
        memory: Ref.modify(readings, (left) => [O.flatten(A.head(left)), A.drop(left, 1)] as const)
      })
      const mark = yield* consoleMark
      const fiber = yield* Effect.forkChild(memoryGate(twelve).pipe(Effect.provideService(HostBudget, host)))
      yield* untilPrinted({ mark, text: "Waiting for memory" })
      yield* TestClock.adjust(memoryPollEvery)
      const gate = yield* Fiber.join(fiber)
      expect(gate.start).toEqual(O.none())
      const [logs] = yield* linesSince(mark)
      expect(String(A.getUnsafe(logs, logs.length - 1))).toContain("could not be read after 5s of waiting")
    })
  )
})

describe("the host's memory from /proc", () => {
  it("reads MemTotal, MemAvailable and SwapFree from meminfo, and none when one is missing", () => {
    expect(hostMemoryOf(meminfo({ totalGib: 125, availableGib: 61, swapFreeGib: 30 }))).toEqual(O.some(workstation(61)))
    expect(hostMemoryOf("MemTotal: 1024 kB\nSwapFree: 0 kB\n")).toEqual(O.none())
  })

  it.effect(
    "is read anew each time from the /proc it is given, with the floor variable and CI read beside the widths",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError> {
      const seen = yield* inTree(
        { "proc/meminfo": meminfo({ totalGib: 125, availableGib: 8, swapFreeGib: 30 }) },
        Effect.gen(function* () {
          const repo = yield* Repo
          const built = yield* Layer.build(HostBudget.layerAt({ procRoot: repo.join(repo.root, "proc") }))
          const host = Context.get(built, HostBudget)
          const before = yield* host.memory
          yield* repo.write(
            repo.join(repo.root, "proc/meminfo"),
            meminfo({ totalGib: 125, availableGib: 40, swapFreeGib: 30 })
          )
          const after = yield* host.memory
          const readings = yield* host.readings.pipe(
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromUnknown({ HOME: repo.root, CI: "true", BEEP_MEMORY_FLOOR_GIB: "12" })
            )
          )
          const wrong = yield* host.readings.pipe(
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromUnknown({ HOME: repo.root, BEEP_MEMORY_FLOOR_GIB: "24 GiB" })
            )
          )
          const noProc = yield* Layer.build(HostBudget.layerAt({ procRoot: repo.join(repo.root, "no-proc") }))
          const missing = Context.get(noProc, HostBudget)
          return { before, after, readings, wrong, unread: yield* missing.memory }
        })
      )
      expect(O.map(seen.before, (memory) => memory.availableKib)).toEqual(O.some(8 * kibPerGib))
      expect(O.map(seen.after, (memory) => memory.availableKib)).toEqual(O.some(40 * kibPerGib))
      expect(seen.readings.ci).toBe(true)
      expect(seen.readings.memoryFloor).toEqual(O.some("12"))
      expect(seen.wrong.memoryFloor).toEqual(O.none())
      expect(seen.wrong.ci).toBe(false)
      expect(seen.unread).toEqual(O.none())
    })
  )
})

describe("the check runner under the floor's budget", () => {
  it.effect(
    "starts turbo at once above the floor, no wider than the memory above it carries",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckRunFailed | Config.ConfigError> {
      const words = yield* inTree(
        {
          "bin/turbo": A.join(["#!/bin/sh", "printf '%s\\n' \"$@\" > words.txt"], "\n")
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const bin = repo.join(repo.root, "bin")
          expect((yield* repo.run("chmod", ["+x", repo.join(bin, "turbo")])).code).toBe(0)
          const oldPath = yield* Config.String("PATH")
          const readings = yield* Ref.make<ReadonlyArray<HostMemory>>([workstation(28)])
          const mark = yield* consoleMark
          yield* Effect.acquireUseRelease(
            Effect.sync(() => {
              vi.stubEnv("PATH", `${bin}:${oldPath}`)
              vi.stubEnv("VITEST_MAX_WORKERS", "")
            }),
            () =>
              checkRun(["turbo", "run", "check"]).pipe(
                Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({})),
                Effect.provideService(HostBudget, hostReading(readings))
              ),
            () => Effect.sync(() => vi.unstubAllEnvs())
          )
          const [logs] = yield* linesSince(mark)
          expect(String(logs[0])).toContain("Memory: started at once: 28.0 GiB available")
          expect(String(logs[1])).toContain("at most 1 by the memory above the floor, about 3 GiB a task")
          const written = yield* repo.text(repo.join(repo.root, "words.txt"))
          return Str.split("\n")(Str.trim(written))
        })
      )
      expect(A.filter(words, Str.startsWith("--concurrency"))).toEqual(["--concurrency=1"])
    })
  )
})
