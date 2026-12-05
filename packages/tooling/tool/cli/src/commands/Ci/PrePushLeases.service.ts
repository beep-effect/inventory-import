/**
 * The pre-push hook's leases: one folder on disk per run of the hook for its checkouts, its draft baseline and a
 * temporary folder, and one ref for the main it fetched, both named for the process that owns them. Each start of the
 * hook removes the leases whose owner is proved gone; `ci leftovers` lists every leftover and, asked to, removes the
 * hook's old unmarked folders and refs that may go.
 *
 * **Details**
 *
 * The one thing not to break: another session's work is never removed. A path removed is the lease home or a
 * temporary folder joined with a name its schema decoded, never a link; a ref deleted is under refs/beep/pre-push/;
 * a lease goes only when `leaseVerdictOf` proves its owner gone, an old folder only when `legacyKeptFor` finds no
 * reason to keep it. What cannot be proved is listed and kept.
 *
 * @packageDocumentation
 */

import * as Process from "node:process"

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Random from "effect/Random"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import type { ProcStat } from "../Check/ProcessTable.schema.ts"
import { fileSystemAt, isInitialPidNamespace, isMemoryFileSystem } from "../Check/ProcessTable.schema.ts"
import { ProcessTable } from "../Check/ProcessTable.service.ts"
import {
  HeldLease,
  LeaseHome,
  LeaseLeftover,
  LeaseState,
  Leftovers,
  LegacyFolder,
  LegacyKind,
  LegacyRef,
  PrePushLease,
  PrePushLeaseName,
  Stray,
  SweepReport,
  isPushHook,
  leaseNameOf,
  leaseVerdictOf,
  leftoverLines,
  legacyKeptFor,
  legacyKindOf,
  legacyRefKeptFor,
  sweepLines
} from "./PrePushLeases.schema.ts"
import { prePushProcess } from "./PrePushProcess.task.ts"

/** The ref folder of the hook's base refs. A ref is deleted only when it is this folder and one name. */
const refFolder = "refs/beep/pre-push/"

/**
 * What the hook and `ci leftovers` ask of the leases.
 *
 * @category services
 */
export interface PrePushLeasesShape {
  /**
   * The folder this repository's leases live in: `${XDG_CACHE_HOME or HOME/.cache}/beep/pre-push/<key>`, the key the
   * first 16 hex digits of the SHA-256 of this machine's id and the repository's common git folder, so every worktree
   * of one clone shares it and no other repository's or machine's leases are in it. Made when missing; a `RepoError`
   * when it would be on a tmpfs or a ramfs, before anything is made there. The sweep and the listing read the same
   * folder without refusing a tmpfs and without making it.
   */
  readonly home: Effect.Effect<LeaseHome, RepoError>
  /**
   * Opens this run's lease: `<home>/<name>/` with `tmp/` in it, made before anything else of the run, and the name of
   * its ref, which the fetch of main makes. When the scope closes, on success, failure and interruption alike, the ref
   * is deleted before the folder is removed. Without `/proc` the name is `nolease-<pid>-<nonce>`. Only this release
   * can remove that folder.
   */
  readonly open: Effect.Effect<HeldLease, RepoError, Scope.Scope>
  /**
   * Every leftover: the leases in the home and under refs/beep/pre-push/ with their owners' state, what is no lease,
   * the hook's old folders in `legacyIn` and its old base refs, and the other pre-push hooks running. `measure` adds
   * each old folder's size, which reads it whole.
   */
  readonly leftovers: (input: {
    readonly legacyIn: ReadonlyArray<string>
    readonly measure: boolean
  }) => Effect.Effect<Leftovers, RepoError>
  /** Removes the leases whose owner is proved gone, each folder and ref; what it keeps is a sentence in the report. */
  readonly sweep: Effect.Effect<SweepReport, RepoError>
  /**
   * Removes the hook's old folders in `legacyIn` and its old base refs that `legacyKeptFor` and `legacyRefKeptFor`
   * find no reason to keep; what it keeps is a sentence in the report.
   */
  readonly removeLegacy: (input: { readonly legacyIn: ReadonlyArray<string> }) => Effect.Effect<SweepReport, RepoError>
}

/** One lease found by its name: its folder and its ref, whichever are there. */
interface FoundLease {
  readonly name: string
  readonly lease: PrePushLease
  readonly folder: O.Option<string>
  readonly ref: O.Option<string>
}

/** The leases by name, what is no lease, and the old base refs, as the home and the ref store hold them. */
interface LeaseScan {
  readonly leases: ReadonlyArray<FoundLease>
  readonly strays: ReadonlyArray<Stray>
  readonly baseRefs: ReadonlyArray<string>
}

