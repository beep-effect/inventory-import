/**
 * The pre-push hook's leases: one folder on disk per run of the hook for its checkouts and its draft baseline, one ref
 * for the main it fetched, both named for the process that owns them, and a short folder for its steps' TMPDIR that
 * holds the lease's name. Each start of the hook removes the leases whose owner is proved gone; `ci leftovers` lists
 * every leftover and, asked to, removes the hook's old unmarked folders and refs that may go.
 *
 * **Details**
 *
 * The one thing not to break: another session's work is never removed. A path removed is the lease home or a
 * temporary folder joined with a name its schema decoded, never a link; a ref deleted is under refs/beep/pre-push/;
 * a lease goes only when `leaseVerdictOf` proves its owner gone, an old folder only when `legacyKeptFor` finds no
 * reason to keep it, and a steps' TMPDIR only when its `.beep-lease` names a lease of its own name whose owner is
 * proved gone. What cannot be proved is listed and kept.
 *
 * @packageDocumentation
 */

import * as Process from "node:process"

import * as A from "effect/Array"
import * as ByteSize from "effect/ByteSize"
import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { flow } from "effect/Function"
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
import type { ProcStat } from "../Check/ProcessTable.schema.ts"
import { fileSystemAt, isInitialPidNamespace, isMemoryFileSystem } from "../Check/ProcessTable.schema.ts"
import { ProcessTable } from "../Check/ProcessTable.service.ts"
import type { LeaseVerdict } from "./PrePushLeases.schema.ts"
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
  TmpFolder,
  isPushHook,
  leaseNameOf,
  leaseVerdictOf,
  leftoverLines,
  legacyKeptFor,
  legacyKindOf,
  legacyRefKeptFor,
  sweepLines,
  tmpFolderOf,
  tmpRootOf
} from "./PrePushLeases.schema.ts"
import { prePushProcess } from "./PrePushProcess.task.ts"

/** The ref folder of the hook's base refs. A ref is deleted only when it is this folder and one name. */
const refFolder = "refs/beep/pre-push/"

/** The file in a steps' TMPDIR that holds its lease's name, and nothing else. */
const leaseFile = ".beep-lease"

/** The most a `.beep-lease` holds: a lease's name is about fifty bytes, so a larger file is read as none. */
const leaseFileMost = ByteSize.bytes(64)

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
   * Opens this run's lease, before anything else of the run: its steps' TMPDIR `<cache>/beep/t/<nonce>`, made where no
   * folder of that name is (one there fails the open, naming it) with a `.beep-lease` holding the lease's name; then
   * `<home>/<name>/`; and the name of its ref, which the fetch of main makes. The TMPDIR is refused on a tmpfs or a
   * ramfs as the home is, before anything is made, and where `<cache>/beep/t` is a link, which the sweep would never
   * clean. When the scope closes, on success, failure and interruption alike, the ref is deleted, the folder removed
   * and then the TMPDIR. Without `/proc` the name is `nolease-<pid>-<nonce>`, which never decodes as a lease, so only
   * this release ever removes them.
   */
  readonly open: Effect.Effect<HeldLease, RepoError, Scope.Scope>
  /**
   * Every leftover: the leases in the home and under refs/beep/pre-push/ with their owners' state, what is no lease,
   * the steps' temporary folders that no lease found here holds, the hook's old folders in `legacyIn` and its old base
   * refs, and the other pre-push hooks running. `measure` adds each old or temporary folder's size, which reads it
   * whole.
   */
  readonly leftovers: (input: {
    readonly legacyIn: ReadonlyArray<string>
    readonly measure: boolean
  }) => Effect.Effect<Leftovers, RepoError>
  /**
   * Removes the leases whose owner is proved gone, each folder and ref, and each one's TMPDIR when its `.beep-lease`
   * names that lease; then each temporary folder no lease holds whose `.beep-lease` names a lease of its own name whose
   * owner is proved gone. What it keeps is a sentence in the report.
   */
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

/** One entry of the steps' temporary folder: a folder no lease found holds, or what is no folder. */
interface TmpEntry {
  readonly temporary: O.Option<TmpFolder>
  readonly stray: O.Option<Stray>
}

