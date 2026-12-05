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
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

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
 * @category models
 */
export class ProcStat extends S.Opaque<ProcStat, { readonly brand: unique symbol }>()(
  S.Struct({
    pid: Pid.pipe(S.annotateKey({ description: "Field 1: the process" })),
    name: S.String.pipe(S.annotateKey({ description: "Field 2, comm: the command's name, at most 15 characters" })),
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
   * @category models
   */
  export interface Encoded {
    readonly pid: number
    readonly name: string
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
    const utime = yield* field(14)
    const stime = yield* field(15)
    const cutime = yield* field(16)
    const cstime = yield* field(17)
    return yield* ProcStat.decodeOption({
      pid,
      name,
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
      ...O.match(O.flatMap(input.pressure, someAvg10), {
        onNone: () => ({}),
        onSome: (memoryPressure10) => ({ memoryPressure10 })
      })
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
 * `root` and every process descended from it by parent, root first and each generation after the one before; nothing
 * else, so a sibling, the parent and an orphan taken in by pid 1 are left out. None of `stats` being `root` gives an
 * empty tree.
 *
 * @category getters
 */
export const treeOf = (input: {
  readonly stats: ReadonlyArray<ProcStat>
  readonly root: number
}): ReadonlyArray<ProcStat> => {
  const children = MutableHashMap.empty<number, Array<ProcStat>>()
  A.forEach(input.stats, (stat) => {
    const siblings = MutableHashMap.get(children, stat.ppid)
    if (O.isSome(siblings)) siblings.value.push(stat)
    else MutableHashMap.set(children, stat.ppid, [stat])
  })
  const tree: Array<ProcStat> = []
  let generation = A.filter(input.stats, (stat) => stat.pid === input.root)
  // A pid is its own child only in a broken table; the walk stops at the size of the table whatever it holds.
  while (A.isReadonlyArrayNonEmpty(generation) && tree.length < input.stats.length) {
    tree.push(...generation)
    generation = A.flatMap(generation, (stat) =>
      O.getOrElse(MutableHashMap.get(children, stat.pid), (): ReadonlyArray<ProcStat> => [])
    )
  }
  return tree
}

/**
 * The boot a process ran in: the first eight hex digits of /proc/sys/kernel/random/boot_id.
 *
 * **Details**
 *
 * A new boot draws a new `boot_id`, so a process stamped with another boot's tag has ended, whatever its pid says now.
 *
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
  O.flatMap(
    O.flatMap(Str.match(/^pid:\[([0-9]+)\]$/)(Str.trim(link)), (found) => A.get(found, 1)),
    (digits) => O.filter(KernelIntegerText.decodeOption(digits), (inode) => inode >= 1)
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
  O.exists(
    O.flatMap(Str.match(/^SigIgn:\s*([0-9a-fA-F]+)\s*$/m)(status), (found) => A.get(found, 1)),
    (mask) => A.contains(oddHexDigits, Str.toLowerCase(Str.slice(-1)(mask)))
  )

/**
 * A mounted file system: where it is mounted and its type
 *
 * **Details**
 *
 * One line of `/proc/self/mountinfo`: its mount point (field 5, its octal escapes read) and the type after the `-`.
 *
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

/** The programs that run a script named by their first argument, whose name alone says nothing. */
const runners = ["bun", "node"]

/** Bun's words that only say how to run what follows (`bun run check`, `bun x vitest`), so the name is the next. */
const runnerWords = ["run", "x", "exec"]

/**
 * What a program is called in a record: its name, and for `bun` and `node` the base name of the script it runs, the
 * first argument that is not a flag nor one of bun's `run`, `x` and `exec` (`bun vitest` for `bun x vitest run`,
 * `bun check` for `bun run check`, `node tsserver.js`). `cmdline` is `/proc/<pid>/cmdline`, its arguments ended by
 * NUL; none, or one with no script, gives the name alone.
 *
 * @category getters
 */
export const programOf = (input: { readonly name: string; readonly cmdline: O.Option<string> }): string => {
  if (!A.contains(runners, input.name)) return input.name
  const script = O.flatMap(input.cmdline, (cmdline) =>
    A.findFirst(A.drop(Str.split("\u0000")(cmdline), 1), (argument) =>
      Str.isNonEmpty(argument) && !Str.startsWith("-")(argument) && !A.contains(runnerWords, argument)
        ? A.last(Str.split("/")(argument))
        : O.none()
    )
  )
  return O.match(script, { onNone: () => input.name, onSome: (name) => `${input.name} ${name}` })
}