/** One entry of the lease home: a lease's name, or what is no lease. */
interface FolderEntry {
  readonly lease: O.Option<string>
  readonly stray: O.Option<Stray>
}

/** What the clean-up did with one lease: folders removed, refs deleted, and what it kept. */
interface SweepOutcome {
  readonly folders: number
  readonly refs: number
  readonly kept: ReadonlyArray<string>
}

/** What `--remove` did with one old folder. */
interface FolderOutcome {
  readonly folder: string
  readonly removed: boolean
  readonly kept: O.Option<string>
}

/** What `--remove` did with one old base ref. */
interface RefOutcome {
  readonly removed: boolean
  readonly kept: O.Option<string>
}

/** The lease home as it is, neither refused nor made, and whether this machine's id is in its key. */
interface Located {
  readonly home: LeaseHome
  readonly machine: boolean
}

const decodeLeaseName = S.decodeOption(PrePushLeaseName)

const make = Effect.fnUntraced(function* (input: {
  readonly machineId: string
}): Effect.fn.Return<
  PrePushLeasesShape,
  never,
  Repo | ProcessTable | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const repo = yield* Repo
  const table = yield* ProcessTable
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

  const failed = (where: string) => (cause: { readonly message: string }) =>
    RepoError.make({ path: where, message: `${where}: ${cause.message}` })

  /** Git in the repository, with the hook's small environment; a non-zero exit is an answer. */
  const git = (args: ReadonlyArray<string>) =>
    prePushProcess({ cwd: repo.root, command: "git", args }).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      Effect.mapError(failed("git"))
    )

  /** Git's answer when it exits 0, else a `RepoError` with its words. */
  const gitOut = Effect.fnUntraced(function* (args: ReadonlyArray<string>): Effect.fn.Return<string, RepoError> {
    const answer = yield* git(args)
    if (answer.code !== 0)
      return yield* RepoError.make({
        path: "git",
        message: `git ${A.join(args, " ")} exited ${answer.code}. ${answer.stderr || answer.stdout}`
      })
    return answer.stdout
  })

  /** The repository's common git folder, its links resolved: one for every worktree of a clone. */
  const commonDir = gitOut(["rev-parse", "--path-format=absolute", "--git-common-dir"]).pipe(
    Effect.flatMap((dir) => fs.realPath(Str.trim(dir)).pipe(Effect.mapError(failed(Str.trim(dir)))))
  )

  /** A path's last change, none when it cannot be read. */
  const modifiedAt = (at: string) =>
    fs.stat(at).pipe(
      Effect.map((info) => O.flatMap(info.mtime, S.decodeOption(S.DateTimeUtcFromDate))),
      Effect.orElseSucceed(() => O.none<DateTime.Utc>())
    )

  /** Whether `at` is a folder itself, not a link to one nor a file. */
  const isFolder = (at: string) =>
    fs.lstat(at).pipe(
      Effect.map((info) => info.type === "Directory"),
      Effect.orElseSucceed(() => false)
    )

  /** The nearest folder at or above `at` that exists, its links resolved. */
  const nearestExisting = Effect.fnUntraced(function* (at: string): Effect.fn.Return<string, RepoError> {
    let here = at
    let there = yield* fs.exists(here).pipe(Effect.orElseSucceed(() => false))
    while (!there && path.dirname(here) !== here) {
      here = path.dirname(here)
      there = yield* fs.exists(here).pipe(Effect.orElseSucceed(() => false))
    }
    return yield* fs.realPath(here).pipe(Effect.mapError(failed(here)))
  })

  /** This machine's id, none where its file cannot be read: a home shared by machines holds one key for each. */
  const machineId = fs
    .readFileString(input.machineId)
    .pipe(Effect.map(Str.trim), Effect.option, Effect.map(O.filter(Str.isNonEmpty)))

  /** The lease home and the file system it is on, as they are: nothing is refused or made here. */
  const locate: Effect.Effect<Located, RepoError> = Effect.gen(function* () {
    const named = yield* Config.all({
      cache: Config.option(Config.String("XDG_CACHE_HOME")),
      home: Config.option(Config.String("HOME"))
    }).pipe(Effect.mapError(failed("XDG_CACHE_HOME")))
    const absolute = (value: string) => Str.isNonEmpty(value) && path.isAbsolute(value)
    const cache = named.cache.pipe(
      O.filter(absolute),
      O.orElse(() =>
        named.home.pipe(
          O.filter(absolute),
          O.map((dir) => path.join(dir, ".cache"))
        )
      )
    )
    if (O.isNone(cache))
      return yield* RepoError.make({
        path: "HOME",
        message: "Neither XDG_CACHE_HOME nor HOME names a folder, so the hook has no folder on disk for its checkouts."
      })
    const common = yield* commonDir
    const machine = yield* machineId
    const keyed = O.match(machine, { onNone: () => common, onSome: (id) => `${id}\n${common}` })
    const digest = yield* repo.sha256(new TextEncoder().encode(keyed))
    const key = Str.slice(0, 16)(digest)
    const folder = path.join(cache.value, "beep", "pre-push", key)
    // The file system is read from the nearest folder that already exists, before anything is made.
    const above = yield* nearestExisting(folder)
    const mounts = yield* table.mounts
    const fileSystem = O.flatMap(mounts, (each) => fileSystemAt({ mounts: each, path: above }))
    const there = yield* isFolder(folder)
    const real = there ? yield* fs.realPath(folder).pipe(Effect.mapError(failed(folder))) : folder
    return { home: LeaseHome.make({ folder: real, fileSystem }), machine: O.isSome(machine) }
  })

  const home: PrePushLeasesShape["home"] = Effect.gen(function* () {
    const { home: found } = yield* locate
    const { folder, fileSystem } = found
    if (O.exists(fileSystem, isMemoryFileSystem))
      return yield* RepoError.make({
        path: folder,
        message: `${folder} is on a ${O.getOrElse(fileSystem, () => "tmpfs")}, where a checkout is held in memory. Set XDG_CACHE_HOME to a folder on disk.`
      })
    yield* fs.makeDirectory(folder, { recursive: true }).pipe(Effect.mapError(failed(folder)))
    const real = yield* fs.realPath(folder).pipe(Effect.mapError(failed(folder)))
    return LeaseHome.make({ folder: real, fileSystem })
  })

  /** This run's lease name: its owner and a nonce, or a `nolease-` name where `/proc` cannot be read. */
  const ownName = Effect.gen(function* () {
    const drawn = yield* Random.nextIntBetween(0, 36 ** 6)
    const nonce = drawn.toString(36)
    const self = yield* Effect.option(table.self)
    const boot = yield* table.boot
    const namespace = yield* table.pidNamespace
    return O.match(O.all({ self, boot, namespace }), {
      onNone: () => `nolease-${Process.pid}-${nonce}`,
      onSome: (known) =>
        leaseNameOf(
          PrePushLease.make({
            boot: known.boot,
            namespace: known.namespace,
            pid: known.self.pid,
            startTicks: known.self.startTicks,
            nonce
          })
        )
    })
  })

  /** Deletes a ref of the hook; anything not one name under refs/beep/pre-push/ is refused. */
  const deleteRef = Effect.fnUntraced(function* (ref: string): Effect.fn.Return<O.Option<string>> {
    const name = Str.slice(refFolder.length)(ref)
    if (!Str.startsWith(refFolder)(ref) || Str.isEmpty(name) || Str.includes("/")(name))
      return O.some(`${ref} is not one name under ${refFolder}, so it is not deleted`)
    return yield* git(["update-ref", "-d", ref]).pipe(
      Effect.map((answer) =>
        answer.code === 0
          ? O.none<string>()
          : O.some(`${ref} could not be deleted (git exited ${answer.code}): run git update-ref -d ${ref}`)
      ),
      Effect.catch((error) => Effect.succeedSome(`${ref} could not be deleted: ${error.message}`))
    )
  })

  /** Removes `<parent>/<name>`, a folder and never a link; the sentence why not when it was not removed. */
  const removeFolder = Effect.fnUntraced(function* (input: {
    readonly parent: string
    readonly name: string
  }): Effect.fn.Return<O.Option<string>> {
    const folder = path.join(input.parent, input.name)
    if (Str.includes("/")(input.name) || path.dirname(folder) !== input.parent)
      return O.some(`${folder} is not one name in ${input.parent}, so it is not removed`)
    const folderItself = yield* isFolder(folder)
    if (!folderItself) return O.some(`${folder} is not a folder (a link or a file), so it is not removed`)
    return yield* fs.remove(folder, { recursive: true }).pipe(
      Effect.as(O.none<string>()),
      Effect.catch((error) => Effect.succeedSome(`${folder} could not be removed: ${error.message}`))
    )
  })

  /** A lease's release deletes its ref before removing the folder, which a later sweep may need as proof of origin. */
  const release = Effect.fnUntraced(function* (input: {
    readonly parent: string
    readonly name: string
    readonly ref: string
  }): Effect.fn.Return<void> {
    const refKept = yield* deleteRef(input.ref)
    if (O.isSome(refKept)) {
      return yield* Console.error(
        `Publication cleanup: ${refKept.value}. Kept ${path.join(input.parent, input.name)} with its ref.`
      )
    }
    const folderKept = yield* removeFolder({ parent: input.parent, name: input.name })
    if (O.isSome(folderKept)) yield* Console.error(`Publication cleanup: ${folderKept.value}.`)
  })

  const open: PrePushLeasesShape["open"] = Effect.gen(function* () {
    const where = yield* home
    const name = yield* ownName
    const folder = path.join(where.folder, name)
    const ref = `${refFolder}${name}`
    yield* Effect.acquireRelease(
      fs
        .makeDirectory(folder)
        .pipe(Effect.andThen(fs.makeDirectory(path.join(folder, "tmp"))), Effect.mapError(failed(folder))),
      () => release({ parent: where.folder, name, ref })
    )
    return HeldLease.make({
      name,
      folder,
      ref,
      tmp: path.join(folder, "tmp"),
      baseline: path.join(folder, "baseline"),
      fileSystem: where.fileSystem
    })
  })

  /** The leases of the home and the ref store by name, what is no lease, and the old base refs. */
  const scan = Effect.fnUntraced(function* (folder: string): Effect.fn.Return<LeaseScan, RepoError> {
    const names = yield* fs.readDirectory(folder).pipe(Effect.orElseSucceed(() => A.empty<string>()))
    const listed = yield* gitOut(["for-each-ref", "--format=%(refname)", refFolder])
    const refs = A.filter(Str.split("\n")(listed), Str.isNonEmpty)
    const folderLeases = yield* Effect.forEach(
      names,
      Effect.fnUntraced(function* (name: string): Effect.fn.Return<FolderEntry> {
        const lease = decodeLeaseName(name)
        if (O.isNone(lease))
          return {
            lease: O.none<string>(),
            stray: O.some(Stray.make({ place: path.join(folder, name), reason: "not a lease name" }))
          }
        const folderItself = yield* isFolder(path.join(folder, name))
        if (!folderItself)
          return {
            lease: O.none<string>(),
            stray: O.some(Stray.make({ place: path.join(folder, name), reason: "not a folder (a link or a file)" }))
          }
        return { lease: O.some(name), stray: O.none<Stray>() }
      }),
      { concurrency: 1 }
    )
    const refNames = A.map(refs, (ref) => Str.slice(refFolder.length)(ref))
    const baseRefs = A.filter(refs, (ref) =>
      O.exists(legacyKindOf(Str.slice(refFolder.length)(ref)), LegacyKind.is.Base)
    )
    const refStrays = A.filterMap(
      refs,
      Filter.fromPredicateOption((ref: string) => {
        const name = Str.slice(refFolder.length)(ref)
        return O.isSome(decodeLeaseName(name)) || A.contains(baseRefs, ref)
          ? O.none<Stray>()
          : O.some(Stray.make({ place: ref, reason: "not a lease name" }))
      })
    )
    const leaseNames = A.dedupe([
      ...A.getSomes(A.map(folderLeases, (each) => each.lease)),
      ...A.filter(refNames, (name) => O.isSome(decodeLeaseName(name)))
    ])
    const leases = A.filterMap(
      leaseNames,
      Filter.fromPredicateOption((name: string): O.Option<FoundLease> =>
        O.map(decodeLeaseName(name), (lease) => ({
          name,
          lease,
          folder: A.contains(A.getSomes(A.map(folderLeases, (each) => each.lease)), name)
            ? O.some(path.join(folder, name))
            : O.none(),
          ref: A.contains(refNames, name) ? O.some(`${refFolder}${name}`) : O.none()
        }))
      )
    )
    return {
      leases,
      strays: [...A.getSomes(A.map(folderLeases, (each) => each.stray)), ...refStrays],
      baseRefs
    }
  })

  /**
   * Each lease found, with what this process can prove of its owner; `machine` says the home's key holds this
   * machine's id, so a folder found in it is this machine's.
   */
  const judged = Effect.fnUntraced(function* (input: {
    readonly leases: ReadonlyArray<FoundLease>
    readonly machine: boolean
  }): Effect.fn.Return<ReadonlyArray<LeaseLeftover>> {
    const boot = yield* table.boot
    const namespace = yield* table.pidNamespace
    const here = O.all({ boot, namespace })
    return yield* Effect.forEach(
      input.leases,
      Effect.fnUntraced(function* (found: FoundLease): Effect.fn.Return<LeaseLeftover> {
        const owner = yield* table.stat(found.lease.pid)
        const gone = yield* table.gone(found.lease.pid)
        return LeaseLeftover.make({
          name: found.name,
          lease: found.lease,
          verdict: leaseVerdictOf({
            lease: found.lease,
            here,
            owner,
            gone,
            local: input.machine && O.isSome(found.folder)
          }),
          folder: found.folder,
          ref: found.ref
        })
      }),
      { concurrency: 1 }
    )
  })

  const sweep: PrePushLeasesShape["sweep"] = Effect.gen(function* () {
    const located = yield* locate
    const where = located.home
    const found = yield* scan(where.folder)
    const leases = yield* judged({ leases: found.leases, machine: located.machine })
    const outcomes = yield* Effect.forEach(
      leases,
      (leftover) =>
        LeaseState.match({
          Live: () => Effect.succeed<SweepOutcome>({ folders: 0, refs: 0, kept: [] }),
          Unknown: () =>
            Effect.succeed<SweepOutcome>({
              folders: 0,
              refs: 0,
              kept: [`lease ${leftover.name}: ${leftover.verdict.reason}`]
            }),
          Dead: Effect.fnUntraced(function* (): Effect.fn.Return<SweepOutcome> {
            const refKept = yield* O.match(leftover.ref, {
              onNone: () => Effect.succeedNone,
              onSome: deleteRef
            })
            if (O.isSome(refKept)) return { folders: 0, refs: 0, kept: A.fromOption(refKept) }

            // The folder proves this machine owns a prior-boot lease. Remove it only after the ref is gone.
            const folderKept = O.isSome(leftover.folder)
              ? yield* removeFolder({ parent: where.folder, name: leftover.name })
              : O.none<string>()
            return {
              folders: O.isSome(leftover.folder) && O.isNone(folderKept) ? 1 : 0,
              refs: O.isSome(leftover.ref) ? 1 : 0,
              kept: A.fromOption(folderKept)
            }
          })
        })(leftover.verdict.state),
      { concurrency: 1 }
    )
    return SweepReport.make({
      leftovers: A.length(A.filter(outcomes, (each) => each.folders + each.refs > 0)),
      folders: A.reduce(outcomes, 0, (sum, each) => sum + each.folders),
      refs: A.reduce(outcomes, 0, (sum, each) => sum + each.refs),
      kept: A.flatMap(outcomes, (each) => each.kept)
    })
  })

  /** The object folders `objects` borrows from (its `info/alternates`), each with its links resolved. */
  const alternatesOf = Effect.fnUntraced(function* (objects: string): Effect.fn.Return<ReadonlyArray<string>> {
    const text = yield* fs.readFileString(path.join(objects, "info", "alternates")).pipe(Effect.orElseSucceed(() => ""))
    const alternates = A.filter(A.map(Str.split("\n")(text), Str.trim), Str.isNonEmpty)
    return yield* Effect.forEach(
      alternates,
      (alternate) => fs.realPath(path.resolve(objects, alternate)).pipe(Effect.orElseSucceed(() => alternate)),
      { concurrency: 1 }
    )
  })

  /** Whether `objects` is the `.git/objects` of a checkout the hook made before leases, a `beep-pre-push-` folder. */
  const isOldCheckoutObjects = (objects: string) =>
    path.basename(objects) === "objects" &&
    path.basename(path.dirname(objects)) === ".git" &&
    O.exists(legacyKindOf(path.basename(path.dirname(path.dirname(objects)))), LegacyKind.is.Clone)

  /**
   * Whether an old folder's objects folder borrows this repository's objects (`ours`). A checkout must name them
   * itself, as the hook's checkout did. Only a draft's baseline may reach them through one more folder, and that folder
   * must be a checkout of the hook's, which the baseline was cloned from.
   */
  const borrowsOurs = Effect.fnUntraced(function* (input: {
    readonly objects: string
    readonly ours: string
    readonly kind: LegacyKind
  }): Effect.fn.Return<boolean> {
    const direct = yield* alternatesOf(input.objects)
    if (A.contains(direct, input.ours)) return true
    if (!LegacyKind.is.Baseline(input.kind)) return false
    const further = yield* Effect.forEach(A.filter(direct, isOldCheckoutObjects), alternatesOf, { concurrency: 1 })
    return A.some(further, (each) => A.contains(each, input.ours))
  })

  /** The working folder of every process in `stats` this user may read. */
  const workingFolders = Effect.fnUntraced(function* (
    stats: ReadonlyArray<ProcStat>
  ): Effect.fn.Return<ReadonlyArray<string>> {
    const folders = yield* Effect.forEach(stats, (stat) => table.cwd(stat.pid), { concurrency: 16 })
    return A.getSomes(folders)
  })

  /** The pids of other pre-push hooks among `stats`, by their command lines. */
  const runningHooks = Effect.fnUntraced(function* (
    stats: ReadonlyArray<ProcStat>
  ): Effect.fn.Return<ReadonlyArray<number>> {
    const self = yield* Effect.option(table.self)
    const others = A.filter(stats, (stat) => !O.exists(self, (own) => own.pid === stat.pid))
    const hooks = yield* Effect.filter(
      others,
      (stat) => Effect.map(table.commandLine(stat.pid), (line) => O.exists(line, isPushHook)),
      { concurrency: 16 }
    )
    return A.map(hooks, (stat) => stat.pid)
  })

  /** A folder's size on disk in KiB, by `du -sk`; none when it could not be measured. */
  const sizeOf = (folder: string) =>
    prePushProcess({ cwd: path.dirname(folder), command: "du", args: ["-sk", "--", folder] }).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      Effect.map((answer) =>
        answer.code === 0
          ? O.flatMap(A.head(Str.split(/\s+/)(answer.stdout)), S.decodeOption(S.NumberFromString.check(S.isInt())))
          : O.none<number>()
      ),
      Effect.orElseSucceed(() => O.none<number>())
    )

  /**
   * Why `folder` is not proved untouched since `since`, none when nothing inside it changed since then: `find` walks
   * all of it, links not followed, for the first file or folder changed later. A running check writes deep inside a
   * clone (a package's build, turbo's cache) and none of that moves its top folders' times. A walk that fails proves
   * nothing.
   */
  const changedInside = (walk: { readonly folder: string; readonly since: DateTime.Utc }) =>
    prePushProcess({
      cwd: path.dirname(walk.folder),
      command: "find",
      args: [
        "-P",
        walk.folder,
        "-newermt",
        `@${Math.floor(DateTime.toEpochMillis(walk.since) / 1000)}`,
        "-print",
        "-quit"
      ]
    }).pipe(
      Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
      Effect.map((answer): O.Option<string> => {
        if (answer.code !== 0)
          return O.some("not every file inside it could be read, so it is not proved untouched for two hours")
        const first = Str.trim(answer.stdout)
        return Str.isEmpty(first) ? O.none() : O.some(`${first} changed within two hours`)
      }),
      Effect.orElseSucceed(() => O.some("its files could not be walked, so it is not proved untouched for two hours"))
    )

  /** Reads what the host can prove about process visibility and gives the reason when cleanup must be blocked. */
  const processVisibility = Effect.gen(function* () {
    const boot = yield* table.boot
    const listed = yield* Effect.option(table.stats)
    const namespace = yield* table.pidNamespace
    const stats = O.getOrElse(listed, A.empty<ProcStat>)
    if (O.isNone(boot))
      return { stats, blind: O.some("/proc cannot be read here, so no owner can be proved gone and nothing is swept") }
    if (O.isNone(listed))
      return {
        stats,
        blind: O.some(
          "the processes in /proc cannot be listed here, so no folder can be proved unused and nothing is swept"
        )
      }
    if (!O.exists(namespace, isInitialPidNamespace))
      return {
        stats,
        blind: O.some(
          "this process runs in a PID namespace of its own, so it cannot see every process, and nothing is swept"
        )
      }
    return { stats, blind: O.none<string>() }
  })

  const leftovers: PrePushLeasesShape["leftovers"] = Effect.fnUntraced(function* (input: {
    readonly legacyIn: ReadonlyArray<string>
    readonly measure: boolean
  }): Effect.fn.Return<Leftovers, RepoError> {
    const located = yield* locate
    const found = yield* scan(located.home.folder)
    const leases = yield* judged({ leases: found.leases, machine: located.machine })
    const { stats, blind } = yield* processVisibility
    const common = yield* commonDir
    const ours = yield* fs.realPath(path.join(common, "objects")).pipe(Effect.mapError(failed(common)))
    const roots = A.dedupe(A.map(input.legacyIn, (dir) => path.resolve(dir)))
    const resolved = yield* Effect.forEach(roots, (dir) => fs.realPath(dir).pipe(Effect.orElseSucceed(() => dir)), {
      concurrency: 1
    })
    const dirs = A.dedupe(resolved)
    const candidates = yield* Effect.forEach(
      dirs,
      (dir) =>
        fs.readDirectory(dir).pipe(
          Effect.orElseSucceed(() => A.empty<string>()),
          Effect.map((names) =>
            A.getSomes(A.map(names, (name) => O.map(legacyKindOf(name), (kind) => ({ dir, name, kind }))))
          )
        ),
      { concurrency: 1 }
    )
    const openPaths =
      O.isNone(blind) && A.some(candidates, A.isReadonlyArrayNonEmpty)
        ? yield* table.openPaths.pipe(Effect.result)
        : Result.succeed(A.empty<string>())
    const legacyBlind = Result.isFailure(openPaths)
      ? O.some(
          `open paths could not be checked for every process (${openPaths.failure.reason}), so old folders are kept`
        )
      : O.none<string>()
    const usedPaths = Result.isSuccess(openPaths) && O.isNone(blind) ? openPaths.success : yield* workingFolders(stats)
    const legacy = yield* Effect.forEach(
      A.flatten(candidates),
      Effect.fnUntraced(function* (candidate: {
        readonly dir: string
        readonly name: string
        readonly kind: LegacyKind
      }): Effect.fn.Return<O.Option<LegacyFolder>> {
        const folder = path.join(candidate.dir, candidate.name)
        const folderItself = yield* isFolder(folder)
        if (!folderItself) return O.none<LegacyFolder>()
        const real = yield* fs.realPath(folder).pipe(Effect.orElseSucceed(() => folder))
        const { kind } = candidate
        const base = LegacyKind.is.Base(kind)
        // A clone's own last changes show in its top folder, its git folder and index, and its turbo runs.
        const spots = base
          ? [folder]
          : A.map(["", ".git", ".git/index", ".turbo", ".turbo/runs", "node_modules"], (spot) =>
              path.join(folder, spot)
            )
        const read = yield* Effect.forEach(spots, modifiedAt, { concurrency: 1 })
        const times = A.getSomes(read)
        const modified = A.reduce(times, O.none<DateTime.Utc>(), (newest, at) =>
          O.isSome(newest) && DateTime.isGreaterThanOrEqualTo(newest.value, at) ? newest : O.some(at)
        )
        const owned = base
          ? A.contains(found.baseRefs, `${refFolder}${candidate.name}`)
          : yield* borrowsOurs({ objects: path.join(folder, ".git", "objects"), ours, kind })
        const kib = input.measure ? yield* sizeOf(folder) : O.none<number>()
        return O.some(
          LegacyFolder.make({
            kind,
            folder,
            modified,
            kib,
            ours: owned,
            inUse: A.some(
              usedPaths,
              (used) => used === real || used === `${real} (deleted)` || Str.startsWith(`${real}/`)(used)
            )
          })
        )
      }),
      { concurrency: 1 }
    )
    const packed = yield* modifiedAt(path.join(common, "packed-refs"))
    const legacyRefs = yield* Effect.forEach(
      found.baseRefs,
      Effect.fnUntraced(function* (ref: string): Effect.fn.Return<LegacyRef> {
        const name = Str.slice(refFolder.length)(ref)
        const there = yield* Effect.filter(dirs, (dir) => isFolder(path.join(dir, name)), { concurrency: 1 })
        const loose = yield* modifiedAt(path.join(common, ref))
        return LegacyRef.make({
          ref,
          folders: A.map(there, (dir) => path.join(dir, name)),
          modified: O.orElse(loose, () => packed)
        })
      }),
      { concurrency: 1 }
    )
    const liveOwners = A.filterMap(
      leases,
      Filter.fromPredicateOption((leftover: LeaseLeftover) =>
        LeaseState.is.Live(leftover.verdict.state) ? O.some(leftover.lease.pid) : O.none()
      )
    )
    const running = yield* runningHooks(stats)
    const hooks = A.filter(running, (pid) => !A.contains(liveOwners, pid))
    return Leftovers.make({
      blind,
      legacyBlind,
      leases,
      strays: found.strays,
      legacy: A.getSomes(legacy),
      legacyRefs,
      hooks
    })
  })

  const removeLegacy: PrePushLeasesShape["removeLegacy"] = Effect.fnUntraced(function* (input: {
    readonly legacyIn: ReadonlyArray<string>
  }): Effect.fn.Return<SweepReport, RepoError> {
    const found = yield* leftovers({ legacyIn: input.legacyIn, measure: false })
    const blind = O.orElse(found.blind, () => found.legacyBlind)
    const now = yield* DateTime.now
    const folders = yield* Effect.forEach(
      found.legacy,
      Effect.fnUntraced(function* (entry: LegacyFolder): Effect.fn.Return<FolderOutcome> {
        const keptFor = legacyKeptFor({ entry, now, hooks: found.hooks, blind })
        if (O.isSome(keptFor))
          return { folder: entry.folder, removed: false, kept: O.some(`${entry.folder}: ${keptFor.value}`) }
        // Its top folders' times passed; the whole folder must have been left alone as long.
        const changed = yield* changedInside({ folder: entry.folder, since: DateTime.subtract(now, { hours: 2 }) })
        if (O.isSome(changed))
          return { folder: entry.folder, removed: false, kept: O.some(`${entry.folder}: ${changed.value}`) }
        const notRemoved = yield* removeFolder({
          parent: path.dirname(entry.folder),
          name: path.basename(entry.folder)
        })
        return { folder: entry.folder, removed: O.isNone(notRemoved), kept: notRemoved }
      }),
      { concurrency: 1 }
    )
    const refs = yield* Effect.forEach(
      found.legacyRefs,
      Effect.fnUntraced(function* (ref: LegacyRef): Effect.fn.Return<RefOutcome> {
        const folderKept = A.some(
          ref.folders,
          (folder) => !A.some(folders, (each) => each.folder === folder && each.removed)
        )
        const keptFor = legacyRefKeptFor({ ref, now, hooks: found.hooks, folderKept, blind })
        if (O.isSome(keptFor)) return { removed: false, kept: O.some(`${ref.ref}: ${keptFor.value}`) }
        const notDeleted = yield* deleteRef(ref.ref)
        return { removed: O.isNone(notDeleted), kept: notDeleted }
      }),
      { concurrency: 1 }
    )
    const removedFolders = A.length(A.filter(folders, (each) => each.removed))
    const removedRefs = A.length(A.filter(refs, (each) => each.removed))
    return SweepReport.make({
      leftovers: removedFolders + removedRefs,
      folders: removedFolders,
      refs: removedRefs,
      kept: [...A.getSomes(A.map(folders, (each) => each.kept)), ...A.getSomes(A.map(refs, (each) => each.kept))]
    })
  })

  return PrePushLeases.of({ home, open, leftovers, sweep, removeLegacy })
})