/** The steps' temporary folders that no lease found holds, and what is no folder there. */
interface TmpScan {
  readonly temporary: ReadonlyArray<TmpFolder>
  readonly strays: ReadonlyArray<Stray>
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

/**
 * The lease home and the steps' temporary folder `<cache>/beep/t` as they are, neither refused nor made, with the file
 * system each is on, and whether this machine's id is in the home's key.
 */
interface Located {
  readonly home: LeaseHome
  readonly machine: boolean
  readonly tmpRoot: string
  readonly tmpFileSystem: O.Option<string>
}

/** Whether something is at a path, and whether it is a folder itself, not a link to one nor a file. */
interface Seen {
  readonly there: boolean
  readonly folder: boolean
}

/** What the clean-up did with one temporary folder. */
interface TmpOutcome {
  readonly removed: boolean
  readonly kept: O.Option<string>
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

  /** What is at `at`, its last name never followed: nothing, a folder itself, or something else or unread. */
  const seenAt = (at: string) =>
    fs.lstat(at).pipe(
      Effect.map((info): Seen => ({ there: true, folder: info.type === "Directory" })),
      Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed<Seen>({ there: false, folder: false })),
      Effect.orElseSucceed((): Seen => ({ there: true, folder: false }))
    )

  /** What `<folder>/.beep-lease` holds, none when it is not a small file itself or cannot be read. */
  const leaseFileIn = Effect.fnUntraced(function* (folder: string): Effect.fn.Return<O.Option<string>> {
    const file = path.join(folder, leaseFile)
    const plain = yield* fs.lstat(file).pipe(
      Effect.map((info) => info.type === "File" && ByteSize.isLessThanOrEqualTo(info.size, leaseFileMost)),
      Effect.orElseSucceed(() => false)
    )
    if (!plain) return O.none()
    return yield* fs.readFileString(file).pipe(Effect.option)
  })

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

  /**
   * The lease home, the steps' temporary folder and the file system each is on, as they are: nothing is refused or
   * made here.
   */
  const locate: Effect.Effect<Located, RepoError> = Effect.gen(function* () {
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
    // The steps' TMPDIR is outside the home, so the file system it is on is read on its own: a mount may lie between.
    const tmpRoot = path.normalize(tmpRootOf(cache.value))
    const tmpAbove = yield* nearestExisting(tmpRoot)
    const tmpFileSystem = O.flatMap(mounts, (each) => fileSystemAt({ mounts: each, path: tmpAbove }))
    const tmpThere = yield* isFolder(tmpRoot)
    const tmpReal = tmpThere ? yield* fs.realPath(tmpRoot).pipe(Effect.mapError(failed(tmpRoot))) : tmpRoot
    return {
      home: LeaseHome.make({ folder: real, fileSystem }),
      machine: O.isSome(machine),
      tmpRoot: tmpReal,
      tmpFileSystem
    }
  })

  /** The lease home made, its links resolved; a `RepoError` when it would be on a tmpfs or a ramfs. */
  const settled = Effect.fnUntraced(function* (found: LeaseHome): Effect.fn.Return<LeaseHome, RepoError> {
    const { folder, fileSystem } = found
    if (O.exists(fileSystem, isMemoryFileSystem))
      return yield* RepoError.make({
        // `path` names the setting to change, not the folder: `RepoError.make` rewrites a path outside the repository
        // relative to it, and the person types this folder absolute.
        path: "XDG_CACHE_HOME",
        message: `${folder} is on a ${O.getOrElse(fileSystem, () => "tmpfs")}, where a checkout is held in memory. Set XDG_CACHE_HOME to a folder on disk.`
      })
    yield* fs.makeDirectory(folder, { recursive: true }).pipe(Effect.mapError(failed(folder)))
    const real = yield* fs.realPath(folder).pipe(Effect.mapError(failed(folder)))
    return LeaseHome.make({ folder: real, fileSystem })
  })

  const home: PrePushLeasesShape["home"] = Effect.flatMap(locate, (found) => settled(found.home))

