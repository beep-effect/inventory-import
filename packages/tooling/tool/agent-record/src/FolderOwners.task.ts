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
import * as Eq from "effect/Equal"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { identity, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { ListedOwner, Owner, OwnerList } from "@beep/agent-record-model/Owner"

import { ViewStopped } from "./AgentRecordTool.errors.ts"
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

/** The addresses of a repository's remotes, those of `origin` first, or none when git could not read it. */
const readRemotes = ({ folder, settings }: Repository) =>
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
          A.flatten(
            A.partition(Str.split(lines, "\n"), (line) =>
              /^origin\s/.test(line) ? Result.succeed(line) : Result.fail(line)
            )
          ),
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

/** Where a path leads: every place on the way of its links, and the last of them. */
interface Leads {
  readonly places: ReadonlyArray<string>
  readonly real: string
}

/** Make the reader of where a path leads as its links are followed, as far as it exists. */
const makeLeadsOf = Effect.fnUntraced(function* (): Effect.fn.Return<
  (at: string) => Effect.Effect<Leads>,
  never,
  FileSystem.FileSystem | Path.Path
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const known = MutableHashMap.empty<string, Leads>()
  const leadsOf = ({ at, links }: { readonly at: string; readonly links: number }): Effect.Effect<Leads> => {
    const parent = path.dirname(at)
    if (parent === at || links === 0) return Effect.succeed({ places: [at], real: at })
    const follow = leadsOf({ at: parent, links }).pipe(
      Effect.flatMap((folder) => {
        const name = path.basename(at)
        const here = path.join(folder.real, name)
        const places = A.map(folder.places, (place) => path.join(place, name))
        return fs.readLink(here).pipe(
          Effect.option,
          Effect.flatMap(
            O.match({
              onNone: () => Effect.succeed({ places, real: here }),
              onSome: (to) =>
                Effect.map(leadsOf({ at: path.resolve(folder.real, to), links: links - 1 }), (further) => ({
                  places: A.dedupe([...places, ...further.places]),
                  real: further.real
                }))
            })
          )
        )
      }),
      Effect.tap((leads) => Effect.sync(() => MutableHashMap.set(known, at, leads)))
    )
    return MutableHashMap.get(known, at).pipe(O.match({ onSome: Effect.succeed, onNone: () => follow }))
  }
  return (at) => leadsOf({ at, links: 40 })
})

/** Which owner's link counts first where those of two lead to one folder: what may not be shared is never missed. */
const rankOf = Owner.match({ Client: () => 0, Private: () => 1, Mine: () => 2 })
const byRank = Order.mapInput(Num.Order, ({ owner }: ListedPlace) => rankOf(owner))

/**
 * The list with the folders that its own lead to by a link, so a path is known however it is written.
 *
 * **Details**
 *
 * A folder that is listed itself keeps its owner, and so does one inside a client's. Only a client's link takes a place
 * out of another owner's folder. Where the links of two clients lead to one folder the list is refused, as one that
 * lists a folder twice is.
 *
 * @category converting
 */
export const withRealFolders = Effect.fn("withRealFolders")(function* (
  list: OwnerList
): Effect.fn.Return<OwnerList, ViewStopped, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const leadsOf = yield* makeLeadsOf()
  const ofPath = OwnerList.ofPath(list)
  const realOf = (folder: string) => Effect.map(leadsOf(folder), ({ real }) => real)
  /** The folders that a star stands for and that are links. The name around it can be a link too. */
  const starred = Effect.fnUntraced(function* (folder: string): Effect.fn.Return<ReadonlyArray<string>> {
    const around = path.dirname(folder)
    const beginning = Str.replace(/\*$/, "")(path.basename(folder))
    const owner = O.map(ofPath(folder), Owner.storeName)
    const names = yield* fs.readDirectory(around).pipe(Effect.orElseSucceed(() => A.empty<string>()))
    const real = yield* realOf(around)
    const members = yield* Effect.forEach(
      A.filter(A.filter(names, Str.startsWith(beginning)), (name) =>
        // One that is listed for another owner is theirs.
        Eq.equals(ofPath(path.join(around, name)).pipe(O.map(Owner.storeName)), owner)
      ),
      (name) => Effect.map(realOf(path.join(around, name)), (to) => (to === path.join(real, name) ? [] : [to])),
      { concurrency: 1 }
    )
    return [path.join(real, path.basename(folder)), ...A.flatten(members)]
  })
  const realFolders = (folder: string) =>
    Str.endsWith("*")(folder) ? starred(folder) : Effect.map(realOf(folder), A.of)
  const listed = A.flatMap(list.listed, ({ owner, folders }) => A.map(folders, (folder) => ({ owner, folder })))
  const isNew = ({ owner, folder }: ListedPlace): boolean =>
    Owner.guards.Client(owner)
      ? !A.some(listed, (one) => one.folder === folder) && !O.exists(ofPath(folder), Owner.guards.Client)
      : O.isNone(ofPath(folder))
  const reals = yield* Effect.forEach(
    listed,
    ({ owner, folder }) =>
      Effect.map(
        realFolders(folder),
        A.map((real): ListedPlace => ({ owner, folder: real }))
      ),
    { concurrency: 1 }
  )
  const tools = yield* Effect.forEach(list.sharedTools, realFolders, { concurrency: 1 })
  const added = pipe(A.filter(A.flatten(reals), isNew), A.sort(byRank))
  const clientsOf = A.filter(added, ({ owner }: ListedPlace) => Owner.guards.Client(owner))
  const tied = A.findFirst(clientsOf, (one) =>
    A.some(
      clientsOf,
      ({ owner, folder }) => folder === one.folder && Owner.storeName(owner) !== Owner.storeName(one.owner)
    )
  )
  if (O.isSome(tied))
    return yield* ViewStopped.make({
      reason: `The links of two clients lead to ${tied.value.folder}. Name it in the list of owners, for one of them.`
    })
  return OwnerList.make({
    listed: [
      ...list.listed,
      ...A.map(
        A.dedupeWith(added, (one, other) => one.folder === other.folder),
        ({ owner, folder }) => ListedOwner.make({ owner, folders: [folder] })
      )
    ],
    sharedTools: A.dedupe(A.appendAll(list.sharedTools, A.flatten(tools))),
    sharedServers: list.sharedServers,
    otherProjects: list.otherProjects,
    repositories: list.repositories
  })
})