/**
 * The pre-push hook's leases: their folder on disk, the clean-up of those whose owner is gone, and the listing and
 * removal of the hook's old leftovers.
 *
 * @category services
 */
export class PrePushLeases extends Context.Service<PrePushLeases, PrePushLeasesShape>()($I.id("PrePushLeases")) {
  /**
   * The leases of the repository `Repo` names, read through the process table, keyed by this machine's
   * `/etc/machine-id`.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<
    PrePushLeases,
    never,
    Repo | ProcessTable | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
  > = Layer.effect(PrePushLeases, make({ machineId: "/etc/machine-id" }))

  /**
   * The leases keyed by the machine id in the file at `machineId`: for a test, a file of its fixture.
   *
   * @category layers
   */
  static readonly layerAt = (input: {
    readonly machineId: string
  }): Layer.Layer<
    PrePushLeases,
    never,
    Repo | ProcessTable | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
  > => Layer.effect(PrePushLeases, make(input))
}

/**
 * `ci leftovers`: lists every leftover of the pre-push hook, a lease home on a tmpfs included; it fails only when git
 * cannot read the repository. With `remove` it then runs the sweep the hook runs at its start, and removes the hook's
 * old folders in `legacyIn` (with the temporary folder and /tmp) and its old base refs that may go; where the processes
 * cannot be read it removes nothing and says so.
 *
 * @category programs
 */
