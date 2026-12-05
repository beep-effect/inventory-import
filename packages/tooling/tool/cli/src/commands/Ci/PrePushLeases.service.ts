/**
 * The pre-push hook's leases: one folder on disk per run of the hook for its checkouts, its draft baseline and its
 * steps' TMPDIR, and one ref for the main it fetched, both named for the process that owns them. Each start of the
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
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { $I } from "../../internal/identity.ts"
import { fileSystemAt, isMemoryFileSystem } from "../Check/ProcessTable.schema.ts"
import { ProcessTable } from "../Check/ProcessTable.service.ts"
import {
  HeldLease,
  LeaseHome,
  LeaseLeftover,
  LeaseState,
  LegacyFolder,
  LegacyKind,
  LegacyRef,
  Leftovers,
  PrePushLease,
  PrePushLeaseName,
  Stray,
  SweepReport,
  isPushHook,
  leaseNameOf,
  leaseVerdictOf,
  legacyKindOf,
  legacyKeptFor,
  legacyRefKeptFor,
  leftoverLines,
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
   * first 16 hex digits of the SHA-256 of the repository's common git folder, so every worktree of one clone shares it
   * and no other repository's leases are in it. A `RepoError` when it would be on a tmpfs or a ramfs, before anything
   * is made there.
   */
  readonly home: Effect.Effect<LeaseHome, RepoError>
  /**
   * Opens this run's lease: `<home>/<name>/` with `tmp/` in it, made before anything else of the run, and the name of
   * its ref, which the fetch of main makes. When the scope closes, on success, failure and interruption alike, the ref
   * is deleted and the folder removed. Without `/proc` the name is `nolease-<pid>-<nonce>`, which never decodes as a
   * lease, so only this release ever removes it.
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

const decodeLeaseName = S.decodeOption(PrePushLeaseName)

const make = Effect.gen(function* () {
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

  const home: PrePushLeasesShape["home"] = Effect.gen(function* () {
    const named = yield* Config.all({
      cache: Config.option(Config.String("XDG_CACHE_HOME")),
      home: Config.option(Config.String("HOME"))
    }).pipe(Effect.mapError(failed("XDG_CACHE_HOME")))
    const absolute = (value: string) => Str.isNonEmpty(value) && path.isAbsolute(value)
    const cache = O.orElse(O.filter(named.cache, absolute), () =>
      O.map(O.filter(named.home, absolute), (dir) => path.join(dir, ".cache"))
    )
    if (O.isNone(cache))
      return yield* RepoError.make({
        path: "HOME",
        message: "Neither XDG_CACHE_HOME nor HOME names a folder, so the hook has no folder on disk for its checkouts."
      })
    const common = yield* commonDir
    const digest = yield* repo.sha256(new TextEncoder().encode(common))
    const key = Str.slice(0, 16)(digest)
    const folder = path.join(cache.value, "beep", "pre-push", key)
    // The file system is read before anything is made, from the nearest folder that already exists.
    const above = yield* nearestExisting(folder)
    const mounts = yield* table.mounts
    const fileSystem = O.flatMap(mounts, (each) => fileSystemAt({ mounts: each, path: above }))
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

  /** A lease's release: its ref deleted and its folder removed, each failure said and never raised. */
  const release = Effect.fnUntraced(function* (input: {
    readonly parent: string
    readonly name: string
    readonly ref: string
  }): Effect.fn.Return<void> {
    const refKept = yield* deleteRef(input.ref)
    if (O.isSome(refKept)) yield* Console.error(`Publication cleanup: ${refKept.value}.`)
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

  /** Each lease found, with what this process can prove of its owner. */
  const judged = Effect.fnUntraced(function* (
    leases: ReadonlyArray<FoundLease>
  ): Effect.fn.Return<ReadonlyArray<LeaseLeftover>> {
    const boot = yield* table.boot
    const namespace = yield* table.pidNamespace
    const here = O.all({ boot, namespace })
    return yield* Effect.forEach(
      leases,
      Effect.fnUntraced(function* (found: FoundLease): Effect.fn.Return<LeaseLeftover> {
        const owner = yield* table.stat(found.lease.pid)
        const gone = yield* table.gone(found.lease.pid)
        return LeaseLeftover.make({
          name: found.name,
          lease: found.lease,
          verdict: leaseVerdictOf({ lease: found.lease, here, owner, gone }),
          folder: found.folder,
          ref: found.ref
        })
      }),
      { concurrency: 1 }
    )
  })

  const sweep: PrePushLeasesShape["sweep"] = Effect.gen(function* () {
    const where = yield* home
    const found = yield* scan(where.folder)
    const leases = yield* judged(found.leases)
    const outcomes = yield* Effect.forEach(
      leases,
      Effect.fnUntraced(function* (leftover: LeaseLeftover): Effect.fn.Return<SweepOutcome> {
        if (!LeaseState.is.Dead(leftover.verdict.state))
          return LeaseState.is.Unknown(leftover.verdict.state)
            ? { folders: 0, refs: 0, kept: [`lease ${leftover.name}: ${leftover.verdict.reason}`] }
            : { folders: 0, refs: 0, kept: A.empty<string>() }
        const refKept = yield* O.match(leftover.ref, {
          onNone: () => Effect.succeed(O.none<string>()),
          onSome: deleteRef
        })
        const folderKept = O.isSome(leftover.folder)
          ? yield* removeFolder({ parent: where.folder, name: leftover.name })
          : O.none<string>()
        return {
          folders: O.isSome(leftover.folder) && O.isNone(folderKept) ? 1 : 0,
          refs: O.isSome(leftover.ref) && O.isNone(refKept) ? 1 : 0,
          kept: A.getSomes([refKept, folderKept])
        }
      }),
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

  /**
   * Whether a clone's objects folder borrows this repository's objects (`ours`): directly, as the hook's checkout
   * does, or through the one clone it borrows from, as a draft's baseline, cloned from the checkout, does.
   */
  const borrowsOurs = Effect.fnUntraced(function* (input: {
    readonly objects: string
    readonly ours: string
  }): Effect.fn.Return<boolean> {
    const direct = yield* alternatesOf(input.objects)
    if (A.contains(direct, input.ours)) return true
    const further = yield* Effect.forEach(direct, alternatesOf, { concurrency: 1 })
    return A.some(further, (each) => A.contains(each, input.ours))
  })

  /** The working folder of every process this user may read. */
  const workingFolders = Effect.gen(function* () {
    const stats = yield* table.stats.pipe(Effect.orElseSucceed(() => []))
    const folders = yield* Effect.forEach(stats, (stat) => table.workingFolder(stat.pid), { concurrency: 16 })
    return A.getSomes(folders)
  })

  /** The pids of other pre-push hooks running now, by their command lines. */
  const runningHooks = Effect.gen(function* () {
    const self = yield* Effect.option(table.self)
    const stats = yield* table.stats.pipe(Effect.orElseSucceed(() => []))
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

  const leftovers: PrePushLeasesShape["leftovers"] = Effect.fnUntraced(function* (input: {
    readonly legacyIn: ReadonlyArray<string>
    readonly measure: boolean
  }): Effect.fn.Return<Leftovers, RepoError> {
    const where = yield* home
    const found = yield* scan(where.folder)
    const leases = yield* judged(found.leases)
    const boot = yield* table.boot
    const blind = O.isSome(boot)
      ? O.none<string>()
      : O.some("/proc cannot be read here, so no owner can be proved gone and nothing is swept")
    const common = yield* commonDir
    const ours = yield* fs.realPath(path.join(common, "objects")).pipe(Effect.mapError(failed(common)))
    const cwds = yield* workingFolders
    const dirs = A.dedupe(input.legacyIn)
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
          : yield* borrowsOurs({ objects: path.join(folder, ".git", "objects"), ours })
        const kib = input.measure ? yield* sizeOf(folder) : O.none<number>()
        return O.some(
          LegacyFolder.make({
            kind,
            folder,
            modified,
            kib,
            ours: owned,
            inUse: A.some(cwds, (cwd) => cwd === real || Str.startsWith(`${real}/`)(cwd))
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
          folder: O.map(A.head(there), (dir) => path.join(dir, name)),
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
    const running = yield* runningHooks
    const hooks = A.filter(running, (pid) => !A.contains(liveOwners, pid))
    return Leftovers.make({
      blind,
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
    const now = yield* DateTime.now
    const folders = yield* Effect.forEach(
      found.legacy,
      Effect.fnUntraced(function* (entry: LegacyFolder): Effect.fn.Return<FolderOutcome> {
        const keptFor = legacyKeptFor({ entry, now, hooks: found.hooks })
        if (O.isSome(keptFor))
          return { folder: entry.folder, removed: false, kept: O.some(`${entry.folder}: ${keptFor.value}`) }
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
        const folderKept = O.exists(ref.folder, (folder) =>
          A.some(folders, (each) => each.folder === folder && !each.removed)
        )
        const keptFor = legacyRefKeptFor({ ref, now, hooks: found.hooks, folderKept })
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
   * The leases of the repository `Repo` names, read through the process table.
   *
   * @category layers
   */
  static readonly layer: Layer.Layer<
    PrePushLeases,
    never,
    Repo | ProcessTable | FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
  > = Layer.effect(PrePushLeases, make)
}

/**
 * `ci leftovers`: lists every leftover of the pre-push hook and always succeeds. With `remove` it then runs the sweep
 * the hook runs at its start, and removes the hook's old folders in `legacyIn` (with the temporary folder and /tmp)
 * and its old base refs that may go.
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
  if (O.isSome(found.blind)) {
    yield* Console.log(`NOTHING SWEPT  ${found.blind.value}`)
  } else {
    const swept = yield* leases.sweep
    yield* Effect.forEach(
      sweepLines({ report: swept, what: "leftovers of pushes whose process is gone" }),
      (line) => Console.log(line),
      {
        concurrency: 1,
        discard: true
      }
    )
  }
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
