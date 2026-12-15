/**
 * What `leftovers` asks of the host: one reading of it (`LeftoverSnapshot`), and the four removals it may make, each
 * of one thing a row names. The processes are read through `ProcessTable`, git through `Repo`, files through the file
 * system; nothing here decides what is a leftover, which is `Leftovers.rules.ts`'s.
 *
 * **Details**
 *
 * The one thing not to break: a removal takes only what is still as it was read. A process is ended only while a
 * process with its pid and its start time lives, so a pid the kernel gave to another process since is never signalled;
 * a worktree is removed by `git worktree remove` without force, which refuses one with changes or a lock; a file is
 * deleted alone, never its folder; an orphaned folder is read again and deleted only while git still tracks nothing
 * in it and it holds only build outputs.
 *
 * @packageDocumentation
 */

import * as Process from "node:process"

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Ref from "effect/Ref"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { FileType } from "@beep/schema/FileType"

import { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { argvOf } from "../Check/ProcessTable.schema.ts"
import { ProcessTable } from "../Check/ProcessTable.service.ts"
import type { LeftoverKind, LeftoverProcess, LeftoverTarget } from "./Leftover.schema.ts"
import {
  LeftoverSnapshot,
  SeenFolder,
  SeenProcess,
  SeenRunRecord,
  SeenWorktree,
  WorktreeEntry,
  worktreeEntriesOf
} from "./LeftoverSnapshot.schema.ts"
import { isBuildOutput, stackOf, stackRoots } from "./Leftovers.rules.ts"

/**
 * What `leftovers` asks of the host.
 *
 * @category services
 */
export interface LeftoverHostShape {
  /**
   * The host at one moment, for the kinds asked: every process and every worktree git registers always; what git says
   * of each worktree (merged, its changes, when last touched) only for `Worktree`; the run records only for
   * `RunRecords`; each worktree's workspace folders without a tracked file only for `OrphanFolder`.
   */
  readonly read: (kinds: ReadonlyArray<LeftoverKind>) => Effect.Effect<LeftoverSnapshot, RepoError>
  /**
   * The host as git's hooks read it: every process, every worktree git registers, and the workspace folders without a
   * tracked file of the checkout the command runs in, no other worktree's.
   */
  readonly readOwnFolders: Effect.Effect<LeftoverSnapshot, RepoError>
  /**
   * Ends a dev stack's processes, each only while it is the process that was read: the group with `SIGTERM` when its
   * leader is still the stack's first process, else each process; `SIGKILL` for any still there after five seconds.
   * Answers the processes it ended.
   */
  readonly endProcesses: (target: LeftoverTarget.Processes) => Effect.Effect<ReadonlyArray<LeftoverProcess>, RepoError>
  /** Removes a worktree with `git worktree remove`, without force. */
  readonly removeWorktree: (path: string) => Effect.Effect<void, RepoError>
  /** Deletes one file. */
  readonly removeFile: (path: string) => Effect.Effect<void, RepoError>
  /**
   * Deletes an orphaned folder whole, after reading its worktree again: only while git tracks no file in it and
   * everything in it is a build output.
   */
  readonly removeFolder: (target: LeftoverTarget.Folder) => Effect.Effect<void, RepoError>
}

/** How long a stack's processes have to end after `SIGTERM` before each left gets `SIGKILL`. */
const endGrace = Duration.seconds(5)

/** How often the processes are looked at while they end. */
const endPoll = Duration.millis(250)

/** The real host: `/proc`, git in the repository, the file system. */
const hostLive = Effect.fnUntraced(function* (): Effect.fn.Return<
  LeftoverHostShape,
  never,
  ProcessTable | Repo | FileSystem.FileSystem | Path.Path
> {
  const table = yield* ProcessTable
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path

  /** git in a folder; a failure to start it is the caller's error, a non-zero exit an answer. */
  const git = (input: { readonly args: ReadonlyArray<string>; readonly cwd: string }) =>
    repo.run("git", input.args, { cwd: input.cwd })

  /** Every process, with its command line and working folder. */
  const processes = Effect.gen(function* () {
    const stats = yield* table.stats.pipe(
      Effect.mapError((cause) => RepoError.make({ path: "/proc", message: cause.reason }))
    )
    return yield* Effect.forEach(
      stats,
      (stat) =>
        Effect.map(
          Effect.all({ cmdline: table.commandLine(stat.pid), cwd: table.cwd(stat.pid) }, { concurrency: 2 }),
          ({ cmdline, cwd }) =>
            SeenProcess.make({
              stat,
              args: O.match(cmdline, { onNone: () => [], onSome: argvOf }),
              cwd,
              residentKib: O.none()
            })
        ),
      { concurrency: 16 }
    )
  })

  /** The processes with the resident memory of each dev stack's processes read. */
  const withStackMemory = Effect.fnUntraced(function* (
    seen: ReadonlyArray<SeenProcess>
  ): Effect.fn.Return<ReadonlyArray<SeenProcess>> {
    const inStacks = A.flatMap(stackRoots(seen), (root) => stackOf({ processes: seen, root: root.stat.pid }))
    const pids = A.map(inStacks, (process) => process.stat.pid)
    return yield* Effect.forEach(
      seen,
      (process) =>
        A.contains(pids, process.stat.pid)
          ? Effect.map(table.memory(process.stat.pid), (memory) =>
              SeenProcess.make(Struct.assign(process, { residentKib: O.map(memory, (held) => held.residentKib) }))
            )
          : Effect.succeed(process),
      { concurrency: 16 }
    )
  })

  /** When git last wrote a linked worktree's own files: its HEAD, its index or its reflog. */
  const touchedOf = Effect.fnUntraced(function* (worktree: string): Effect.fn.Return<O.Option<DateTime.Utc>> {
    const pointer = yield* Effect.option(fs.readFileString(path.join(worktree, ".git")))
    const gitDir = O.flatMap(pointer, (text) =>
      Str.startsWith("gitdir: ")(text) ? O.some(path.resolve(worktree, Str.trim(Str.slice(8)(text)))) : O.none()
    )
    if (O.isNone(gitDir)) return O.none()
    const times = yield* Effect.forEach(
      ["HEAD", "index", path.join("logs", "HEAD")],
      (file) => fs.stat(path.join(gitDir.value, file)).pipe(Effect.option, Effect.map(O.flatMap((info) => info.mtime))),
      { concurrency: 3 }
    )
    return O.map(
      A.reduce(A.getSomes(times), O.none<number>(), (latest, at) =>
        O.some(
          Math.max(
            O.getOrElse(latest, () => 0),
            at.getTime()
          )
        )
      ),
      (millis) => DateTime.makeUnsafe(millis)
    )
  })

  /** A requested, present and non-bare worktree can be checked for a merge. */
  const usableWorktree = (input: { readonly entry: WorktreeEntry; readonly asked: boolean }): boolean =>
    input.asked && !input.entry.bare && !input.entry.prunable

  /** What git says of one worktree: merged, its changes when merged, and when it was last touched. */
  const seenWorktree = Effect.fnUntraced(function* (input: {
    readonly entry: WorktreeEntry
    readonly primary: boolean
    readonly asked: boolean
  }): Effect.fn.Return<SeenWorktree, RepoError> {
    const { entry } = input
    const usable = usableWorktree(input)
    const merged =
      usable && O.isSome(entry.head)
        ? yield* Effect.map(
            git({ args: ["merge-base", "--is-ancestor", entry.head.value, "origin/main"], cwd: repo.root }),
            (answer) => answer.code === 0
          )
        : false
    if (!merged || input.primary)
      return SeenWorktree.make({ entry, primary: input.primary, merged, changes: O.none(), touched: O.none() })
    // Read before git status, and status without the optional index refresh, so reading never makes it look touched.
    const touched = yield* touchedOf(entry.path)
    const status = yield* git({
      args: ["--no-optional-locks", "status", "--porcelain", "--untracked-files=normal"],
      cwd: entry.path
    })
    const changes =
      status.code === 0 ? O.some(A.filter(Str.split("\n")(status.stdout), Str.isNonEmpty).length) : O.none<number>()
    return SeenWorktree.make({ entry, primary: input.primary, merged, changes, touched })
  })

  /** The files of a worktree's `.turbo/runs`, each with its size and when it was last written. */
  const runRecordsOf = Effect.fnUntraced(function* (worktree: string): Effect.fn.Return<ReadonlyArray<SeenRunRecord>> {
    const folder = path.join(worktree, ".turbo", "runs")
    const names = yield* Effect.orElseSucceed(fs.readDirectory(folder), (): ReadonlyArray<string> => [])
    const each = yield* Effect.forEach(
      names,
      (name) =>
        fs.stat(path.join(folder, name)).pipe(
          Effect.option,
          Effect.map((info) =>
            O.flatMap(info, (file) =>
              FileType.is.File(file.type)
                ? O.map(file.mtime, (mtime) =>
                    SeenRunRecord.make({
                      worktree,
                      path: path.join(folder, name),
                      size: file.size,
                      modified: DateTime.makeUnsafe(mtime)
                    })
                  )
                : O.none()
            )
          )
        ),
      { concurrency: 8 }
    )
    return A.getSomes(each)
  })

  /** The folders a `workspaces` glob names in a worktree, each from the worktree: a `*` is every folder but a hidden one. */
  const globFolders = Effect.fnUntraced(function* (input: {
    readonly worktree: string
    readonly glob: string
  }): Effect.fn.Return<ReadonlyArray<string>> {
    const segments = A.filter(Str.split("/")(input.glob), Str.isNonEmpty)
    // Only a name or a whole `*` is read: a glob written another way names folders this cannot list, so it names none.
    if (A.some(segments, (segment) => segment !== "*" && Str.includes("*")(segment))) return []
    let found: ReadonlyArray<string> = [""]
    for (const segment of segments) {
      const next = yield* Effect.forEach(
        found,
        (parent) =>
          fs.readDirectoryEntries(path.join(input.worktree, parent)).pipe(
            Effect.orElseSucceed((): ReadonlyArray<FileSystem.DirectoryEntry> => []),
            Effect.map((entries) =>
              A.map(
                A.filter(
                  entries,
                  (entry) =>
                    FileType.is.Directory(entry.type) &&
                    (segment === "*"
                      ? !Str.startsWith(".")(entry.name) && entry.name !== "node_modules"
                      : entry.name === segment)
                ),
                (entry) => (Str.isEmpty(parent) ? entry.name : `${parent}/${entry.name}`)
              )
            )
          ),
        { concurrency: 8 }
      )
      found = A.flatten(next)
    }
    return found
  })

  /** Every path in a folder that is no build output and inside none, each from the folder; a link is never followed. */
  const heldIn = Effect.fnUntraced(function* (input: {
    readonly folder: string
    readonly inside: string
  }): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
    const entries = yield* fs.readDirectoryEntries(path.join(input.folder, input.inside)).pipe(
      Effect.mapError((cause) =>
        RepoError.make({
          path: path.join(input.folder, input.inside),
          message: `Could not list it: ${cause.message}`
        })
      )
    )
    const each = yield* Effect.forEach(
      entries,
      (entry) => {
        const relative = Str.isEmpty(input.inside) ? entry.name : `${input.inside}/${entry.name}`
        if (isBuildOutput(relative)) return Effect.succeed<ReadonlyArray<string>>([])
        return FileType.is.Directory(entry.type)
          ? heldIn({ folder: input.folder, inside: relative })
          : Effect.succeed<ReadonlyArray<string>>([relative])
      },
      { concurrency: 4 }
    )
    return A.flatten(each)
  })

  /** The workspace folders of a worktree in which git tracks no file, each with what it holds beside build outputs. */
  const foldersOf = Effect.fnUntraced(function* (
    worktree: string
  ): Effect.fn.Return<ReadonlyArray<SeenFolder>, RepoError> {
    const manifest = yield* Effect.option(repo.json(Manifest)(path.join(worktree, "package.json")))
    const globs = manifest.pipe(
      O.flatMap((read) => read.workspaces),
      O.getOrElse((): ReadonlyArray<string> => [])
    )
    const named = yield* Effect.forEach(globs, (glob) => globFolders({ worktree, glob }), { concurrency: 4 })
    // A folder with a package.json of its own is a package, tracked or being written: git is asked of the others only.
    const bare = yield* Effect.filter(
      A.dedupe(A.flatten(named)),
      (folder) =>
        fs.exists(path.join(worktree, folder, "package.json")).pipe(
          Effect.orElseSucceed(() => true),
          Effect.map((has) => !has)
        ),
      { concurrency: 8 }
    )
    if (A.isReadonlyArrayEmpty(bare)) return []
    const listed = yield* git({
      args: ["ls-files", "-z", "--", ...A.map(bare, (folder) => `:(literal)${folder}`)],
      cwd: worktree
    })
    if (listed.code !== 0)
      return yield* RepoError.make({ path: worktree, message: `git ls-files failed: ${Str.trim(listed.stderr)}` })
    const tracked = yield* readEntries(listed.stdout)
    const untracked = A.filter(bare, (folder) => !A.some(tracked, Str.startsWith(`${folder}/`)))
    return yield* Effect.forEach(
      untracked,
      (folder) =>
        Effect.map(heldIn({ folder: path.join(worktree, folder), inside: "" }), (holds) =>
          SeenFolder.make({ worktree, path: path.join(worktree, folder), holds })
        ),
      { concurrency: 4 }
    )
  })

  /** The host at one moment for the kinds asked, with the workspace folders of the worktrees `foldersIn` picks. */
  const snapshotOf = Effect.fnUntraced(function* (input: {
    readonly kinds: ReadonlyArray<LeftoverKind>
    readonly foldersIn: (entries: ReadonlyArray<WorktreeEntry>) => ReadonlyArray<string>
  }): Effect.fn.Return<LeftoverSnapshot, RepoError> {
    const { kinds } = input
    const now = yield* DateTime.now
    const uptimeSeconds = yield* table.uptime
    const self = yield* table.self.pipe(
      Effect.mapError((cause) => RepoError.make({ path: "/proc/self", message: cause.reason }))
    )
    const all = yield* processes
    const seen = yield* withStackMemory(all)
    const listed = yield* git({ args: ["worktree", "list", "--porcelain", "-z"], cwd: repo.root })
    if (listed.code !== 0)
      return yield* RepoError.make({ path: repo.root, message: `git worktree list failed: ${Str.trim(listed.stderr)}` })
    const entries = worktreeEntriesOf(listed.stdout)
    const asked = A.contains(kinds, "Worktree")
    const worktrees = yield* Effect.forEach(
      entries,
      (entry, index) => seenWorktree({ entry, primary: index === 0, asked }),
      { concurrency: 4 }
    )
    const runRecords = yield* Effect.forEach(
      A.filter(entries, (entry) => A.contains(kinds, "RunRecords") && !entry.bare && !entry.prunable),
      (entry) => runRecordsOf(entry.path),
      { concurrency: 4 }
    )
    const folders = yield* Effect.forEach(input.foldersIn(entries), foldersOf, { concurrency: 4 })
    return LeftoverSnapshot.make({
      now,
      uptimeSeconds,
      self: self.pid,
      processes: seen,
      worktrees,
      runRecords: A.flatten(runRecords),
      folders: A.flatten(folders)
    })
  })

  const read: LeftoverHostShape["read"] = (kinds) =>
    snapshotOf({
      kinds,
      foldersIn: (entries) =>
        A.contains(kinds, "OrphanFolder")
          ? A.map(
              A.filter(entries, (entry) => !entry.bare && !entry.prunable),
              (entry) => entry.path
            )
          : []
    })

  const readOwnFolders: LeftoverHostShape["readOwnFolders"] = snapshotOf({ kinds: [], foldersIn: () => [repo.root] })

  /** Whether the process read is still there: a process with its pid and its start time. */
  const stillThere = (process: LeftoverProcess) =>
    Effect.map(
      table.stat(process.pid),
      O.exists((stat) => stat.startTicks === process.startTicks)
    )

  /** The processes of a list still there. */
  const thoseThere = (processes: ReadonlyArray<LeftoverProcess>) =>
    Effect.filter(processes, stillThere, { concurrency: 8 })

  /** Sends a signal to a pid, or to a process group when it is negative; one already gone is not an error. */
  const signal = (input: { readonly to: number; readonly signal: "SIGTERM" | "SIGKILL" }) =>
    Effect.try({ try: () => Process.kill(input.to, input.signal), catch: () => "gone" as const }).pipe(
      Effect.ignore({ log: "Debug", message: "the process was already gone when it was signalled" })
    )

  const endProcesses: LeftoverHostShape["endProcesses"] = Effect.fnUntraced(function* (
    target: LeftoverTarget.Processes
  ): Effect.fn.Return<ReadonlyArray<LeftoverProcess>> {
    const there = yield* thoseThere(target.processes)
    if (A.isReadonlyArrayEmpty(there)) return []
    const leaderThere = A.some(there, (process) => process.pid === target.group)
    if (leaderThere) yield* signal({ to: -target.group, signal: "SIGTERM" })
    else
      yield* Effect.forEach(there, (process) => signal({ to: process.pid, signal: "SIGTERM" }), {
        concurrency: 1,
        discard: true
      })
    let left = there
    let waited = Duration.zero
    while (A.isReadonlyArrayNonEmpty(left) && Duration.isLessThan(waited, endGrace)) {
      yield* Effect.sleep(endPoll)
      waited = Duration.sum(waited, endPoll)
      left = yield* thoseThere(left)
    }
    yield* Effect.forEach(left, (process) => signal({ to: process.pid, signal: "SIGKILL" }), {
      concurrency: 1,
      discard: true
    })
    return there
  })

  const removeWorktree: LeftoverHostShape["removeWorktree"] = Effect.fnUntraced(function* (
    worktree: string
  ): Effect.fn.Return<void, RepoError> {
    const answer = yield* git({ args: ["worktree", "remove", worktree], cwd: repo.root })
    if (answer.code !== 0)
      return yield* RepoError.make({
        path: worktree,
        message: `git worktree remove refused: ${Str.trim(answer.stderr)}`
      })
  })

  const removeFile: LeftoverHostShape["removeFile"] = (file) =>
    fs
      .remove(file)
      .pipe(
        Effect.mapError((cause) => RepoError.make({ path: file, message: `Could not remove it: ${cause.message}` }))
      )

  const removeFolder: LeftoverHostShape["removeFolder"] = Effect.fnUntraced(function* (
    target: LeftoverTarget.Folder
  ): Effect.fn.Return<void, RepoError> {
    const again = yield* foldersOf(target.worktree)
    const still = A.findFirst(again, (folder) => folder.path === target.path)
    if (!O.exists(still, (folder) => A.isReadonlyArrayEmpty(folder.holds)))
      return yield* RepoError.make({
        path: target.path,
        message: "It is no longer as it was read: git tracks a file in it, or it holds more than build outputs."
      })
    yield* fs
      .remove(target.path, { recursive: true })
      .pipe(
        Effect.mapError((cause) =>
          RepoError.make({ path: target.path, message: `Could not remove it: ${cause.message}` })
        )
      )
  })

  return { read, readOwnFolders, endProcesses, removeWorktree, removeFile, removeFolder }
})

