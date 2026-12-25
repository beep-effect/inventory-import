/**
 * Whose a folder or a file on this machine is: by the list of owners, by the remotes of the repository it is in, and by
 * what a link leads to.
 *
 * **Details**
 *
 * It only reads. The one thing not to break: a repository that may be a client's and cannot be read is named as unread,
 * never taken for one without remotes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cache from "effect/Cache"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { identity, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { ListedOwner, Owner, OwnerList } from "@beep/agent-record-model/Owner"

import { runOutcomeReader } from "./Outcomes.task.ts"
import type { FolderOwners } from "./ThreadSigns.rules.ts"
import { remoteName } from "./ThreadSigns.rules.ts"

/** A repository by its folder and the folder where git keeps its settings. In a bare one they are the same. */
interface Repository {
  readonly folder: string
  readonly settings: string
}

/** The repository around a path, and the place on the way to it that could not be looked into. */
interface Around {
  readonly repository: O.Option<Repository>
  readonly unread: ReadonlyArray<string>
}

/** The addresses of a repository's remotes, or none when git could not read it. */
const remotesOf = ({ folder, settings }: Repository) =>
  runOutcomeReader({
    program: "git",
    cwd: folder,
    // Told where the settings are, git never answers for a repository further out. It only reads them, so whose files
    // they are does not matter.
    args: [`--git-dir=${settings}`, "-c", "safe.directory=*", "remote", "-v"]
  }).pipe(
    Effect.map((lines) =>
      A.dedupe(
        A.filterMap(
          Str.split(lines, "\n"),
          Filter.fromPredicateOption((line) => O.fromNullishOr(/^\S+\s+(.+?) \((?:fetch|push)\)/.exec(line)?.[1]))
        )
      )
    ),
    Effect.option
  )

/** The folder that a remote's address names on this machine. Git takes an address with a colon first for another host. */
const localFolder = (address: string): O.Option<string> =>
  /^file:\/\//i.test(address)
    ? O.some(Str.replace(/^file:\/\/[^/]*/i, "")(address))
    : O.liftPredicate((written: string) => !/^[^/]*:/.test(written))(address)

const nobody: FolderOwners = { owners: [], unread: [] }
const together = (several: ReadonlyArray<FolderOwners>): FolderOwners => ({
  owners: A.dedupe(A.flatMap(several, ({ owners }) => owners)),
  unread: A.dedupe(A.flatMap(several, ({ unread }) => unread))
})

/** One listed folder and whose it is. */
interface ListedPlace {
  readonly owner: Owner
  readonly folder: string
}

/** Make the reader of where a path leads once its links are followed, as far as it exists. */
const makeRealOf = Effect.fnUntraced(function* (): Effect.fn.Return<
  (at: string) => Effect.Effect<string>,
  never,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const reals = MutableHashMap.empty<string, string>()
  const realOf = ({ at, links }: { readonly at: string; readonly links: number }): Effect.Effect<string> => {
    const parent = path.dirname(at)
    if (parent === at || links === 0) return Effect.succeed(at)
    const follow = realOf({ at: parent, links }).pipe(
      Effect.flatMap((folder) => {
        const here = path.join(folder, path.basename(at))
        return fs.readLink(here).pipe(
          Effect.option,
          Effect.flatMap(
            O.match({
              onNone: () => Effect.succeed(here),
              onSome: (to) => realOf({ at: path.resolve(folder, to), links: links - 1 })
            })
          )
        )
      }),
      Effect.tap((real) => Effect.sync(() => MutableHashMap.set(reals, at, real)))
    )
    return MutableHashMap.get(reals, at).pipe(O.match({ onSome: Effect.succeed, onNone: () => follow }))
  }
  return (at) => realOf({ at, links: 40 })
})

/**
 * The list with the folders that its own lead to by a link, so a path is known however it is written.
 *
 * **Details**
 *
 * A folder that is listed itself keeps its owner. Only a client's link takes a place out of another owner's folder, and
 * one that two owners' links lead to is the client's.
 *
 * @category converting
 */