/**
 * What can be told of a folder that a thread ran in or opened a file of
 *
 * @category models
 */
export interface FolderReader {
  /** Whose the folder is. */
  readonly ownersOf: (at: string) => Effect.Effect<FolderOwners, never, ChildProcessSpawner.ChildProcessSpawner>
  /** The addresses of the remotes of the repository it stands in, those of `origin` first. */
  readonly remotesOf: (
    at: string
  ) => Effect.Effect<ReadonlyArray<string>, never, ChildProcessSpawner.ChildProcessSpawner>
}

/**
 * Make the finder of a path's owners for one list.
 *
 * **Details**
 *
 * It walks up from a path to its repository, so one that is gone, as a deleted worktree is, belongs to the repository
 * around it. A listed folder at or inside the repository decides alone, because it says more than the remotes do. One
 * around the repository counts beside them, and so do the repository that a linked worktree or a submodule keeps its
 * settings in, and a client's repository further out. Each folder is looked at once, and git is asked once for each
 * repository.
 *
 * @see {@link FolderOwners} for its answer
 * @category constructors
 */
export const makeFolderOwners = Effect.fn("makeFolderOwners")(function* (input: {
  readonly list: OwnerList
  readonly home: string
}): Effect.fn.Return<FolderReader, never, FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const folderOf = OwnerList.folderOf(input.list)
  const listedOwner = OwnerList.ofPath(input.list)
  const isShared = OwnerList.isSharedTool(input.list)
  const ofRemote = OwnerList.ofRemote(input.list)
  const isNamesake = OwnerList.isNamesake(input.list)
  const leadsOf = yield* makeLeadsOf()

  /** Whether it is a folder. One whose own folder is shut is not known to be none, and fails. */
  const isFolder = (at: string): Effect.Effect<boolean, PlatformError.PlatformError> =>
    fs.stat(at).pipe(
      Effect.map(({ type }) => type === "Directory"),
      Effect.catchReason("PlatformError", "NotFound", () => Effect.succeed(false))
    )

  /** The repository whose folder this is, if it is one. */
  const repositoryAt = Effect.fnUntraced(function* (
    folder: string
  ): Effect.fn.Return<O.Option<Repository>, PlatformError.PlatformError> {
    // Most of the paths that a text seems to name are files or nothing at all.
    if (!(yield* isFolder(folder))) return O.none()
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
      // Only a folder that is shut can hide a repository, and only the person's own ones are asked about: a path that a
      // text seemed to name can lead anywhere on the machine. All that is in it is shut too, and named once. One inside a
      // repository counts as that repository's, as the data folder of a local database does.
      Effect.catchReason("PlatformError", "PermissionDenied", () =>
        Effect.map(further, ({ repository, unread }) => ({
          repository,
          unread:
            O.isNone(repository) && Str.startsWith(`${input.home}/`)(at) && A.isReadonlyArrayEmpty(unread)
              ? [at]
              : unread
        }))
      ),
      Effect.catch(() => further),
      Effect.tap((found) => Effect.sync(() => MutableHashMap.set(arounds, at, found)))
    )
  }
  const around = (at: string): Effect.Effect<Around> =>
    MutableHashMap.get(arounds, at).pipe(O.match({ onSome: Effect.succeed, onNone: () => lookAround(at) }))

  const remotes = yield* Cache.make({
    capacity: Number.POSITIVE_INFINITY,
    lookup: (settings: string) =>
      readRemotes({ settings, folder: path.basename(settings) === ".git" ? path.dirname(settings) : settings })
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
    const { places } = yield* leadsOf(folder)
    const owners = A.dedupe(A.filterMap(places, Filter.fromPredicateOption(listedOwner)))
    return { owners, unread: isShared(folder) || A.isReadonlyArrayNonEmpty(owners) ? [] : [folder] }
  })

  /**
   * The folder of the repository that keeps this one's settings, when they stand elsewhere: a linked worktree and a
   * submodule have a file with their address in the place of the settings, or a link.
   */
  const keeperOf = Effect.fnUntraced(function* ({
    settings,
    folder
  }: Repository): Effect.fn.Return<O.Option<{ readonly at: string; readonly isWorktrees: boolean }>> {
    const { real } = yield* leadsOf(settings)
    const written = yield* fs.readFileString(real).pipe(Effect.option)
    const kept = written.pipe(
      O.flatMapNullishOr((text) => /^gitdir:\s*(.+?)\s*$/m.exec(text)?.[1]),
      O.match({ onNone: () => real, onSome: (to) => path.resolve(path.dirname(real), to) })
    )
    const worktree = /\/worktrees\/[^/]+$/
    const at = pipe(kept, Str.replace(worktree, ""), Str.replace(/\/\.git$/, ""))
    return at === folder || at === settings ? O.none() : O.some({ at, isWorktrees: worktree.test(kept) })
  })

  /**
   * The repository that holds the remotes of this one. A linked worktree has none of its own, so when its entry in the
   * repository that keeps it is gone, and git no longer reads it, that repository still tells them.
   */
  const holderOf = Effect.fnUntraced(function* ({
    repository,
    keeper
  }: {
    readonly repository: Repository
    readonly keeper: Effect.Success<ReturnType<typeof keeperOf>>
  }): Effect.fn.Return<Repository, never, ChildProcessSpawner.ChildProcessSpawner> {
    if (O.isNone(keeper) || !keeper.value.isWorktrees) return repository
    const told = yield* Cache.get(remotes, repository.settings)
    if (O.isSome(told)) return repository
    const kept = yield* repositoryAt(keeper.value.at).pipe(Effect.orElseSucceed(() => O.none<Repository>()))
    return O.getOrElse(kept, () => repository)
  })

  /** Whose a repository is: by its remotes, by the one that keeps its settings, and a client's by the ones around it. */
  const ofRepository = Effect.fnUntraced(function* ({
    met,
    ...repository
  }: Repository & Pick<Asked, "met">): Effect.fn.Return<FolderOwners, never, ChildProcessSpawner.ChildProcessSpawner> {
    if (HashSet.has(met, repository.settings)) return nobody
    const further = HashSet.add(met, repository.settings)
    const keeper = yield* keeperOf(repository)
    const holder = yield* holderOf({ repository, keeper })
    const own = yield* byRemotes({ ...holder, met })
    const kept = yield* O.match(keeper, {
      onNone: () => Effect.succeed(nobody),
      onSome: ({ at }) => ofPlace({ at, met: further })
    })
    const outer = path.dirname(repository.folder)
    const { owners, unread } = outer === repository.folder ? nobody : yield* ownersAt({ at: outer, met: further })
    return together([own, kept, { owners: A.filter(owners, Owner.guards.Client), unread }])
  })

  /** Whose each repository is that a path stands in. Many paths stand in one. */
  const repositories = yield* Cache.make({
    capacity: Number.POSITIVE_INFINITY,
    lookup: ({ folder, settings }: Repository) => ofRepository({ folder, settings, met: HashSet.empty() })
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
            : Effect.map(HashSet.isEmpty(met) ? Cache.get(repositories, one) : ofRepository({ ...one, met }), (found) =>
                together([{ owners, unread }, found])
              )
      })
    )
  }

  /** Whose a path is, as it is written and where its links lead. */
  const ofPlace = ({ at, met }: Asked): Found =>
    !path.isAbsolute(at) || isShared(at)
      ? Effect.succeed(nobody)
      : Effect.flatMap(leadsOf(at), ({ places }) =>
          Effect.map(
            Effect.forEach(places, (one) => ownersAt({ at: one, met }), { concurrency: 1 }),
            together
          )
        )

  /** The addresses of the remotes that a path's repository has, a linked worktree's from the one that keeps it. */
  const remotesOf: FolderReader["remotesOf"] = Effect.fnUntraced(function* (at): Effect.fn.Return<
    ReadonlyArray<string>,
    never,
    ChildProcessSpawner.ChildProcessSpawner
  > {
    if (!path.isAbsolute(at)) return []
    const { real } = yield* leadsOf(at)
    const { repository } = yield* around(real)
    if (O.isNone(repository)) return []
    const keeper = yield* keeperOf(repository.value)
    const holder = yield* holderOf({ repository: repository.value, keeper })
    const told = yield* Cache.get(remotes, holder.settings)
    return O.getOrElse(told, () => A.empty<string>())
  })

  return { ownersOf: (at) => ofPlace({ at, met: HashSet.empty() }), remotesOf }
})
