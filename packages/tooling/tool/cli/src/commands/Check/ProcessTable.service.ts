/**
 * The reader of `/proc` for process stats, memory, command lines, working folders, open paths, and whether a PID
 * is gone. It also reads host memory, load, uptime and mounts, and this process's boot, PID namespace and hangup status.
 * `ProcessTable.schema.ts` interprets the text.
 *
 * **Details**
 *
 * The one thing not to break: a process may end between the listing of `/proc` and the read of its files, and one
 * that does is skipped. The open-path read also fails if a live task's paths cannot be inspected, since callers
 * use that read to decide whether a folder is unused.
 *
 * @packageDocumentation
 */

import * as Process from "node:process"

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"

import { PositiveIntegerText } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import type { BootTag, MountEntry } from "./ProcessTable.schema.ts"
import {
  HostSample,
  ProcMemory,
  ProcStat,
  bootTagOf,
  hangupIgnoredOf,
  hostSampleOf,
  mountsOf,
  pidNamespaceOf,
  procMemoryOf,
  procStatOf,
  processesHiddenOf,
  uptimeOf
} from "./ProcessTable.schema.ts"

/**
 * /proc could not be read for what was asked
 *
 * **Details**
 *
 * There is no `/proc` on this host, or this process's own stat is not there. `reason` is the sentence a record keeps
 * in place of a number.
 *
 * @see {@link ProcUnreadable.Encoded} for the `_tag` and `reason` fields
 * @category errors
 */
export class ProcUnreadable extends S.TaggedError<ProcUnreadable, { readonly brand: unique symbol }>(
  $I.id("ProcUnreadable")
)(
  "ProcUnreadable",
  { reason: S.String.pipe(S.annotateKey({ description: "Why /proc could not be read, as a sentence" })) },
  { description: "/proc could not be read for what was asked" }
) {}

