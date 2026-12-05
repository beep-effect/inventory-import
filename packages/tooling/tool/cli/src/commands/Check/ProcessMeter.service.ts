/**
 * What a check run's process tree costs: the CPU of this process and every descendant it reaped, and the most memory
 * the tree held at once, with the host at its worst beside it. A window opens when a run starts and ends when it ends.
 *
 * **Details**
 *
 * CPU comes from this process's own counters (`utime + stime + cutime + cstime`): the kernel adds a child's CPU to its
 * parent's when the parent reaps it, so the counters hold the exact total of every descendant reaped by then, which a
 * sampled sum would miss for each short process that lived between two samples. A descendant whose parent exits
 * without waiting for it is reaped by pid 1 or a subreaper instead, so its CPU is not counted. Memory comes from
 * sampling: every `sampleEvery` the tree is found by parent in the process table and each member's memory read; a
 * member reparented out of the tree is kept by its pid and start time, but one that left the tree between two
 * samples, before it was ever seen, is missed. Every `/proc` read is `ProcessTable`'s; this module reads no file.
 *
 * One sampler serves a process: windows open at once (a run and a part of it) share its samples and keep their own
 * maxima, and it stops when the last window ends.
 *
 * The one thing not to break: a window never fails. Where `/proc` cannot be read it ends "not measured" with the
 * reason, never with a zero.
 *
 * @packageDocumentation
 */

import * as Os from "node:os"

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Semaphore from "effect/Semaphore"

import { $I } from "../../internal/identity.ts"
import {
  CpuUsage,
  HostLoad,
  HostSpan,
  MemoryUsage,
  MeterReading,
  ProgramPeak,
  besideEverySamples,
  clockTicksPerSecond,
  heaviestKept,
  sampleEvery
} from "./CheckRecord.schema.ts"
import { HostBudget } from "./HostBudget.service.ts"
import type { HostSample, ProcStat } from "./ProcessTable.schema.ts"
import { programOf, treeOf } from "./ProcessTable.schema.ts"
import { ProcessTable } from "./ProcessTable.service.ts"

/**
 * One window of measuring, from `open` to `end`.
 *
 * @category models
 */
export interface MeterWindow {
  /**
   * Ends the window and says what the tree used since it opened. Ending it twice gives the same reading. Never fails:
   * what could not be read is not measured, with the reason.
   */
  readonly end: Effect.Effect<MeterReading>
}

/**
 * What a recorder asks of the meter.
 *
 * @category services
 */
export interface ProcessMeterShape {
  /**
   * Starts measuring this process and its descendants: one sample now, then one every `sampleEvery` while any window
   * is open. A window never ended is closed with its scope.
   */
  readonly open: Effect.Effect<MeterWindow, never, Scope.Scope>
  /** The host now: its CPUs, memory, swap, load and pressure; none where `/proc` cannot be read. */
  readonly host: Effect.Effect<O.Option<HostLoad>>
}

/** One program's numbers, at one sample or at its most over a window. */
interface ProgramAt {
  readonly processes: number
  readonly largestKib: number
  readonly threads: number
}

/** One sample of the tree and the host. */
interface Sample {
  readonly anonKib: number
  readonly residentKib: number
  readonly largestKib: number
  readonly processes: number
  readonly threads: number
  readonly programs: HashMap.HashMap<string, ProgramAt>
  readonly host: O.Option<HostSample>
  readonly beside: O.Option<number>
}

/** A window's maxima over the samples it saw, and the first reason a sample could not be taken. */
interface Peaks {
  readonly samples: number
  readonly anonKib: number
  readonly residentKib: number
  readonly largestKib: number
  readonly processes: number
  readonly threads: number
  readonly programs: HashMap.HashMap<string, ProgramAt>
  readonly leastAvailableKib: O.Option<number>
  readonly mostSwapUsedKib: O.Option<number>
  readonly mostPressure: O.Option<number>
  readonly besideMost: number
  readonly lastProcesses: number
  readonly failure: O.Option<string>
}

