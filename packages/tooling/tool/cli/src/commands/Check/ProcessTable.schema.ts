/**
 * The kernel's words about processes and the host, read from `/proc` text by pure functions: one process's stat line
 * and memory, the host's memory, swap, load and pressure, a process's descendants by parent, the name a program goes
 * by in a record, the boot and the PID namespace a process runs in, and the file system a folder is on. Every memory
 * number here is KiB and every time a clock tick, as the kernel writes them; bytes and durations are made where a
 * record is written.
 *
 * **Details**
 *
 * `ProcessTable.service.ts` is the one reader of `/proc` for processes; these functions are what it makes of the text.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"

/** A count of zero or more. */
const Count0 = S.Int.check(S.isGreaterThanOrEqualTo(0))

/** A count of at least one: a pid. */
const Pid = S.Int.check(S.isGreaterThanOrEqualTo(1))

/**
 * One process as /proc/<pid>/stat says it
 *
 * **Details**
 *
 * One process as `/proc/<pid>/stat` says it: the fields a meter and a reaper read. `name` is the text between the
 * first `(` and the last `)`, since a command's name may hold both and spaces too.
 *
 * @see {@link ProcStat.Encoded} for fields such as `pid` and `name`
 * @category models
 */
export class ProcStat extends S.Opaque<ProcStat, { readonly brand: unique symbol }>()(
  S.Struct({
    pid: Pid.pipe(S.annotateKey({ description: "Field 1: the process" })),
    name: S.String.pipe(S.annotateKey({ description: "Field 2, comm: the command's name, at most 15 characters" })),
    zombie: S.Boolean.pipe(
      S.annotateKey({ description: "Field 3 is Z or X: the process has ended and only its exit status is left" })
    ),
    ppid: Count0.pipe(S.annotateKey({ description: "Field 4: the parent; 0 for the kernel's own first processes" })),
    group: Count0.pipe(S.annotateKey({ description: "Field 5: the process group" })),
    ownTicks: Count0.pipe(S.annotateKey({ description: "utime + stime (fields 14 and 15), in clock ticks" })),
    reapedTicks: Count0.pipe(
      S.annotateKey({
        description: "cutime + cstime (fields 16 and 17): the children it has waited for, in clock ticks"
      })
    ),
    threads: Count0.pipe(S.annotateKey({ description: "Field 20, num_threads" })),
    startTicks: Count0.pipe(
      S.annotateKey({ description: "Field 22: clock ticks after boot when it started, which tells a reused pid apart" })
    )
  }).pipe($I.annotate("ProcStat", { description: "One process as /proc/<pid>/stat says it" }))
) {
  static readonly decodeOption = S.decodeOption(ProcStat)
}

export declare namespace ProcStat {
  /**
   * `ProcStat` as it is written.
   *
   * @see {@link ProcStat} for the schema that checks fields such as `pid` and `name`
   * @category models
   */
  export interface Encoded {
    readonly pid: number
    readonly name: string
    readonly zombie: boolean
    readonly ppid: number
    readonly group: number
    readonly ownTicks: number
    readonly reapedTicks: number
    readonly threads: number
    readonly startTicks: number
  }
}