export declare namespace ProcUnreadable {
  /**
   * `ProcUnreadable` as it is written.
   *
   * @see {@link ProcUnreadable} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ProcUnreadable"
    readonly reason: string
  }
}

/**
 * What a meter or a reaper asks of the host's process table.
 *
 * @category services
 */
export interface ProcessTableShape {
  /** Every process now, as its stat says it. A process that ends mid-scan is left out; only no `/proc` fails. */
  readonly stats: Effect.Effect<ReadonlyArray<ProcStat>, ProcUnreadable>
  /** One process's stat; none when it is gone. */
  readonly stat: (pid: number) => Effect.Effect<O.Option<ProcStat>>
  /** One process's memory; none when it is gone. A kernel thread reads as zeros. */
  readonly memory: (pid: number) => Effect.Effect<O.Option<ProcMemory>>
  /** One process's command line as `/proc/<pid>/cmdline` holds it, its arguments ended by NUL; none when it is gone. */
  readonly commandLine: (pid: number) => Effect.Effect<O.Option<string>>
  /**
   * The folder one process works in, as the link `/proc/<pid>/cwd` names it; none when it is gone or not this user's to
   * read.
   */
  readonly cwd: (pid: number) => Effect.Effect<O.Option<string>>
  /**
   * Working folders and open file paths of all visible tasks. A task whose links or descriptors refuse to be read
   * (another user's, or one of this user's that is not dumpable) is passed over. Fails when the listing is incomplete.
   */
  readonly openPaths: Effect.Effect<ReadonlyArray<string>, ProcUnreadable>
  /** The seconds since the host booted, from `/proc/uptime`; none where it cannot be read. */
  readonly uptime: Effect.Effect<O.Option<number>>
  /** The host's memory, swap, load and memory pressure; none where `/proc/meminfo` cannot be read. */
  readonly host: Effect.Effect<O.Option<HostSample>>
  /** This process's own stat: its CPU, and its children's once reaped. */
  readonly self: Effect.Effect<ProcStat, ProcUnreadable>
  /** The boot this process runs in; none where `/proc/sys/kernel/random/boot_id` cannot be read. */
  readonly boot: Effect.Effect<O.Option<BootTag>>
  /**
   * The PID namespace this process runs in, from `/proc/self/ns/pid`; none where it cannot be read, or where `/proc`'s
   * `self` names another pid (a `/proc` of another namespace).
   */
  readonly pidNamespace: Effect.Effect<O.Option<number>>
  /**
   * Whether `/proc` proves the process gone: it was listed and holds no folder for the pid. False whenever it cannot
   * be listed, or its mount table cannot be read or mounts it with `hidepid`, so an unreadable or partial table never
   * proves a process gone.
   */
  readonly gone: (pid: number) => Effect.Effect<boolean>
  /** The mounted file systems, from `/proc/self/mountinfo`; none where it cannot be read. */
  readonly mounts: Effect.Effect<O.Option<ReadonlyArray<MountEntry>>>
  /** Whether this process ignores SIGHUP (`SigIgn` of its status), as under `nohup`; false where it cannot be read. */
  readonly hangupIgnored: Effect.Effect<boolean>
}

/** The table over the `/proc` at `procRoot`, with `self` taken as this process. */
const tableAt = Effect.fnUntraced(function* (input: {
  readonly procRoot: string
  readonly self: number
}): Effect.fn.Return<ProcessTableShape, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const { procRoot } = input

  /** A file of `/proc` as text; none when it cannot be read, as when its process is gone. */
  const read = (...parts: ReadonlyArray<string>) => Effect.option(fs.readFileString(path.join(procRoot, ...parts)))

  /** Why `/proc` could not be read: none on this host, or `what` is not there. */
  const unreadable = (what: string) =>
    fs.exists(procRoot).pipe(
      Effect.orElseSucceed(() => false),
      Effect.flatMap((root) =>
        Effect.fail(
          ProcUnreadable.make({ reason: root ? `${what} could not be read` : "there is no /proc on this host" })
        )
      )
    )

  const stat: ProcessTableShape["stat"] = (pid) => Effect.map(read(`${pid}`, "stat"), O.flatMap(procStatOf))

  const stats: ProcessTableShape["stats"] = Effect.gen(function* () {
    const names = yield* fs.readDirectory(procRoot).pipe(Effect.option)
    if (O.isNone(names)) return yield* unreadable(procRoot)
    const each = yield* Effect.forEach(
      A.getSomes(A.map(names.value, (name) => PositiveIntegerText.decodeOption(name))),
      stat,
      {
        concurrency: 16
      }
    )
    return A.getSomes(each)
  })

  const memory: ProcessTableShape["memory"] = (pid) => Effect.map(read(`${pid}`, "status"), O.map(procMemoryOf))

  const commandLine: ProcessTableShape["commandLine"] = (pid) => read(`${pid}`, "cmdline")

  const cwd: ProcessTableShape["cwd"] = (pid) => Effect.option(fs.readLink(path.join(procRoot, `${pid}`, "cwd")))

  const uptime: ProcessTableShape["uptime"] = Effect.map(read("uptime"), O.flatMap(uptimeOf))

  const host: ProcessTableShape["host"] = Effect.gen(function* () {
    const meminfo = yield* read("meminfo")
    const loadavg = yield* read("loadavg")
    const pressure = yield* read("pressure", "memory")
    return O.flatMap(O.all({ meminfo, loadavg }), (files) => hostSampleOf({ ...files, pressure }))
  })

  // A /proc of another PID namespace names this process by another pid: its `self` link then names a number not ours,
  // and nothing it says of this process can be trusted.
  const ownView: Effect.Effect<boolean> = fs.readLink(path.join(procRoot, "self")).pipe(
    Effect.map((link) => link === `${input.self}`),
    Effect.orElseSucceed(() => true)
  )

  const self: ProcessTableShape["self"] = Effect.flatMap(ownView, (trusted) =>
    trusted
      ? Effect.flatMap(stat(input.self), (own) =>
          O.match(own, {
            onNone: () => unreadable(path.join(procRoot, `${input.self}`, "stat")),
            onSome: Effect.succeed
          })
        )
      : unreadable(`${path.join(procRoot, "self")} naming another pid than ${input.self}`)
  )

  const boot: ProcessTableShape["boot"] = Effect.map(read("sys", "kernel", "random", "boot_id"), O.flatMap(bootTagOf))

  const pidNamespace: ProcessTableShape["pidNamespace"] = Effect.gen(function* () {
    const trusted = yield* ownView
    if (!trusted) return O.none<number>()
    const link = yield* Effect.option(fs.readLink(path.join(procRoot, "self", "ns", "pid")))
    return O.flatMap(link, pidNamespaceOf)
  })

  // Under `hidepid` another user's process is missing from the listing while it runs; an unread mount table proves
  // nothing either.
  const listsEveryone: Effect.Effect<boolean> = Effect.map(
    read("self", "mountinfo"),
    O.exists((text: string) => !processesHiddenOf(text))
  )

  const openPaths: ProcessTableShape["openPaths"] = Effect.gen(function* () {
    const everyone = yield* listsEveryone
    if (!everyone) return yield* unreadable("the visibility of every process in /proc")

    // A missing link can be a closed descriptor or a task without a working directory. A refused one is another
    // user's task, or one of this user's that is not dumpable: an agent, a credential shim, the session's manager.
    // None of those works in a clone the hook made, so the caller passes over it; it still keeps everything while a
    // hook runs and for two hours after a folder last changed.
    const linkedPath = (link: string) =>
      fs.readLink(link).pipe(
        Effect.asSome,
        Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone),
        Effect.catchReason("PlatformError", "PermissionDenied", () => Effect.succeedNone)
      )
    const namesWhilePresent = ({ directory, owner }: { readonly directory: string; readonly owner: string }) =>
      fs.readDirectory(directory).pipe(
        Effect.catchReason("PlatformError", "NotFound", (_reason, error) =>
          fs
            .exists(owner)
            .pipe(Effect.flatMap((exists) => (exists ? Effect.fail(error) : Effect.succeed(A.empty<string>()))))
        ),
        Effect.catchReason("PlatformError", "PermissionDenied", () => Effect.succeed(A.empty<string>()))
      )

    return yield* Effect.gen(function* () {
      const names = yield* fs.readDirectory(procRoot)
      const pids = A.filter(names, (name) => O.isSome(PositiveIntegerText.decodeOption(name)))
      const paths = yield* Effect.forEach(
        pids,
        Effect.fnUntraced(function* (
          pid: string
        ): Effect.fn.Return<ReadonlyArray<ReadonlyArray<string>>, PlatformError.PlatformError> {
          const owner = path.join(procRoot, pid)
          const tasks = path.join(owner, "task")
          const tids = yield* namesWhilePresent({ directory: tasks, owner })
          return yield* Effect.forEach(
            tids,
            Effect.fnUntraced(function* (
              tid: string
            ): Effect.fn.Return<ReadonlyArray<string>, PlatformError.PlatformError> {
              const task = path.join(tasks, tid)
              const descriptors = path.join(task, "fd")
              const working = yield* linkedPath(path.join(task, "cwd"))
              const fds = yield* namesWhilePresent({ directory: descriptors, owner: task })
              const targets = yield* Effect.forEach(fds, (fd) => linkedPath(path.join(descriptors, fd)), {
                concurrency: 1
              })
              return A.getSomes([working, ...targets])
            }),
            { concurrency: 1 }
          )
        }),
        { concurrency: 16 }
      )
      return A.dedupe(A.filter(A.flatten(A.flatten(paths)), path.isAbsolute))
    }).pipe(Effect.mapError((error) => ProcUnreadable.make({ reason: error.message })))
  })