/** A window before its first sample. */
const noPeaks: Peaks = {
  samples: 0,
  anonKib: 0,
  residentKib: 0,
  largestKib: 0,
  processes: 0,
  threads: 0,
  programs: HashMap.empty(),
  leastAvailableKib: O.none(),
  mostSwapUsedKib: O.none(),
  mostPressure: O.none(),
  besideMost: 0,
  lastProcesses: 0,
  failure: O.none()
}

/** The larger of two numbers where either may be missing. */
const most = (pair: { readonly left: O.Option<number>; readonly right: O.Option<number> }): O.Option<number> =>
  O.isNone(pair.left)
    ? pair.right
    : O.isNone(pair.right)
      ? pair.left
      : O.some(Math.max(pair.left.value, pair.right.value))

/** The smaller of two numbers where either may be missing. */
const least = (pair: { readonly left: O.Option<number>; readonly right: O.Option<number> }): O.Option<number> =>
  O.isNone(pair.left)
    ? pair.right
    : O.isNone(pair.right)
      ? pair.left
      : O.some(Math.min(pair.left.value, pair.right.value))

/** Two programs' numbers, each at its most. */
const programMost = (pair: { readonly left: ProgramAt; readonly right: ProgramAt }): ProgramAt => ({
  processes: Math.max(pair.left.processes, pair.right.processes),
  largestKib: Math.max(pair.left.largestKib, pair.right.largestKib),
  threads: Math.max(pair.left.threads, pair.right.threads)
})

/**
 * A window's maxima with one more sample: the peak is the largest sum at one sample, never the sum of each process's
 * own peak. A sample that could not be taken keeps the first reason and changes no number.
 */
const foldSample: {
  (taken: Result.Result<Sample, string>): (peaks: Peaks) => Peaks
  (peaks: Peaks, taken: Result.Result<Sample, string>): Peaks
} = dual(2, (peaks: Peaks, taken: Result.Result<Sample, string>): Peaks =>
  Result.match(taken, {
    onFailure: (reason) => ({ ...peaks, failure: O.orElse(peaks.failure, () => O.some(reason)) }),
    onSuccess: (sample) => ({
      ...peaks,
      samples: peaks.samples + 1,
      anonKib: Math.max(peaks.anonKib, sample.anonKib),
      residentKib: Math.max(peaks.residentKib, sample.residentKib),
      largestKib: Math.max(peaks.largestKib, sample.largestKib),
      processes: Math.max(peaks.processes, sample.processes),
      threads: Math.max(peaks.threads, sample.threads),
      programs: HashMap.reduce(sample.programs, peaks.programs, (programs, at, program) =>
        HashMap.set(
          programs,
          program,
          programs.pipe(
            HashMap.get(program),
            O.match({
              onNone: () => at,
              onSome: (seen) => programMost({ left: seen, right: at })
            })
          )
        )
      ),
      leastAvailableKib: least({
        left: peaks.leastAvailableKib,
        right: O.map(sample.host, (host) => host.availableKib)
      }),
      mostSwapUsedKib: most({
        left: peaks.mostSwapUsedKib,
        right: O.map(sample.host, (host) => Math.max(0, host.swapTotalKib - host.swapFreeKib))
      }),
      mostPressure: most({
        left: peaks.mostPressure,
        right: O.flatMap(sample.host, (host) => host.memoryPressure10)
      }),
      besideMost: Math.max(
        peaks.besideMost,
        O.getOrElse(sample.beside, () => 0)
      ),
      lastProcesses: sample.processes
    })
  })
)

/** Programs by their largest process, largest first. */
const byLargest = Order.mapInput(Order.flip(Num.Order), ([, at]: readonly [string, ProgramAt]) => at.largestKib)

/** A window that measured nothing, with the reason, for CPU and memory both. */
const notMeasured = (reason: string): MeterReading =>
  MeterReading.make({
    cpu: CpuUsage.cases.NotMeasured.make({ reason }),
    memory: MemoryUsage.cases.NotMeasured.make({ reason }),
    host: O.none(),
    besideMost: 0
  })