export const withRealFolders = Effect.fn("withRealFolders")(function* (
  list: OwnerList
): Effect.fn.Return<OwnerList, never, FileSystem.FileSystem | Path.Path> {
  const path = yield* Path.Path
  const realOf = yield* makeRealOf()
  // A star stands for the end of a name, so only the folder around it can be followed.
  const realFolder = (folder: string) =>
    Str.endsWith("*")(folder)
      ? Effect.map(realOf(path.dirname(folder)), (around) => path.join(around, path.basename(folder)))
      : realOf(folder)
  const listed = A.flatMap(list.listed, ({ owner, folders }) => A.map(folders, (folder) => ({ owner, folder })))
  const ofPath = OwnerList.ofPath(list)
  const isNew = ({ owner, folder }: ListedPlace): boolean =>
    Owner.guards.Client(owner) ? !A.some(listed, (one) => one.folder === folder) : O.isNone(ofPath(folder))
  const reals = yield* Effect.forEach(
    listed,
    ({ owner, folder }) => Effect.map(realFolder(folder), (real) => ({ owner, folder: real })),
    { concurrency: 1 }
  )
  const tools = yield* Effect.forEach(list.sharedTools, realFolder, { concurrency: 1 })
  const clientsFirst = Order.mapInput(Order.Boolean, ({ owner }: ListedPlace) => !Owner.guards.Client(owner))
  const added = pipe(
    A.filter(reals, isNew),
    A.sort(clientsFirst),
    A.dedupeWith((one, other) => one.folder === other.folder)
  )
  return OwnerList.make({
    ...list,
    listed: [...list.listed, ...A.map(added, ({ owner, folder }) => ListedOwner.make({ owner, folders: [folder] }))],
    sharedTools: A.dedupe(A.appendAll(list.sharedTools, tools))
  })
})

/**
 * Make the finder of a path's owners for one list.
 *
 * **Details**
 *
 * It walks up from a path to its repository, so one that is gone, as a deleted worktree is, belongs to the repository
 * around it. A listed folder at or inside the repository decides alone, because it says more than the remotes do. One
 * around the repository counts beside them. Each folder is looked at once, and git is asked once for each repository.
 *
 * @see {@link FolderOwners} for its answer
 * @category constructors
 */