  const gone: ProcessTableShape["gone"] = Effect.fnUntraced(function* (pid: number): Effect.fn.Return<boolean> {
    const everyone = yield* listsEveryone
    if (!everyone) return false
    const names = yield* Effect.option(fs.readDirectory(procRoot))
    return O.exists(names, (listed) => !A.contains(listed, `${pid}`))
  })

  const mounts: ProcessTableShape["mounts"] = Effect.map(read("self", "mountinfo"), O.map(mountsOf))

  const hangupIgnored: ProcessTableShape["hangupIgnored"] = Effect.map(
    read(`${input.self}`, "status"),
    O.exists(hangupIgnoredOf)
  )

  return {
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
  }
})

/**
 * The host's process table, read from `/proc`.
 *
 * @category services
 */
export class ProcessTable extends Context.Service<ProcessTable, ProcessTableShape>()($I.id("ProcessTable")) {
  /**
   * The real host: `/proc`, and this process's pid as `self`.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<ProcessTable, never, FileSystem.FileSystem | Path.Path> = tableAt({
    procRoot: "/proc",
    self: Process.pid
  }).pipe(Effect.map(ProcessTable.of), Layer.effect(ProcessTable))

  /**
   * A `/proc` at `procRoot` and a pid taken as this process's: for a test, a folder of fixture files.
   *
   * @category layers
   */
  static readonly layerAt = (input: {
    readonly procRoot: string
    readonly self: number
  }): Layer.Layer<ProcessTable, never, FileSystem.FileSystem | Path.Path> =>
    tableAt(input).pipe(Effect.map(ProcessTable.of), Layer.effect(ProcessTable))
}