/** What a window found: its CPU from the change in this process's counters, the rest from its maxima. */
const readingOf = (input: {
  readonly peaks: Peaks
  readonly ticksAtOpen: number
  readonly ticksAtEnd: Result.Result<number, string>
  readonly every: Duration.Duration
}): MeterReading => {
  const { peaks } = input
  const cpu = Result.match(input.ticksAtEnd, {
    onFailure: (reason) => CpuUsage.cases.NotMeasured.make({ reason }),
    onSuccess: (ticks) =>
      CpuUsage.cases.Measured.make({
        time: Duration.millis((Math.max(0, ticks - input.ticksAtOpen) * 1000) / clockTicksPerSecond)
      })
  })
  const heaviest = peaks.programs.pipe(
    HashMap.toEntries,
    A.sort(byLargest),
    A.take(heaviestKept),
    A.map(([program, at]) =>
      ProgramPeak.make({
        program,
        processesMost: at.processes,
        largestProcess: ByteSize.kibibytes(at.largestKib),
        threadsMost: at.threads
      })
    )
  )
  const memory = O.match(peaks.failure, {
    onSome: (reason) => MemoryUsage.cases.NotMeasured.make({ reason }),
    onNone: () =>
      peaks.samples === 0
        ? MemoryUsage.cases.NotMeasured.make({ reason: "no sample of the process tree was taken" })
        : MemoryUsage.cases.Measured.make({
            peakAnon: ByteSize.kibibytes(peaks.anonKib),
            peakResident: ByteSize.kibibytes(peaks.residentKib),
            largestProcess: ByteSize.kibibytes(peaks.largestKib),
            processesMost: peaks.processes,
            threadsMost: peaks.threads,
            samples: peaks.samples,
            every: input.every,
            leftRunning: Math.max(0, peaks.lastProcesses - 1),
            heaviest
          })
  })
  const host = O.map(
    O.all({ available: peaks.leastAvailableKib, swap: peaks.mostSwapUsedKib }),
    ({ available, swap }) =>
      HostSpan.make({
        leastAvailable: ByteSize.kibibytes(available),
        mostSwapUsed: ByteSize.kibibytes(swap),
        mostMemoryPressure10: peaks.mostPressure
      })
  )
  return MeterReading.make({ cpu, memory, host, besideMost: peaks.besideMost })
}

/** A process's key across samples: its pid with its start time, so a reused pid is another process. */
const memberKey = (stat: ProcStat): string => `${stat.pid}:${stat.startTicks}`

/** This process's CPU and its reaped children's, in clock ticks. */
const ticksOf = (stat: ProcStat) => stat.ownTicks + stat.reapedTicks