  /**
   * This run's lease name, its owner and a nonce of at most six base-36 digits, or a `nolease-` name where `/proc`
   * cannot be read; and the nonce, which names its TMPDIR.
   */
  const ownName = Effect.gen(function* () {
    const drawn = yield* Random.nextIntBetween(0, 36 ** 6, { halfOpen: true })
    const nonce = drawn.toString(36)
    const self = yield* Effect.option(table.self)
    const boot = yield* table.boot
    const namespace = yield* table.pidNamespace
    const name = O.match(O.all({ self, boot, namespace }), {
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
    return { name, nonce }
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

  /** A lease's TMPDIR removed at its release, a failure said and never raised. */
  const releaseTmp = Effect.fnUntraced(function* (input: {
    readonly parent: string
    readonly name: string
  }): Effect.fn.Return<void> {
    const kept = yield* removeFolder(input)
    if (O.isSome(kept)) yield* Console.error(`Publication cleanup: ${kept.value}.`)
  })

  const open: PrePushLeasesShape["open"] = Effect.gen(function* () {
    const located = yield* locate
    // Refused before anything is made, so a refused open leaves no folder behind. `path` names the setting that
    // decides where these folders are: `RepoError.make` rewrites a folder outside the repository and the home
    // relative to the repository, and the person types it absolute.
    if (O.exists(located.tmpFileSystem, isMemoryFileSystem))
      return yield* RepoError.make({
        path: "XDG_CACHE_HOME",
        message: `${located.tmpRoot} is on a ${O.getOrElse(located.tmpFileSystem, () => "tmpfs")}, where the steps' temporary files are held in memory. Set XDG_CACHE_HOME to a folder on disk.`
      })
    const where = yield* settled(located.home)
    yield* fs.makeDirectory(located.tmpRoot, { recursive: true }).pipe(Effect.mapError(failed(located.tmpRoot)))
    // The sweep never cleans under a link, so a TMPDIR made there would be left for good.
    const rootItself = yield* isFolder(located.tmpRoot)
    if (!rootItself)
      return yield* RepoError.make({
        path: "XDG_CACHE_HOME",
        message: `${located.tmpRoot} is not a folder itself (a link, perhaps), and the hook's clean-up never follows one. Make it a real folder, then push again.`
      })
    const tmpRoot = yield* fs.realPath(located.tmpRoot).pipe(Effect.mapError(failed(located.tmpRoot)))
    const { name, nonce } = yield* ownName
    const folder = path.join(where.folder, name)
    const tmp = tmpFolderOf({ root: tmpRoot, nonce })
    const ref = `${refFolder}${name}`
    // Made not recursively, so a folder already there is never taken over. Made first, so that its release runs last.
    yield* Effect.acquireRelease(
      fs.makeDirectory(tmp).pipe(
        Effect.catchReason("PlatformError", "AlreadyExists", () =>
          Effect.fail(
            RepoError.make({
              path: "XDG_CACHE_HOME",
              message: `${tmp} is already there, and the hook never takes over a folder it did not make. Run bun run beep ci leftovers to see whose it is, then push again.`
            })
          )
        ),
        Effect.catchTag("PlatformError", flow(failed(tmp), Effect.fail))
      ),
      () => releaseTmp({ parent: tmpRoot, name: nonce })
    )
    yield* fs.writeFileString(path.join(tmp, leaseFile), name, { flag: "wx" }).pipe(Effect.mapError(failed(tmp)))
    yield* Effect.acquireRelease(fs.makeDirectory(folder).pipe(Effect.mapError(failed(folder))), () =>
      release({ parent: where.folder, name, ref })
    )
    return HeldLease.make({
      name,
      folder,
      ref,
      tmp,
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
   * What this process can prove of a lease's owner; `local` says the lease has a folder in this machine's lease home.
   */
  const judge = Effect.fnUntraced(function* (input: {
    readonly lease: PrePushLease
    readonly local: boolean
  }): Effect.fn.Return<LeaseVerdict> {
    const boot = yield* table.boot
    const namespace = yield* table.pidNamespace
    const owner = yield* table.stat(input.lease.pid)
    const gone = yield* table.gone(input.lease.pid)
    return leaseVerdictOf({ lease: input.lease, here: O.all({ boot, namespace }), owner, gone, local: input.local })
  })

  /**
   * Each lease found, with what this process can prove of its owner; `machine` says the home's key holds this
   * machine's id, so a folder found in it is this machine's.
   */
  const judged = Effect.fnUntraced(function* (input: {
    readonly leases: ReadonlyArray<FoundLease>
    readonly machine: boolean
  }): Effect.fn.Return<ReadonlyArray<LeaseLeftover>> {
    return yield* Effect.forEach(
      input.leases,
      Effect.fnUntraced(function* (found: FoundLease): Effect.fn.Return<LeaseLeftover> {
        const verdict = yield* judge({ lease: found.lease, local: input.machine && O.isSome(found.folder) })
        return LeaseLeftover.make({
          name: found.name,
          lease: found.lease,
          verdict,
          folder: found.folder,
          ref: found.ref
        })
      }),
      { concurrency: 1 }
    )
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
   * The entries of the steps' temporary folder that no lease of `held` holds: each folder with what its `.beep-lease`
   * holds and, when that decodes as a lease whose nonce is the folder's own name, its owner's state; and what is no
   * folder, as strays. That owner is judged as one with no folder in this machine's lease home, since the temporary
   * folder is shared by every repository and every machine sharing the home.
   */
  const scanTmp = Effect.fnUntraced(function* (input: {
    readonly tmpRoot: string
    readonly held: ReadonlyArray<FoundLease>
    readonly measure: boolean
  }): Effect.fn.Return<TmpScan> {
    const root = yield* seenAt(input.tmpRoot)
    if (!root.folder)
      return {
        temporary: A.empty<TmpFolder>(),
        strays: root.there
          ? [Stray.make({ place: input.tmpRoot, reason: "not a folder itself (a link, a file, or unread)" })]
          : A.empty<Stray>()
      }
    const names = yield* fs.readDirectory(input.tmpRoot).pipe(Effect.orElseSucceed(() => A.empty<string>()))
    const entries = yield* Effect.forEach(
      names,
      Effect.fnUntraced(function* (name: string): Effect.fn.Return<TmpEntry> {
        const folder = path.join(input.tmpRoot, name)
        const seen = yield* seenAt(folder)
        if (!seen.folder)
          return {
            temporary: O.none<TmpFolder>(),
            stray: O.some(Stray.make({ place: folder, reason: "not a folder itself (a link, a file, or unread)" }))
          }
        const lease = yield* leaseFileIn(folder)
        const heldHere = A.some(
          input.held,
          (found) => found.lease.nonce === name && O.exists(lease, (text) => text === found.name)
        )
        if (heldHere) return { temporary: O.none<TmpFolder>(), stray: O.none<Stray>() }
        const owned = O.filter(O.flatMap(lease, decodeLeaseName), (decoded) => decoded.nonce === name)
        const verdict = yield* O.match(owned, {
          onNone: () => Effect.succeed(O.none<LeaseVerdict>()),
          onSome: (decoded) => Effect.asSome(judge({ lease: decoded, local: false }))
        })
        const modified = yield* modifiedAt(folder)
        const kib = input.measure ? yield* sizeOf(folder) : O.none<number>()
        return {
          temporary: O.some(TmpFolder.make({ folder, lease, verdict, modified, kib })),
          stray: O.none<Stray>()
        }
      }),
      { concurrency: 1 }
    )
    return {
      temporary: A.getSomes(A.map(entries, (each) => each.temporary)),
      strays: A.getSomes(A.map(entries, (each) => each.stray))
    }
  })

  /**
   * A dead lease's TMPDIR removed: `<tmpRoot>/<its decoded nonce>`, only when it is a folder itself whose `.beep-lease`
   * holds exactly the lease's name. Nothing there is no outcome; anything else is kept, with the sentence why.
   */
  const removeLeaseTmp = Effect.fnUntraced(function* (input: {
    readonly tmpRoot: string
    readonly leftover: LeaseLeftover
  }): Effect.fn.Return<TmpOutcome> {
    const { leftover } = input
    const folder = tmpFolderOf({ root: input.tmpRoot, nonce: leftover.lease.nonce })
    const seen = yield* seenAt(folder)
    if (!seen.there) return { removed: false, kept: O.none<string>() }
    // A link at the root would lead the checks and the removal below through it, where the listing refuses it.
    const rootItself = yield* isFolder(input.tmpRoot)
    if (!rootItself)
      return {
        removed: false,
        kept: O.some(
          `${input.tmpRoot} is not a folder itself (a link, a file, or unread), so ${folder} is not removed with lease ${leftover.name}`
        )
      }
    if (!seen.folder)
      return {
        removed: false,
        kept: O.some(
          `${folder} is not a folder itself (a link, a file, or unread), so it is not removed with lease ${leftover.name}`
        )
      }
    const held = yield* leaseFileIn(folder)
    if (!O.exists(held, (text) => text === leftover.name))
      return {
        removed: false,
        kept: O.some(`${folder} does not hold lease ${leftover.name} in its ${leaseFile}, so it is not removed with it`)
      }
    const notRemoved = yield* removeFolder({ parent: input.tmpRoot, name: leftover.lease.nonce })
    return { removed: O.isNone(notRemoved), kept: notRemoved }
  })

  /**
   * A temporary folder no lease holds, removed only when its `.beep-lease` decodes as a lease of the folder's own name
   * whose owner is proved gone, by a path built from that decoded name. A doubted owner is kept with the sentence why;
   * a live one, or a folder that names no such lease, is left without a word: `ci leftovers` lists it.
   */
  const removeOrphanTmp = Effect.fnUntraced(function* (input: {
    readonly tmpRoot: string
    readonly entry: TmpFolder
  }): Effect.fn.Return<TmpOutcome> {
    const { entry } = input
    const owned = O.filter(
      O.flatMap(entry.lease, decodeLeaseName),
      (lease) => path.join(input.tmpRoot, lease.nonce) === entry.folder
    )
    if (O.isNone(owned) || O.isNone(entry.verdict)) return { removed: false, kept: O.none<string>() }
    const verdict = entry.verdict.value
    if (LeaseState.is.Unknown(verdict.state))
      return {
        removed: false,
        kept: O.some(`${entry.folder} (lease ${leaseNameOf(owned.value)}): ${verdict.reason}`)
      }
    if (!LeaseState.is.Dead(verdict.state)) return { removed: false, kept: O.none<string>() }
    const notRemoved = yield* removeFolder({ parent: input.tmpRoot, name: owned.value.nonce })
    return { removed: O.isNone(notRemoved), kept: notRemoved }
  })

  const sweep: PrePushLeasesShape["sweep"] = Effect.gen(function* () {
    const located = yield* locate
    const where = located.home
    const found = yield* scan(where.folder)
    const leases = yield* judged({ leases: found.leases, machine: located.machine })
    const leaseOutcomes = yield* Effect.forEach(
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
        const tmp = yield* removeLeaseTmp({ tmpRoot: located.tmpRoot, leftover })
        return {
          folders: (O.isSome(leftover.folder) && O.isNone(folderKept) ? 1 : 0) + (tmp.removed ? 1 : 0),
          refs: O.isSome(leftover.ref) && O.isNone(refKept) ? 1 : 0,
          kept: A.getSomes([refKept, folderKept, tmp.kept])
        }
      }),
      { concurrency: 1 }
    )
    // A run killed between the removals of its lease and of its TMPDIR leaves the TMPDIR with no lease.
    const left = yield* scanTmp({ tmpRoot: located.tmpRoot, held: found.leases, measure: false })
    const orphans = yield* Effect.forEach(
      left.temporary,
      Effect.fnUntraced(function* (entry: TmpFolder): Effect.fn.Return<SweepOutcome> {
        const outcome = yield* removeOrphanTmp({ tmpRoot: located.tmpRoot, entry })
        return { folders: outcome.removed ? 1 : 0, refs: 0, kept: A.fromOption(outcome.kept) }
      }),
      { concurrency: 1 }
    )
    const outcomes = [...leaseOutcomes, ...orphans]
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

  const leftovers: PrePushLeasesShape["leftovers"] = Effect.fnUntraced(function* (input: {
    readonly legacyIn: ReadonlyArray<string>
    readonly measure: boolean
  }): Effect.fn.Return<Leftovers, RepoError> {
    const located = yield* locate
    const found = yield* scan(located.home.folder)
    const leases = yield* judged({ leases: found.leases, machine: located.machine })
    const tmp = yield* scanTmp({ tmpRoot: located.tmpRoot, held: found.leases, measure: input.measure })
    const boot = yield* table.boot
    // No process proved gone or out of use without both the boot and the list of processes.
    const listed = yield* Effect.option(table.stats)
    // Inside a PID namespace of its own, /proc lists only that namespace's processes: a hook outside it is unseen.
    const namespace = yield* table.pidNamespace
    const blind = O.isNone(boot)
      ? O.some("/proc cannot be read here, so no owner can be proved gone and nothing is swept")
      : O.isNone(listed)
        ? O.some("the processes in /proc cannot be listed here, so no folder can be proved unused and nothing is swept")
        : !O.exists(namespace, isInitialPidNamespace)
          ? O.some(
              "this process runs in a PID namespace of its own, so it cannot see every process, and nothing is swept"
            )
          : O.none<string>()
    const stats = O.getOrElse(listed, A.empty<ProcStat>)
    const common = yield* commonDir
    const ours = yield* fs.realPath(path.join(common, "objects")).pipe(Effect.mapError(failed(common)))
    const cwds = yield* workingFolders(stats)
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
          : yield* borrowsOurs({ objects: path.join(folder, ".git", "objects"), ours, kind })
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
    const running = yield* runningHooks(stats)
    const hooks = A.filter(running, (pid) => !A.contains(liveOwners, pid))
    return Leftovers.make({
      blind,
      leases,
      strays: [...found.strays, ...tmp.strays],
      legacy: A.getSomes(legacy),
      legacyRefs,
      temporary: tmp.temporary,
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
        const keptFor = legacyKeptFor({ entry, now, hooks: found.hooks, blind: found.blind })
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
        const folderKept = O.exists(ref.folder, (folder) =>
          A.some(folders, (each) => each.folder === folder && !each.removed)
        )
        const keptFor = legacyRefKeptFor({ ref, now, hooks: found.hooks, folderKept, blind: found.blind })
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