/** A whole number written in decimal, as the kernel writes every field read here. */
const KernelIntegerText = S.String.check(S.isPattern(/^-?[0-9]+$/)).pipe(
  S.decodeTo(S.Int, SchemaTransformation.numberFromString),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * One process from its `/proc/<pid>/stat` line, or none for text that is not one. The name is cut at the last `)`, so
 * a name holding `)` and spaces is read whole and every field after it keeps its place.
 *
 * @category converting
 */
export const procStatOf = (text: string): O.Option<ProcStat> =>
  O.gen(function* () {
    const open = yield* Str.indexOf("(")(text)
    const close = yield* Str.lastIndexOf(")")(text)
    if (close < open) return yield* O.none()
    const pid = yield* KernelIntegerText.decodeOption(Str.trim(Str.slice(0, open)(text)))
    const name = Str.slice(open + 1, close)(text)
    // Field 3 (the state) is the first word after the name, so field n is at n - 3.
    const fields = A.filter(Str.split(" ")(Str.trim(Str.slice(close + 1)(text))), Str.isNonEmpty)
    const field = (n: number) => O.flatMap(A.get(fields, n - 3), KernelIntegerText.decodeOption)
    const state = yield* A.head(fields)
    const utime = yield* field(14)
    const stime = yield* field(15)
    const cutime = yield* field(16)
    const cstime = yield* field(17)
    return yield* ProcStat.decodeOption({
      pid,
      name,
      zombie: state === "Z" || state === "X",
      ppid: yield* field(4),
      group: yield* field(5),
      ownTicks: utime + stime,
      reapedTicks: cutime + cstime,
      threads: yield* field(20),
      startTicks: yield* field(22)
    })
  })

/**
 * A process's memory from /proc/<pid>/status, in KiB
 *
 * **Details**
 *
 * A process's memory as `/proc/<pid>/status` says it, in KiB. A kernel thread has no `Rss` lines and reads as zeros.
 *
 * @see {@link ProcMemory.Encoded} for fields such as `anonKib` and `residentKib`
 * @category models
 */
export class ProcMemory extends S.Opaque<ProcMemory, { readonly brand: unique symbol }>()(
  S.Struct({
    anonKib: Count0.pipe(
      S.annotateKey({ description: "RssAnon: heap and stacks, shared only by a fork's copy-on-write pages" })
    ),
    residentKib: Count0.pipe(
      S.annotateKey({ description: "VmRSS: RssAnon + RssFile + RssShmem; a shared file page counts once per process" })
    ),
    peakKib: Count0.pipe(S.annotateKey({ description: "VmHWM: this process's own high-water mark of VmRSS" }))
  }).pipe($I.annotate("ProcMemory", { description: "A process's memory from /proc/<pid>/status, in KiB" }))
) {}

export declare namespace ProcMemory {
  /**
   * `ProcMemory` as it is written.
   *
   * @see {@link ProcMemory} for the schema that checks fields such as `anonKib` and `residentKib`
   * @category models
   */
  export interface Encoded {
    readonly anonKib: number
    readonly residentKib: number
    readonly peakKib: number
  }
}

/**
 * The value of the line `<key>:` of a `/proc` key-value file (`status`, `meminfo`), its first word read as a whole
 * number: `VmRSS:	  1234 kB` is 1234.
 */
const keyedNumber = (input: { readonly text: string; readonly key: string }): O.Option<number> =>
  A.findFirst(Str.split("\n")(input.text), (line) =>
    Str.startsWith(`${input.key}:`)(line)
      ? O.flatMap(
          A.head(A.filter(Str.split(/\s+/)(Str.trim(Str.slice(input.key.length + 1)(line))), Str.isNonEmpty)),
          KernelIntegerText.decodeOption
        )
      : O.none()
  )

/**
 * A process's memory from its `/proc/<pid>/status` text. A line that is missing, as on a kernel thread, reads as 0.
 *
 * @category converting
 */
export const procMemoryOf = (text: string): ProcMemory => {
  const kib = (key: string) => O.getOrElse(keyedNumber({ text, key }), () => 0)
  return ProcMemory.make({ anonKib: kib("RssAnon"), residentKib: kib("VmRSS"), peakKib: kib("VmHWM") })
}

/**
 * One reading of the host's memory, swap and load
 *
 * **Details**
 *
 * One reading of the host from `/proc/meminfo`, `/proc/loadavg` and `/proc/pressure/memory`.
 *
 * @see {@link HostSample.Encoded} for fields such as `totalKib` and `availableKib`
 * @category models
 */
export class HostSample extends S.Opaque<HostSample, { readonly brand: unique symbol }>()(
  S.Struct({
    totalKib: Count0.pipe(S.annotateKey({ description: "MemTotal, in KiB" })),
    availableKib: Count0.pipe(S.annotateKey({ description: "MemAvailable, in KiB" })),
    swapTotalKib: Count0.pipe(S.annotateKey({ description: "SwapTotal, in KiB" })),
    swapFreeKib: Count0.pipe(S.annotateKey({ description: "SwapFree, in KiB" })),
    load1: S.Finite.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The load average over one minute, the first word of /proc/loadavg" })
    ),
    memoryPressure10: S.Finite.check(S.isBetween({ minimum: 0, maximum: 100 })).pipe(
      S.annotateKey({ description: "PSI memory `some avg10`, a percentage; none where the kernel has no PSI" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("HostSample", { description: "One reading of the host's memory, swap and load" }))
) {
  static readonly decodeOption = S.decodeOption(HostSample)
}

export declare namespace HostSample {
  /**
   * `HostSample` as it is written.
   *
   * @see {@link HostSample} for the schema that checks fields such as `totalKib` and `availableKib`
   * @category models
   */
  export interface Encoded {
    readonly totalKib: number
    readonly availableKib: number
    readonly swapTotalKib: number
    readonly swapFreeKib: number
    readonly load1: number
    readonly memoryPressure10?: number
  }
}

/**
 * The host's memory as a check run reads it before it starts
 *
 * **Details**
 *
 * Three lines of `/proc/meminfo`: `MemTotal`, `MemAvailable` (the kernel's estimate of what can be given without
 * swapping) and `SwapFree`. A check run waits on `MemAvailable` alone and says `SwapFree` beside it.
 *
 * @see {@link HostMemory.Encoded} for fields such as `totalKib` and `availableKib`
 * @category models
 */
export class HostMemory extends S.Opaque<HostMemory, { readonly brand: unique symbol }>()(
  S.Struct({
    totalKib: Count0.pipe(S.annotateKey({ description: "MemTotal, in KiB" })),
    availableKib: Count0.pipe(S.annotateKey({ description: "MemAvailable, in KiB" })),
    swapFreeKib: Count0.pipe(S.annotateKey({ description: "SwapFree, in KiB" }))
  }).pipe($I.annotate("HostMemory", { description: "The host's memory as a check run reads it before it starts" }))
) {
  static readonly decodeOption = S.decodeOption(HostMemory)
}

export declare namespace HostMemory {
  /**
   * `HostMemory` as it is written.
   *
   * @see {@link HostMemory} for the schema that checks fields such as `totalKib` and `availableKib`
   * @category models
   */
  export interface Encoded {
    readonly totalKib: number
    readonly availableKib: number
    readonly swapFreeKib: number
  }
}

/**
 * The host's memory from the text of `/proc/meminfo`, or none when a line it reads is missing.
 *
 * @category converting
 */
export const hostMemoryOf = (meminfo: string): O.Option<HostMemory> =>
  O.gen(function* () {
    const kib = (key: string) => keyedNumber({ text: meminfo, key })
    return yield* HostMemory.decodeOption({
      totalKib: yield* kib("MemTotal"),
      availableKib: yield* kib("MemAvailable"),
      swapFreeKib: yield* kib("SwapFree")
    })
  })

/** A decimal number with a fraction, as `/proc/loadavg` and `/proc/pressure/memory` write one. */
const KernelFractionText = S.String.check(S.isPattern(/^[0-9]+(\.[0-9]+)?$/)).pipe(
  S.decodeTo(S.Finite, SchemaTransformation.numberFromString),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/** The `avg10` of the `some` line of `/proc/pressure/memory`. */
const someAvg10 = (pressure: string): O.Option<number> =>
  A.findFirst(Str.split("\n")(pressure), (line) =>
    Str.startsWith("some ")(line)
      ? A.findFirst(Str.split(" ")(line), (word) =>
          Str.startsWith("avg10=")(word) ? KernelFractionText.decodeOption(Str.slice("avg10=".length)(word)) : O.none()
        )
      : O.none()
  )

/**
 * The host from its files' text, or none when `meminfo` or `loadavg` lacks what is read: memory pressure is none where
 * the kernel has no PSI, and the rest is still read.
 *
 * @category converting
 */
export const hostSampleOf = (input: {
  readonly meminfo: string
  readonly loadavg: string
  readonly pressure: O.Option<string>
}): O.Option<HostSample> =>
  O.gen(function* () {
    const kib = (key: string) => keyedNumber({ text: input.meminfo, key })
    return yield* HostSample.decodeOption({
      totalKib: yield* kib("MemTotal"),
      availableKib: yield* kib("MemAvailable"),
      swapTotalKib: yield* kib("SwapTotal"),
      swapFreeKib: yield* kib("SwapFree"),
      load1: yield* O.flatMap(A.head(Str.split(" ")(Str.trim(input.loadavg))), KernelFractionText.decodeOption),
      ...input.pressure.pipe(
        O.flatMap(someAvg10),
        O.match({
          onNone: () => ({}),
          onSome: (memoryPressure10) => ({ memoryPressure10 })
        })
      )
    })
  })

/**
 * The host's uptime in seconds from its `/proc/uptime` text, the first of its two numbers; none for text that is not
 * one. A process's age is this less its start (`ProcStat.startTicks`) in seconds.
 *
 * @category converting
 */
export const uptimeOf = (text: string): O.Option<number> =>
  O.flatMap(A.head(Str.split(" ")(Str.trim(text))), KernelFractionText.decodeOption)

/**
 * Every root and every process descended from one by parent, the roots first and each generation after the one
 * before, each process once; nothing else, so a sibling, a parent and an orphan taken in by pid 1 are left out. A root
 * that is none of `stats` adds nothing. When `acceptChild` is given, only edges passing that predicate are walked.
 *
 * @category getters
 */
export const treesOf = (input: {
  readonly stats: ReadonlyArray<ProcStat>
  readonly roots: ReadonlyArray<number>
  readonly acceptChild?: (edge: { readonly parent: ProcStat; readonly child: ProcStat }) => boolean
}): ReadonlyArray<ProcStat> => {
  const children = A.groupBy(input.stats, (stat) => `${stat.ppid}`)
  const rootPids = HashSet.fromIterable(input.roots)
  const roots = A.filter(input.stats, (stat) => HashSet.has(rootPids, stat.pid))
  const acceptChild = input.acceptChild
  const childrenOf = (parent: ProcStat): ReadonlyArray<ProcStat> => {
    const rows = O.getOrElse(R.get(children, `${parent.pid}`), A.empty<ProcStat>)
    return acceptChild === undefined ? rows : A.filter(rows, (child) => acceptChild({ parent, child }))
  }
  const generations = Iterable.unfold({ generation: roots, seen: HashSet.empty<number>() }, ({ generation, seen }) => {
    // Overlapping roots and cycles can revisit a pid within one generation or across generations.
    const [visited, candidates] = A.mapAccum(
      generation,
      seen,
      (known, stat): [HashSet.HashSet<number>, O.Option<ProcStat>] =>
        HashSet.has(known, stat.pid) ? [known, O.none()] : [HashSet.add(known, stat.pid), O.some(stat)]
    )
    const fresh = A.getSomes(candidates)
    if (!A.isReadonlyArrayNonEmpty(fresh)) return O.none()
    return O.some([fresh, { generation: A.flatMap(fresh, childrenOf), seen: visited }])
  })
  return A.fromIterable(Iterable.flatten(generations))
}

/**
 * `root` and every process descended from it by parent, root first and each generation after the one before; nothing
 * else, so a sibling, the parent and an orphan taken in by pid 1 are left out. None of `stats` being `root` gives an
 * empty tree.
 *
 * @category getters
 */
export const treeOf = (input: {
  readonly stats: ReadonlyArray<ProcStat>
  readonly root: number
}): ReadonlyArray<ProcStat> => treesOf({ stats: input.stats, roots: [input.root] })

/**
 * One process, told apart from a later one with its pid by its start in clock ticks after boot
 *
 * @see {@link ProcessIdentity.Encoded} for the `pid` and `startTicks` fields
 * @category models
 */
export class ProcessIdentity extends S.Opaque<ProcessIdentity, { readonly brand: unique symbol }>()(
  S.Struct({
    pid: Pid.pipe(S.annotateKey({ description: "The process's pid" })),
    startTicks: Count0.pipe(S.annotateKey({ description: "Clock ticks after boot when it started" }))
  }).pipe(
    $I.annotate("ProcessIdentity", {
      description: "One process, told apart from a later one with its pid by its start in clock ticks after boot"
    })
  )
) {
  /** The identity of the process a stat line was read from. */
  static readonly of = (stat: ProcStat): ProcessIdentity =>
    ProcessIdentity.make({ pid: stat.pid, startTicks: stat.startTicks })
}

export declare namespace ProcessIdentity {
  /**
   * `ProcessIdentity` as it is written.
   *
   * @see {@link ProcessIdentity} for the schema that checks the `pid` and `startTicks` fields
   * @category models
   */
  export interface Encoded {
    readonly pid: number
    readonly startTicks: number
  }
}

/**
 * Whether a process still runs: Live, Dead (proved gone), or Unknown (not proved either way)
 *
 * @see {@link ProcessState.Encoded} for the input alternatives including `"Live"` and `"Dead"`
 * @category models
 */
export const ProcessState = LiteralKit(["Live", "Dead", "Unknown"]).pipe(
  $I.annotate("ProcessState", {
    description: "Whether a process still runs: Live, Dead (proved gone), or Unknown (not proved either way)"
  })
)

export type ProcessState = typeof ProcessState.Type

export declare namespace ProcessState {
  /**
   * `ProcessState` as it is written.
   *
   * @see {@link ProcessState} for the schema that distinguishes the cases including `"Live"` and `"Dead"`
   * @category models
   */
  export type Encoded = "Live" | "Dead" | "Unknown"
}

/**
 * A signal one process sends another: SIGINT, SIGTERM or SIGKILL
 *
 * @see {@link ProcessSignal.Encoded} for the input alternatives including `"SIGINT"` and `"SIGTERM"`
 * @category models
 */
// literal-case: POSIX signal names, as kill(2) reads them
export const ProcessSignal = LiteralKit(["SIGINT", "SIGTERM", "SIGKILL"]).pipe(
  $I.annotate("ProcessSignal", { description: "A signal one process sends another: SIGINT, SIGTERM or SIGKILL" })
)

export type ProcessSignal = typeof ProcessSignal.Type

export declare namespace ProcessSignal {
  /**
   * `ProcessSignal` as it is written.
   *
   * @see {@link ProcessSignal} for the schema that distinguishes the cases including `"SIGINT"` and `"SIGTERM"`
   * @category models
   */
  export type Encoded = "SIGINT" | "SIGTERM" | "SIGKILL"
}

/**
 * The signal a child's normal interruption gets: SIGINT for turbo, SIGTERM for a step
 *
 * @see {@link StopSignal.Encoded} for the input alternatives `"SIGINT"` and `"SIGTERM"`
 * @see {@link ProcessSignal} for the full set of process signals
 * @category models
 */
// literal-case: POSIX signal names, as kill(2) reads them
export const StopSignal = ProcessSignal.pick(["SIGINT", "SIGTERM"]).pipe(
  $I.annotate("StopSignal", {
    description: "The signal a child's normal interruption gets: SIGINT for turbo, SIGTERM for a step"
  })
)

export type StopSignal = typeof StopSignal.Type

export declare namespace StopSignal {
  /**
   * `StopSignal` as it is written.
   *
   * @see {@link StopSignal} for the schema that distinguishes the cases `"SIGINT"` and `"SIGTERM"`
   * @category models
   */
  export type Encoded = "SIGINT" | "SIGTERM"
}

/**
 * Whether `stat` is the process `identity` names, now: there, with the same pid and start ticks, and not a zombie. The
 * one test of "this process, now" that every verdict on a recorded process rests on.
 *
 * @category predicates
 */
export const isLiveIdentity = (input: {
  readonly identity: ProcessIdentity
  readonly stat: O.Option<ProcStat>
}): boolean =>
  O.exists(
    input.stat,
    (stat) => stat.pid === input.identity.pid && stat.startTicks === input.identity.startTicks && !stat.zombie
  )

/**
 * Whether the process `identity` names still runs: Live while `isLiveIdentity`; Dead when its pid now has another
 * start, is a zombie, or is proved `gone`; Unknown when its stat could not be read and nothing proves it gone (a
 * `/proc` under `hidepid`, a failed read).
 *
 * @category getters
 */
export const identityStateOf = (input: {
  readonly identity: ProcessIdentity
  readonly stat: O.Option<ProcStat>
  readonly gone: boolean
}): ProcessState => {
  if (isLiveIdentity(input)) return "Live"
  if (O.exists(input.stat, (stat) => stat.pid === input.identity.pid)) return "Dead"
  return input.gone ? "Dead" : "Unknown"
}

/**
 * The row of `pid` in one reading of the table; none when the reading holds no row for it.
 *
 * @category getters
 */
export const rowOf = (input: { readonly stats: ReadonlyArray<ProcStat>; readonly pid: number }): O.Option<ProcStat> =>
  A.findFirst(input.stats, (stat) => stat.pid === input.pid)

/**
 * The processes of a run in one reading of the table: each `recorded` identity not proved ended (Live, or Unknown when
 * its row is missing and its pid is not in `provedGone`), then every process below a live one by parent, as its
 * identity, leaving out a zombie, `self` and pid 1. Each pid once; nothing below an Unknown or Dead identity is walked.
 *
 * **Details**
 *
 * A row missing from one scan proves nothing: only `provedGone` (a listing of `/proc` that holds no folder for the
 * pid) drops a recorded process whose row is missing. A process found once stays recorded until it is proved ended,
 * so an orphan taken in by pid 1 is still the run's. Rows are read separately. A child older than its proposed
 * parent cannot prove a discovery edge because that parent PID may have been reused between reads.
 *
 * @category getters
 */
export const runOf = (input: {
  readonly stats: ReadonlyArray<ProcStat>
  readonly recorded: ReadonlyArray<ProcessIdentity>
  readonly provedGone: HashSet.HashSet<number>
  readonly self: number
}): ReadonlyArray<ProcessIdentity> => {
  const kept = A.filter(
    input.recorded,
    (identity) =>
      identityStateOf({
        identity,
        stat: rowOf({ stats: input.stats, pid: identity.pid }),
        gone: HashSet.has(input.provedGone, identity.pid)
      }) !== "Dead"
  )
  const live = A.filter(kept, (identity) =>
    isLiveIdentity({ identity, stat: rowOf({ stats: input.stats, pid: identity.pid }) })
  )
  const below = A.map(
    A.filter(
      treesOf({
        stats: input.stats,
        roots: A.map(live, (identity) => identity.pid),
        acceptChild: ({ parent, child }) =>
          child.startTicks >= parent.startTicks && child.pid !== input.self && child.pid !== 1
      }),
      (stat) => !stat.zombie && stat.pid !== input.self && stat.pid !== 1
    ),
    ProcessIdentity.of
  )
  return A.dedupeWith(A.appendAll(kept, below), (one, other) => one.pid === other.pid)
}

/**
 * The first process of `run` that is live in `stats` (`isLiveIdentity`) and sits in process group `group`: the
 * witness that the group is still the run's at that reading. None means the group is not proved the run's now.
 *
 * @category getters
 */
export const groupWitnessOf = (input: {
  readonly stats: ReadonlyArray<ProcStat>
  readonly run: ReadonlyArray<ProcessIdentity>
  readonly group: number
}): O.Option<ProcessIdentity> =>
  A.findFirst(input.run, (identity) => {
    const stat = rowOf({ stats: input.stats, pid: identity.pid })
    return isLiveIdentity({ identity, stat }) && O.exists(stat, (row) => row.group === input.group)
  })

/**
 * The boot a process ran in: the first eight hex digits of /proc/sys/kernel/random/boot_id.
 *
 * **Details**
 *
 * A new boot draws a new `boot_id`, so a process stamped with another boot's tag has ended, whatever its pid says now.
 *
 * @see {@link BootTag.Encoded} for the boot tag supplied as a string
 * @category models
 */
export const BootTag = S.String.check(S.isPattern(/^[0-9a-f]{8}$/)).pipe(
  $I.annotate("BootTag", {
    description: "The boot a process ran in: the first eight hex digits of /proc/sys/kernel/random/boot_id."
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

export type BootTag = typeof BootTag.Type

export declare namespace BootTag {
  /**
   * `BootTag` as it is written.
   *
   * @see {@link BootTag} for the schema that checks the boot tag supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The boot's tag from the text of `/proc/sys/kernel/random/boot_id`, or none for text that is not one.
 *
 * @category converting
 */
export const bootTagOf = (text: string): O.Option<BootTag> => BootTag.decodeOption(Str.slice(0, 8)(Str.trim(text)))

/**
 * The PID namespace a link of `/proc/<pid>/ns/pid` names (`pid:[4026531836]`), or none for a link that is not one. Two
 * processes see the same pids only inside one namespace.
 *
 * @category converting
 */
export const pidNamespaceOf = (link: string): O.Option<number> =>
  Str.match(/^pid:\[([0-9]+)\]$/)(Str.trim(link)).pipe(
    O.flatMap((found) => A.get(found, 1)),
    O.flatMap((digits) => O.filter(KernelIntegerText.decodeOption(digits), (inode) => inode >= 1))
  )

/** The inode of the kernel's first PID namespace, the same on every Linux host: the only one that sees every pid. */
const initialPidNamespace = 4026531836

/**
 * Whether a PID namespace (`pidNamespaceOf`) is the kernel's first, the one whose `/proc` lists every process on the
 * host. Inside a container or a sandbox of its own namespace, a process outside it is never seen.
 *
 * @category predicates
 */
export const isInitialPidNamespace = (inode: number): boolean => inode === initialPidNamespace

/** The values of `hidepid` that hide nothing. */
const hidesNothing = ["0", "off"]

/**
 * Whether the text of `/proc/self/mountinfo` mounts a `proc` with `hidepid` set (`hidepid=2`, `invisible`, `ptraceable`
 * and the like), in its mount options or its super options. There, a process of another user is missing from the
 * listing of `/proc` while it runs, so its absence proves nothing.
 *
 * @category predicates
 */
export const processesHiddenOf = (text: string): boolean =>
  A.some(A.filter(Str.split("\n")(text), Str.isNonEmpty), (line) => {
    const fields = A.filter(Str.split(" ")(line), Str.isNonEmpty)
    const dash = A.findFirstIndex(fields, (field) => field === "-")
    const isProc = O.exists(dash, (at) => O.exists(A.get(fields, at + 1), (fileSystem) => fileSystem === "proc"))
    const options = A.flatMap(
      A.getSomes([A.get(fields, 5), O.flatMap(dash, (at) => A.get(fields, at + 3))]),
      Str.split(",")
    )
    return (
      isProc &&
      A.some(options, (option) => Str.startsWith("hidepid=")(option) && !A.contains(hidesNothing, Str.slice(8)(option)))
    )
  })

/** The hex digits whose lowest bit is set: a mask ending in one of them has bit 0, SIGHUP's, set. */
const oddHexDigits = ["1", "3", "5", "7", "9", "b", "d", "f"]

/**
 * Whether a process's `/proc/<pid>/status` says it ignores SIGHUP, as `nohup` leaves it: bit 0 of its `SigIgn` mask.
 * False when the status holds no such line.
 *
 * @category predicates
 */
export const hangupIgnoredOf = (status: string): boolean =>
  Str.match(/^SigIgn:\s*([0-9a-fA-F]+)\s*$/m)(status).pipe(
    O.flatMap((found) => A.get(found, 1)),
    O.exists((mask) => A.contains(oddHexDigits, Str.toLowerCase(Str.slice(-1)(mask))))
  )

/**
 * A mounted file system: where it is mounted and its type
 *
 * **Details**
 *
 * One line of `/proc/self/mountinfo`: its mount point (field 5, its octal escapes read) and the type after the `-`.
 *
 * @see {@link MountEntry.Encoded} for the `mountPoint` and `fileSystem` fields
 * @category models
 */
export class MountEntry extends S.Opaque<MountEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    mountPoint: S.String.pipe(
      S.annotateKey({ description: "Where it is mounted, its octal escapes such as \\040 read" })
    ),
    fileSystem: S.String.pipe(S.annotateKey({ description: "The file system's type, such as btrfs, ext4 or tmpfs" }))
  }).pipe($I.annotate("MountEntry", { description: "A mounted file system: where it is mounted and its type" }))
) {
  static readonly decodeOption = S.decodeOption(MountEntry)
}

export declare namespace MountEntry {
  /**
   * `MountEntry` as it is written.
   *
   * @see {@link MountEntry} for the schema that checks the `mountPoint` and `fileSystem` fields
   * @category models
   */
  export interface Encoded {
    readonly mountPoint: string
    readonly fileSystem: string
  }
}

/** A mount point as the kernel writes it, its octal escapes (`\040` for a space) read back into characters. */
const unescaped = (text: string): string =>
  A.join(
    A.map(Str.split(/(\\[0-7]{3})/)(text), (piece) =>
      /^\\[0-7]{3}$/.test(piece) ? String.fromCharCode(Number.parseInt(Str.slice(1)(piece), 8)) : piece
    ),
    ""
  )

/** One line of `/proc/self/mountinfo`, or none for a line that is not one. */
const mountOf = (line: string): O.Option<MountEntry> =>
  O.gen(function* () {
    const fields = A.filter(Str.split(" ")(line), Str.isNonEmpty)
    const mountPoint = yield* A.get(fields, 4)
    // The optional fields end at a lone "-"; the file system's type follows it.
    const dash = yield* A.findFirstIndex(fields, (field) => field === "-")
    const fileSystem = yield* A.get(fields, dash + 1)
    return yield* MountEntry.decodeOption({ mountPoint: unescaped(mountPoint), fileSystem })
  })

/**
 * The mounted file systems from the text of `/proc/self/mountinfo`, a line that is no mount left out.
 *
 * @category converting
 */
export const mountsOf = (text: string): ReadonlyArray<MountEntry> =>
  A.filterMap(A.filter(Str.split("\n")(text), Str.isNonEmpty), Filter.fromPredicateOption(mountOf))

/**
 * The type of the file system that holds `path`: that of the longest mount point that is `path` or a folder above it,
 * matched on whole folder names, so `/homey` is not under `/home`. None when no mount holds it. `path` is absolute
 * with its links resolved.
 *
 * @category getters
 */
export const fileSystemAt = (input: {
  readonly mounts: ReadonlyArray<MountEntry>
  readonly path: string
}): O.Option<string> => {
  const holds = (mountPoint: string) =>
    mountPoint === "/" ||
    input.path === mountPoint ||
    Str.startsWith(Str.endsWith("/")(mountPoint) ? mountPoint : `${mountPoint}/`)(input.path)
  // A later line mounted on the same point hides the earlier, so of two equally long the last wins.
  return A.reduce(input.mounts, O.none<MountEntry>(), (best, mount) =>
    holds(mount.mountPoint) &&
    O.match(best, { onNone: () => true, onSome: (held) => mount.mountPoint.length >= held.mountPoint.length })
      ? O.some(mount)
      : best
  ).pipe(O.map((mount) => mount.fileSystem))
}

/** The file system types whose pages are memory: a checkout there is held in RAM or swap. */
const memoryFileSystems: ReadonlyArray<string> = ["tmpfs", "ramfs"]

/**
 * Whether a file system of this type holds its files in memory (`tmpfs`, `ramfs`), so a checkout there fills RAM and
 * swap.
 *
 * @category predicates
 */
export const isMemoryFileSystem = (fileSystem: string): boolean => A.contains(memoryFileSystems, fileSystem)

/**
 * A process's arguments from its `/proc/<pid>/cmdline`, each ended by NUL: the words in order, the program first. An
 * empty command line (a kernel thread, a zombie) gives none.
 *
 * @category converting
 */
export const argvOf = (cmdline: string): ReadonlyArray<string> => {
  if (Str.isEmpty(cmdline)) return []
  const words = Str.split("\u0000")(cmdline)
  return Str.endsWith("\u0000")(cmdline) ? A.dropRight(words, 1) : words
}

/** The names Bun's binary goes by: `bun`, or `bun.native` where an installer's wrapper of that name runs it. */
const bunNames = ["bun", "bun.native"]

/**
 * Whether `argv` is a `bun run`: its program's base name is `bun` or `bun.native`, at any path, and its first word that
 * is not a flag is `run` (`bun run check`, `bun run --silent beep check run -- turbo`, `bun run <file> -- ci`).
 *
 * **Details**
 *
 * The command a person types to start the CLI, `bun run check` or `bun run beep ci preflight HEAD`, is the CLI's
 * parent, and the process they usually kill. `bun <file>`, `bun x <tool>`, a shell, `lefthook`, `git` and `node` are
 * not one.
 *
 * **Gotchas**
 *
 * A flag that takes a value written before `run` (`bun --cwd apps run x`) hides the `run`: such a parent is not taken
 * for one, which leaves its child as unguarded against it as before, never signalled on a guess.
 *
 * @category predicates
 */
export const isBunRun = (argv: ReadonlyArray<string>): boolean => {
  const program = O.flatMap(A.head(argv), (first) => A.last(Str.split("/")(first)))
  const verb = A.findFirst(A.drop(argv, 1), (word) => !Str.startsWith("-")(word))
  return O.exists(program, (name) => A.contains(bunNames, name)) && O.contains(verb, "run")
}

/** The programs that run a script named by their first argument, whose name alone says nothing. */
const runners = ["bun", "node"]

/** Bun's words that only say how to run what follows (`bun run check`, `bun x vitest`), so the name is the next. */
const runnerWords = ["run", "x", "exec"]

/** The names this repository's CLIs are started by, whose first words say which command a process runs. */
const cliScripts = ["beep", "beep-cli", "bin.main.ts"]

/** The most words of a CLI's command a program's name keeps: a group and its command (`laws schema-operations`). */
const commandWordsKept = 2

/** A word that can name a command: lower-case letters and hyphens only. A path, flag, ref or value is not one. */
const isCommandWord = (word: string): boolean => /^[a-z]+(?:-[a-z]+)*$/.test(word)

/**
 * What a program is called in a record: its name, and for `bun` and `node` the base name of the script it runs, the
 * first argument that is not a flag nor one of bun's `run`, `x` and `exec` (`bun vitest` for `bun x vitest run`,
 * `bun check` for `bun run check`, `node tsserver.js`). `cmdline` is `/proc/<pid>/cmdline`, its arguments ended by
 * NUL; none, or one with no script, gives the name alone.
 *
 * **Details**
 *
 * One of the repository's CLIs keeps the command it runs, at most two words (`bun bin.main.ts laws
 * schema-operations`), since each law is a process of the same script. The words stop at the first that cannot name a
 * command, so no flag, path or value of a command line reaches a record.
 *
 * @category getters
 */
export const programOf = (input: { readonly name: string; readonly cmdline: O.Option<string> }): string => {
  if (!A.contains(runners, input.name)) return input.name
  const [, words] = A.span(
    A.drop(input.cmdline.pipe(O.match({ onNone: () => A.empty<string>(), onSome: argvOf })), 1),
    (word) => Str.isEmpty(word) || Str.startsWith("-")(word) || A.contains(runnerWords, word)
  )
  const script = O.flatMap(A.head(words), (word) => A.last(Str.split("/")(word)))
  if (O.isNone(script)) return input.name
  const command = A.contains(cliScripts, script.value)
    ? A.takeWhile(A.take(A.drop(words, 1), commandWordsKept), isCommandWord)
    : []
  return A.join([input.name, script.value, ...command], " ")
}