/** The meter over the process table, sampling every `every`. */
const meterEvery = Effect.fnUntraced(function* (
  every: Duration.Duration
): Effect.fn.Return<ProcessMeterShape, never, ProcessTable | HostBudget | Scope.Scope> {
  const table = yield* ProcessTable
  const budget = yield* HostBudget
  const scope = yield* Effect.scope
  const lock = yield* Semaphore.make(1)
  const windows = yield* Ref.make(HashMap.empty<number, Peaks>())
  const nextWindow = yield* Ref.make(0)
  const sampleCount = yield* Ref.make(0)
  const sampler = yield* Ref.make(O.none<Fiber.Fiber<never>>())
  // A program's name by `<pid>:<startTicks>`, so a command line is read once per process and a reused pid is read anew.
  const programs = yield* Ref.make(MutableHashMap.empty<string, string>())
  // The tree's members at the last sample, by `<pid>:<startTicks>`. A descendant whose parent exits without waiting
  // for it is reparented out of the tree (to pid 1 or a subreaper); it is kept by its key, with its own descendants,
  // for as long as it lives, so its memory still counts and it is still running when the run ends.
  const treeKeys = yield* Ref.make(HashSet.empty<string>())

  /** The program a member of the tree runs: its name, and for bun and node the script, read once per process. */
  const programOfStat = Effect.fnUntraced(function* (input: {
    readonly stat: ProcStat
    readonly known: MutableHashMap.MutableHashMap<string, string>
    readonly seen: MutableHashMap.MutableHashMap<string, string>
  }): Effect.fn.Return<string> {
    const { stat, known, seen } = input
    const key = `${stat.pid}:${stat.startTicks}`
    const named = MutableHashMap.get(known, key)
    if (O.isSome(named)) {
      MutableHashMap.set(seen, key, named.value)
      return named.value
    }
    const cmdline = A.contains(["bun", "node"], stat.name) ? yield* table.commandLine(stat.pid) : O.none<string>()
    const program = programOf({ name: stat.name, cmdline })
    MutableHashMap.set(seen, key, program)
    return program
  })

  /** One sample of the tree rooted at `root` and of the host; a reason when `/proc` cannot be listed. */
  const takeSample = Effect.fnUntraced(function* (root: number): Effect.fn.Return<Result.Result<Sample, string>> {
    const listed = yield* Effect.result(table.stats)
    if (Result.isFailure(listed)) return Result.fail(listed.failure.reason)
    const found = treeOf({ stats: listed.success, root })
    if (!A.isReadonlyArrayNonEmpty(found)) return Result.fail(`process ${root} is not in the process table`)
    const before = yield* Ref.get(treeKeys)
    const foundPids = HashSet.fromIterable(A.map(found, (stat) => stat.pid))
    const escaped = A.filter(
      listed.success,
      (stat) => !HashSet.has(foundPids, stat.pid) && HashSet.has(before, memberKey(stat))
    )
    const tree = A.dedupeWith(
      A.appendAll(
        found,
        A.flatMap(escaped, (stat) => treeOf({ stats: listed.success, root: stat.pid }))
      ),
      (left, right) => left.pid === right.pid
    )
    yield* Ref.set(treeKeys, HashSet.fromIterable(A.map(tree, memberKey)))
    const known = yield* Ref.get(programs)
    const seen = MutableHashMap.empty<string, string>()
    const read = yield* Effect.forEach(
      tree,
      (stat) =>
        Effect.flatMap(table.memory(stat.pid), (memory) =>
          O.match(memory, {
            onNone: () => Effect.succeedNone,
            onSome: (held) =>
              Effect.map(programOfStat({ stat, known, seen }), (program) => O.some({ stat, held, program }))
          })
        ),
      { concurrency: 8 }
    )
    const members = A.getSomes(read)
    yield* Ref.set(programs, seen)
    const programsAt = A.reduce(members, HashMap.empty<string, ProgramAt>(), (all, member) =>
      HashMap.set(all, member.program, {
        processes: all.pipe(
          HashMap.get(member.program),
          O.match({ onNone: () => 1, onSome: (at) => at.processes + 1 })
        ),
        largestKib: Math.max(
          member.held.peakKib,
          all.pipe(HashMap.get(member.program), O.match({ onNone: () => 0, onSome: (at) => at.largestKib }))
        ),
        threads: Math.max(
          member.stat.threads,
          all.pipe(HashMap.get(member.program), O.match({ onNone: () => 0, onSome: (at) => at.threads }))
        )
      })
    )
    const count = yield* Ref.getAndUpdate(sampleCount, Num.increment)
    const beside = count % besideEverySamples === 0 ? yield* Effect.asSome(budget.others) : O.none<number>()
    const host = yield* table.host
    return Result.succeed({
      anonKib: Num.sumAll(A.map(members, (member) => member.held.anonKib)),
      residentKib: Num.sumAll(A.map(members, (member) => member.held.residentKib)),
      largestKib: A.reduce(members, 0, (largest, member) => Math.max(largest, member.held.peakKib)),
      processes: members.length,
      threads: Num.sumAll(A.map(members, (member) => member.stat.threads)),
      programs: programsAt,
      host,
      beside
    })
  })

  /** One sample, folded into every open window. */
  const sampleAll = (root: number) =>
    Effect.flatMap(takeSample(root), (taken) => Ref.update(windows, HashMap.map(foldSample(taken))))

  /** Stops the sampler when no window is open. Called with the lock held. */
  const stopWhenIdle = Effect.gen(function* () {
    const open = yield* Ref.get(windows)
    if (!HashMap.isEmpty(open)) return
    const running = yield* Ref.getAndSet(sampler, O.none())
    if (O.isSome(running)) yield* Fiber.interrupt(running.value)
  })

  /** Takes the window `id` out, with its maxima; none when it was already taken. Called with the lock held. */
  const takeOut = (id: number) =>
    Ref.modify(windows, (open) => [HashMap.get(open, id), HashMap.remove(open, id)] as const)

  const open: ProcessMeterShape["open"] = Effect.gen(function* () {
    const atOpen = yield* Effect.result(table.self)
    if (Result.isFailure(atOpen)) {
      const reading = notMeasured(atOpen.failure.reason)
      return { end: Effect.succeed(reading) }
    }
    const root = atOpen.success.pid
    const ticksAtOpen = ticksOf(atOpen.success)
    const id = yield* Ref.getAndUpdate(nextWindow, Num.increment)
    yield* Semaphore.withPermit(
      lock,
      Effect.gen(function* () {
        yield* Ref.update(windows, HashMap.set(id, noPeaks))
        yield* sampleAll(root)
        const running = yield* Ref.get(sampler)
        if (O.isNone(running)) {
          const fiber = yield* sampleAll(root).pipe(Effect.delay(every), Effect.forever, Effect.forkIn(scope))
          yield* Ref.set(sampler, O.some(fiber))
        }
      })
    )
    yield* Effect.addFinalizer(() => takeOut(id).pipe(Effect.andThen(stopWhenIdle), Semaphore.withPermit(lock)))
    const end = yield* Effect.cached(
      Effect.gen(function* () {
        const peaks = yield* Semaphore.withPermit(
          lock,
          Effect.gen(function* () {
            yield* sampleAll(root)
            const own = yield* takeOut(id)
            yield* stopWhenIdle
            return O.getOrElse(own, () => noPeaks)
          })
        )
        const atEnd = yield* Effect.result(table.self)
        return readingOf({
          peaks,
          ticksAtOpen,
          ticksAtEnd: Result.mapBoth(atEnd, { onFailure: (failure) => failure.reason, onSuccess: ticksOf }),
          every
        })
      })
    )
    return { end }
  })

  const host: ProcessMeterShape["host"] = Effect.map(
    table.host,
    O.map((sample) =>
      HostLoad.make({
        cpus: Math.max(1, Os.availableParallelism()),
        memory: ByteSize.kibibytes(sample.totalKib),
        available: ByteSize.kibibytes(sample.availableKib),
        swapUsed: ByteSize.kibibytes(Math.max(0, sample.swapTotalKib - sample.swapFreeKib)),
        load1: sample.load1,
        memoryPressure10: sample.memoryPressure10
      })
    )
  )

  return { open, host }
})