export const ciLeftovers = Effect.fn("PrePushLeases.ciLeftovers")(function* (input: {
  readonly remove: boolean
  readonly legacyIn: ReadonlyArray<string>
}): Effect.fn.Return<void, RepoError, PrePushLeases> {
  const leases = yield* PrePushLeases
  const temporary = yield* Config.option(Config.String("TMPDIR")).pipe(Effect.orElseSucceed(() => O.none<string>()))
  const legacyIn = A.dedupe([...A.fromOption(temporary), "/tmp", ...input.legacyIn])
  const found = yield* leases.leftovers({ legacyIn, measure: true })
  const now = yield* DateTime.now
  yield* Effect.forEach(leftoverLines({ found, now }), (line) => Console.log(line), { concurrency: 1, discard: true })
  if (!input.remove) return
  if (O.isSome(found.blind)) return yield* Console.log(`NOTHING SWEPT  ${found.blind.value}`)
  const swept = yield* leases.sweep
  yield* Effect.forEach(
    sweepLines({ report: swept, what: "leftovers of pushes whose process is gone" }),
    (line) => Console.log(line),
    {
      concurrency: 1,
      discard: true
    }
  )
  const removed = yield* leases.removeLegacy({ legacyIn })
  yield* Effect.forEach(
    sweepLines({ report: removed, what: "leftovers of the hook before leases" }),
    (line) => Console.log(line),
    {
      concurrency: 1,
      discard: true
    }
  )
})