/**
 * The host as `leftovers` reads it and removes from it.
 *
 * @category services
 */
export class LeftoverHost extends Context.Service<LeftoverHost, LeftoverHostShape>()($I.id("LeftoverHost")) {
  /**
   * The real host: `/proc` through the process table, git in the repository, the file system.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<LeftoverHost, never, ProcessTable | Repo | FileSystem.FileSystem | Path.Path> =
    hostLive().pipe(Effect.map(LeftoverHost.of), Layer.effect(LeftoverHost))

  /**
   * A host held in memory for a test: it reads as `snapshot`, and each removal adds a line to `removed` (`ended <pid>`,
   * `worktree <path>`, `file <path>`, `folder <path>`) and takes nothing.
   *
   * @category layers
   */
  static readonly layerOf = (input: {
    readonly snapshot: LeftoverSnapshot
    readonly removed: Ref.Ref<ReadonlyArray<string>>
  }): Layer.Layer<LeftoverHost> =>
    Layer.sync(LeftoverHost, () => {
      const read: LeftoverHostShape["read"] = () => Effect.succeed(input.snapshot)
      const readOwnFolders: LeftoverHostShape["readOwnFolders"] = Effect.succeed(input.snapshot)
      const endProcesses: LeftoverHostShape["endProcesses"] = (target) =>
        input.removed.pipe(
          Ref.update((lines) => [...lines, ...A.map(target.processes, (process) => `ended ${process.pid}`)]),
          Effect.as(target.processes)
        )
      const removeWorktree: LeftoverHostShape["removeWorktree"] = (worktree) =>
        Ref.update(input.removed, (lines) => [...lines, `worktree ${worktree}`])
      const removeFile: LeftoverHostShape["removeFile"] = (file) =>
        Ref.update(input.removed, (lines) => [...lines, `file ${file}`])
      const removeFolder: LeftoverHostShape["removeFolder"] = (target) =>
        Ref.update(input.removed, (lines) => [...lines, `folder ${target.path}`])
      return LeftoverHost.of({
        read,
        readOwnFolders,
        endProcesses,
        removeWorktree,
        removeFile,
        removeFolder
      })
    })
}