/**
 * Measures what a check run's process tree costs.
 *
 * @category services
 */
export class ProcessMeter extends Context.Service<ProcessMeter, ProcessMeterShape>()($I.id("ProcessMeter")) {
  /**
   * The real meter: a sample every `sampleEvery` over the process table, the host's budget counting the runs beside.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<ProcessMeter, never, ProcessTable | HostBudget> = sampleEvery.pipe(
    meterEvery,
    Effect.map(ProcessMeter.of),
    Layer.effect(ProcessMeter)
  )

  /**
   * A meter that samples every `every`: for a test, which cannot wait two seconds a sample.
   *
   * @category layers
   */
  static readonly layerEvery = (
    every: Duration.Duration
  ): Layer.Layer<ProcessMeter, never, ProcessTable | HostBudget> =>
    every.pipe(meterEvery, Effect.map(ProcessMeter.of), Layer.effect(ProcessMeter))

  /**
   * Measures nothing: every window ends not measured, "not measured in a test", and the host is none.
   *
   * @category layers
   */
  static readonly layerNone: Layer.Layer<ProcessMeter> = Layer.sync(ProcessMeter, () => {
    const open: ProcessMeterShape["open"] = Effect.succeed({
      end: Effect.succeed(notMeasured("not measured in a test"))
    })
    const host: ProcessMeterShape["host"] = Effect.succeedNone
    return ProcessMeter.of({ open, host })
  })
}