export const makeFolderOwners = Effect.fn("makeFolderOwners")(function* (input: {
  readonly list: OwnerList
  readonly home: string
}): Effect.fn.Return<
  (at: string) => Effect.Effect<FolderOwners, never, ChildProcessSpawner.ChildProcessSpawner>,
  never,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const folderOf = OwnerList.folderOf(input.list)
  const listedOwner = OwnerList.ofPath(input.list)
  const isShared = OwnerList.isSharedTool(input.list)
  const ofRemote = OwnerList.ofRemote(input.list)
  const isNamesake = OwnerList.isNamesake(input.list)
  const realOf = yield* makeRealOf()

  /** The repository whose folder this is, if it is one. */
  const repositoryAt = Effect.fnUntraced(function* (
    folder: string
  ): Effect.fn.Return<O.Option<Repository>, PlatformError.PlatformError> {
    const settings = path.join(folder, ".git")
    if (yield* fs.exists(settings)) return O.some({ folder, settings })
    // The settings of a repository look like a bare one, and they are the repository's around them.
    if (path.basename(folder) === ".git") return O.none()
    const isBare = yield* Effect.forEach(["HEAD", "objects", "refs"], (name) => fs.exists(path.join(folder, name)), {
      concurrency: 1
    })
    return A.every(isBare, identity) ? O.some({ folder, settings: folder }) : O.none()
  })

  const arounds = MutableHashMap.empty<string, Around>()
  const lookAround = (at: string): Effect.Effect<Around> => {
    const parent = path.dirname(at)
    const further = parent === at ? Effect.succeed({ repository: O.none(), unread: [] }) : around(parent)
    return repositoryAt(at).pipe(
      Effect.flatMap((repository) => (O.isSome(repository) ? Effect.succeed({ repository, unread: [] }) : further)),
      Effect.catch(({ reason }) =>
        // Only a folder that is shut can hide a repository, and only the person's own ones are asked about: a path
        // that a text seemed to name can lead anywhere on the machine. All that is in it is shut too, and named once.
        Effect.map(further, ({ repository, unread }) => ({
          repository,
          unread:
            reason._tag === "PermissionDenied" && Str.startsWith(`${input.home}/`)(at) && A.isReadonlyArrayEmpty(unread)
              ? [at]
              : unread
        }))
      ),
      Effect.tap((found) => Effect.sync(() => MutableHashMap.set(arounds, at, found)))
    )
  }
  const around = (at: string): Effect.Effect<Around> =>
    MutableHashMap.get(arounds, at).pipe(O.match({ onSome: Effect.succeed, onNone: () => lookAround(at) }))

  const remotes = yield* Cache.make({
    capacity: Number.POSITIVE_INFINITY,
    lookup: (settings: string) =>
      remotesOf({ settings, folder: path.basename(settings) === ".git" ? path.dirname(settings) : settings })
  })

  interface Asked {
    readonly at: string
    /** The repositories whose remotes led here. */
    readonly met: HashSet.HashSet<string>
  }
  type Found = Effect.Effect<FolderOwners, never, ChildProcessSpawner.ChildProcessSpawner>

  /** Whose a remote on another host is. One that only its host tells from a client's may be theirs, by an SSH alias. */
  const byName = ({ address, settings }: { readonly address: string } & Pick<Repository, "settings">): FolderOwners => {
    const name = remoteName(address)
    const owners = name.pipe(O.flatMap(ofRemote), O.toArray)
    return { owners, unread: A.isReadonlyArrayEmpty(owners) && O.exists(name, isNamesake) ? [settings] : [] }
  }

  /** Whose a repository is by its remotes, those that are folders on this machine too. */
  const byRemotes = ({ settings, folder, met }: Repository & Pick<Asked, "met">): Found =>
    HashSet.has(met, settings)
      ? Effect.succeed(nobody)
      : Effect.flatMap(
          Cache.get(remotes, settings),
          O.match({
            onNone: () => Effect.succeed({ owners: [], unread: [settings] }),
            onSome: (addresses) =>
              Effect.map(
                Effect.forEach(
                  addresses,
                  (address) =>
                    O.match(localFolder(address), {
                      onNone: () => Effect.succeed(byName({ address, settings })),
                      onSome: (local) =>
                        ofLocalRemote({ at: path.resolve(folder, local), met: HashSet.add(met, settings) })
                    }),
                  { concurrency: 1 }
                ),
                together
              )
          })
        )

  /** Whose a repository on this machine is that another one was cloned from. Git finds it without its `.git` too. */
  const ofLocalRemote = Effect.fnUntraced(function* ({
    at,
    met
  }: Asked): Effect.fn.Return<FolderOwners, never, ChildProcessSpawner.ChildProcessSpawner> {
    const folder = Str.replace(/\/\.git\/*$/, "")(at)
    const repository = yield* Effect.findFirst([folder, `${folder}.git`], (one) =>
      repositoryAt(one).pipe(
        Effect.map(O.isSome),
        Effect.orElseSucceed(() => false)
      )
    )
    if (O.isSome(repository)) return yield* ofPlace({ at: repository.value, met })
    const real = yield* realOf(folder)
    const owners = A.filterMap(A.dedupe([folder, real]), Filter.fromPredicateOption(listedOwner))
    return { owners, unread: isShared(folder) || A.isReadonlyArrayNonEmpty(owners) ? [] : [folder] }
  })

  /** Whose a path is as it is written, without following its links. */
  const ownersAt = ({ at, met }: Asked): Found => {
    if (!path.isAbsolute(at) || isShared(at)) return Effect.succeed(nobody)
    const listed = folderOf(at)
    const owners = O.toArray(listedOwner(at))
    /** Whether the listed folder is the repository's own or one inside it. */
    const isWithin = (repository: string): boolean =>
      O.exists(listed, ({ sign }) => Str.split(path.sep)(sign).length >= Str.split(path.sep)(repository).length)
    return Effect.flatMap(around(at), ({ repository, unread }) =>
      O.match(repository, {
        onNone: () => Effect.succeed({ owners, unread }),
        onSome: (one) =>
          isWithin(one.folder)
            ? Effect.succeed({ owners, unread: [] })
            : Effect.map(byRemotes({ ...one, met }), (found) => together([{ owners, unread }, found]))
      })
    )
  }

  /** Whose a path is, as it is written and where its links lead. */
  const ofPlace = ({ at, met }: Asked): Found =>
    !path.isAbsolute(at) || isShared(at)
      ? Effect.succeed(nobody)
      : Effect.flatMap(realOf(at), (real) =>
          Effect.map(
            Effect.forEach(A.dedupe([at, real]), (one) => ownersAt({ at: one, met }), { concurrency: 1 }),
            together
          )
        )

  return (at) => ofPlace({ at, met: HashSet.empty() })
})
