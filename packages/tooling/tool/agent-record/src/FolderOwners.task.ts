/**
 * Whose a folder or a file on this machine is: by the list of owners, by the remotes of the repository it is in, and by
 * what a link leads to.
 *
 * **Details**
 *
 * It only reads. The one thing not to break: a repository that may be a client's and cannot be read is named as unread,
 * never taken for one without remotes. One that is gone keeps what earlier runs learnt of it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cache from "effect/Cache"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import { flow, identity, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { ListedOwner, Owner, OwnerList } from "@beep/agent-record-model/Owner"

import { ViewStopped } from "./AgentRecordTool.errors.ts"
import type { Learnt } from "./Learnt.schema.ts"
import { LearntFolder, LearntLink, PlainFolder } from "./Learnt.schema.ts"
import { runOutcomeReader } from "./Outcomes.task.ts"
import type { FolderOwners, GoneFolder, PathOwners } from "./ThreadSigns.rules.ts"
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

/** The folder that a remote's address names on this machine. Git takes an address with a colon first for another host. */
const localFolder = (address: string): O.Option<string> =>
  /^file:\/\//i.test(address)
    ? O.some(Str.replace(/^file:\/\/[^/]*/i, "")(address))
    : O.liftPredicate((written: string) => !/^[^/]*:/.test(written))(address)

/**
 * An address without the name, the password and the token in it, which are nobody's to keep. In the short way of SSH a
 * name alone stays, because it is `git` for everybody.
 */
const withoutAccount = (address: string): string =>
  /^[a-z][a-z0-9+.-]*:\/\//i.test(address)
    ? pipe(address, Str.replace(/[?#].*$/, ""), Str.replace(/^([^/]+\/\/)[^/]*@/, "$1"))
    : Str.replace(/^[^/@:]*:[^/]*@(?=[^/]+:)/, "")(address)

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

const nobody: FolderOwners = { owners: [], unread: [] }
const clientsOnly = ({ owners, unread }: FolderOwners): FolderOwners => ({
  owners: A.filter(owners, Owner.guards.Client),
  unread
})
const together = (several: ReadonlyArray<FolderOwners>): FolderOwners => ({
  owners: A.dedupe(A.flatMap(several, ({ owners }) => owners)),
  unread: A.dedupe(A.flatMap(several, ({ unread }) => unread))
})

/** One listed folder and whose it is. */
interface ListedPlace {
  readonly owner: Owner
  readonly folder: string
}

/** Where a path leads: every place on the way of its links, the last of them, and the links themselves. */
interface Leads {
  readonly places: ReadonlyArray<string>
  readonly real: string
  /** Where it ends by the links of today and by those that an earlier run saw, today's first. */
  readonly ends: A.NonEmptyReadonlyArray<string>
  readonly links: ReadonlyArray<LearntLink>
}

/**
 * Make the reader of where a path leads as its links are followed, as far as it exists. A link that an earlier run saw is
 * followed too when it is removed or leads elsewhere now, because the threads that used it opened what it led to then.
 */
const makeLeadsOf = Effect.fnUntraced(function* (
  learnt: ReadonlyArray<LearntLink>
): Effect.fn.Return<(at: string) => Effect.Effect<Leads>, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const known = MutableHashMap.empty<string, Leads>()
  const before = HashMap.fromIterable(R.toEntries(A.groupBy(learnt, ({ at }) => at)))
  interface Way {
    readonly at: string
    readonly links: number
    /** The links of earlier runs that led here. None is followed twice. */
    readonly met: HashSet.HashSet<string>
  }
  const leadsOf = ({ at, links, met }: Way): Effect.Effect<Leads> => {
    const parent = path.dirname(at)
    if (parent === at || links === 0) return Effect.succeed({ places: [at], real: at, ends: [at], links: [] })
    const follow = leadsOf({ at: parent, links, met }).pipe(
      Effect.flatMap(
        Effect.fnUntraced(function* (folder): Effect.fn.Return<Leads> {
          const name = path.basename(at)
          const here = path.join(folder.real, name)
          const places = A.map(folder.places, (place) => path.join(place, name))
          const ends = A.map(folder.ends, (end) => path.join(end, name))
          const now = yield* fs.readLink(here).pipe(
            Effect.map((to) => path.resolve(folder.real, to)),
            Effect.option
          )
          const remembered = pipe(
            HashMap.get(before, here),
            O.filter(() => !HashSet.has(met, here)),
            O.toArray,
            A.flatten,
            A.map(({ to }) => to),
            A.filter((to) => !O.contains(now, to))
          )
          const targets = [...O.toArray(now), ...remembered]
          const [first, ...others] = yield* Effect.forEach(
            targets,
            (to) =>
              leadsOf({
                at: to,
                links: links - 1,
                met: A.isReadonlyArrayEmpty(remembered) ? met : HashSet.add(met, here)
              }),
            { concurrency: 1 }
          )
          if (first === undefined) return { places, real: here, ends, links: folder.links }
          const further = [first, ...others]
          // Something else can stand where the link was. A path through it leads there today.
          const isItself = O.isNone(now) && (yield* fs.exists(here).pipe(Effect.orElseSucceed(() => true)))
          const last = isItself ? here : first.real
          return {
            places: A.dedupe([...places, ...A.flatMap(further, (one) => one.places)]),
            real: last,
            ends: A.dedupe(A.prepend([...A.flatMap(further, (one) => one.ends), ...A.drop(ends, 1)], last)),
            links: A.dedupeWith(
              [
                ...folder.links,
                ...A.map(targets, (to) => LearntLink.make({ at: here, to })),
                ...A.flatMap(further, (one) => one.links)
              ],
              (one, other) => one.at === other.at && one.to === other.to
            )
          }
        })
      ),
      Effect.tap((leads) => Effect.sync(() => MutableHashMap.set(known, at, leads)))
    )
    return MutableHashMap.get(known, at).pipe(O.match({ onSome: Effect.succeed, onNone: () => follow }))
  }
  return (at) => leadsOf({ at, links: 40, met: HashSet.empty() })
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
 * lists a folder twice is. Where a link led that an earlier run saw is its owner's still when the link is removed.
 *
 * @category converting
 */
export const withRealFolders = Effect.fn("withRealFolders")(function* (input: {
  readonly list: OwnerList
  /** The links that earlier runs saw. */
  readonly links: ReadonlyArray<LearntLink>
}): Effect.fn.Return<
  { readonly list: OwnerList; readonly links: ReadonlyArray<LearntLink> },
  ViewStopped,
  FileSystem.FileSystem | Path.Path
> {
  const { list } = input
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const leadsOf = yield* makeLeadsOf(input.links)
  const ofPath = OwnerList.ofPath(list)
  const followed = MutableHashMap.fromIterable(A.map(input.links, (one) => [`${one.at}\n${one.to}`, one] as const))
  const endsOf = (folder: string) =>
    leadsOf(folder).pipe(
      Effect.tap(({ links }) =>
        Effect.sync(() => A.forEach(links, (one) => MutableHashMap.set(followed, `${one.at}\n${one.to}`, one)))
      ),
      Effect.map(({ ends }) => ends)
    )
  /** The folders that a star stands for and that are links. The name around it can be a link too. */
  const starred = Effect.fnUntraced(function* (folder: string): Effect.fn.Return<ReadonlyArray<string>> {
    const around = path.dirname(folder)
    const beginning = Str.replace(/\*$/, "")(path.basename(folder))
    const owner = O.map(ofPath(folder), Owner.storeName)
    const names = yield* fs.readDirectory(around).pipe(Effect.orElseSucceed(() => A.empty<string>()))
    const [real, ...further] = yield* endsOf(around)
    const removed = A.map(
      A.filter(input.links, ({ at }) => path.dirname(at) === real),
      ({ at }) => path.basename(at)
    )
    const members = yield* Effect.forEach(
      A.filter(A.filter(A.dedupe([...names, ...removed]), Str.startsWith(beginning)), (name) =>
        // One that is listed for another owner is theirs.
        Eq.equals(ofPath(path.join(around, name)).pipe(O.map(Owner.storeName)), owner)
      ),
      (name) =>
        Effect.map(
          endsOf(path.join(around, name)),
          A.filter((to) => to !== path.join(real, name))
        ),
      { concurrency: 1 }
    )
    return [...A.map([real, ...further], (one) => path.join(one, path.basename(folder))), ...A.flatten(members)]
  })
  const realFolders = (folder: string) => (Str.endsWith("*")(folder) ? starred(folder) : endsOf(folder))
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
  return {
    links: pipe(
      A.fromIterable(followed),
      A.map(([, one]) => one)
    ),
    list: OwnerList.make({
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
  }
})

/**
 * What is learnt of folders, apart from the sessions that used them
 *
 * @category models
 */
export type LearntPlaces = Pick<Learnt, "folders" | "links" | "plain">

/**
 * What can be told of a folder that a thread ran in or opened a file of
 *
 * @category models
 */
export interface FolderReader {
  /** Whose the folder is, and whether it is gone with nothing known of it. */
  readonly ownersOf: (at: string) => Effect.Effect<PathOwners, never, ChildProcessSpawner.ChildProcessSpawner>
  /** The addresses of the remotes of the repository it stands in, those of `origin` first. */
  readonly remotesOf: (
    at: string
  ) => Effect.Effect<ReadonlyArray<string>, never, ChildProcessSpawner.ChildProcessSpawner>
  /** What is known now: what earlier runs learnt, and what the questions so far added. */
  readonly learnt: Effect.Effect<LearntPlaces>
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
 * A repository that is gone counts by the remotes that earlier runs saw. One that stands counts by those of today, and
 * by an earlier one only when it was a client's. One that could not be read before it was deleted stays unread. A folder
 * that a run saw with no repository around it and no owner raises no doubt once it is gone.
 *
 * @see {@link FolderOwners} for its answer
 * @category constructors
 */
export const makeFolderOwners = Effect.fn("makeFolderOwners")(function* (input: {
  readonly list: OwnerList
  readonly home: string
  readonly learnt: LearntPlaces
}): Effect.fn.Return<FolderReader, never, FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const folderOf = OwnerList.folderOf(input.list)
  const listedOwner = OwnerList.ofPath(input.list)
  const isShared = OwnerList.isSharedTool(input.list)
  const ofRemote = OwnerList.ofRemote(input.list)
  const isNamesake = OwnerList.isNamesake(input.list)
  const leadsOf = yield* makeLeadsOf(input.learnt.links)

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
    lookup: (settings: string) => {
      const folder = path.basename(settings) === ".git" ? path.dirname(settings) : settings
      const whole = (address: string): string =>
        O.match(localFolder(address), {
          onNone: () => withoutAccount(address),
          onSome: (local) => path.resolve(folder, local)
        })
      return Effect.map(readRemotes({ settings, folder }), O.map(A.map(whole)))
    }
  })

  const known = MutableHashMap.fromIterable(A.map(input.learnt.folders, (one) => [one.folder, one] as const))
  const keep = (now: LearntFolder): Effect.Effect<void> =>
    Effect.sync(() =>
      MutableHashMap.set(known, now.folder, LearntFolder.after(MutableHashMap.get(known, now.folder))(now))
    )
  const remotesLearnt = (folder: string): ReadonlyArray<string> =>
    MutableHashMap.get(known, folder).pipe(
      O.map((one) => one.remotes),
      O.toArray,
      A.flatten
    )
  /** The nearest repository around a path that earlier runs or this one saw. */
  const learntAround = (at: string): O.Option<LearntFolder> => {
    const parent = path.dirname(at)
    const here = MutableHashMap.get(known, at)
    return O.isSome(here) || parent === at ? here : learntAround(parent)
  }
  /** The repository that a path stood in, where it is gone and only one further out, or none, still stands. */
  const goneAround = ({ at, standing }: { readonly at: string; readonly standing: O.Option<Repository> }) =>
    O.filter(
      learntAround(at),
      ({ folder }) => !O.exists(standing, (one) => Str.length(one.folder) >= Str.length(folder))
    )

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

  /** Whose a repository with these remotes is, those that are folders on this machine too. */
  const ofAddresses = ({
    addresses,
    settings,
    met
  }: { readonly addresses: ReadonlyArray<string> } & Pick<Repository, "settings"> & Pick<Asked, "met">): Found =>
    Effect.map(
      Effect.forEach(
        addresses,
        (address) =>
          O.match(localFolder(address), {
            onNone: () => Effect.succeed(byName({ address, settings })),
            onSome: (at) => ofLocalRemote({ at, met: HashSet.add(met, settings) })
          }),
        { concurrency: 1 }
      ),
      together
    )

  /** Whose a repository is by the remotes it has now. */
  const byRemotes = ({ settings, met }: Repository & Pick<Asked, "met">): Found =>
    HashSet.has(met, settings)
      ? Effect.succeed(nobody)
      : Effect.flatMap(
          Cache.get(remotes, settings),
          O.match({
            onNone: () => Effect.succeed({ owners: [], unread: [settings] }),
            onSome: (addresses) => ofAddresses({ addresses, settings, met })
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
    const learnt = A.findFirst([folder, `${folder}.git`], (one) => MutableHashMap.has(known, one))
    const source = O.firstSomeOf([repository, learnt])
    if (O.isSome(source)) return yield* ofPlace({ at: source.value, met })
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

  /** The addresses of the remotes a repository has now, and the repository that keeps its settings. Both are kept. */
  const lookAt = Effect.fnUntraced(function* (repository: Repository): Effect.fn.Return<
    {
      readonly keeper: Effect.Success<ReturnType<typeof keeperOf>>
      readonly holder: Repository
      readonly told: O.Option<ReadonlyArray<string>>
    },
    never,
    ChildProcessSpawner.ChildProcessSpawner
  > {
    const keeper = yield* keeperOf(repository)
    const holder = yield* holderOf({ repository, keeper })
    const told = yield* Cache.get(remotes, holder.settings)
    yield* keep(
      LearntFolder.make({
        folder: repository.folder,
        remotes: told.pipe(O.toArray, A.flatten),
        keptBy: O.map(keeper, ({ at }) => at),
        isUnread: O.isNone(told)
      })
    )
    return { keeper, holder, told }
  })

  /** Whose a repository is: by its remotes, by the one that keeps its settings, and a client's by the ones around it. */
  const ofRepository = Effect.fnUntraced(function* ({
    met,
    ...repository
  }: Repository & Pick<Asked, "met">): Effect.fn.Return<FolderOwners, never, ChildProcessSpawner.ChildProcessSpawner> {
    if (HashSet.has(met, repository.settings)) return nobody
    const further = HashSet.add(met, repository.settings)
    const before = remotesLearnt(repository.folder)
    const { keeper, holder, told } = yield* lookAt(repository)
    const own = yield* byRemotes({ ...holder, met })
    const isNow = (address: string): boolean => O.exists(told, A.contains(address))
    const earlier = yield* ofAddresses({
      addresses: A.filter(before, (address) => !isNow(address)),
      settings: repository.settings,
      met
    })
    const kept = yield* O.match(keeper, {
      onNone: () => Effect.succeed(nobody),
      onSome: ({ at }) => ofPlace({ at, met: further })
    })
    const outer = path.dirname(repository.folder)
    const around = outer === repository.folder ? nobody : yield* ownersAt({ at: outer, met: further })
    return together([own, kept, clientsOnly(earlier), clientsOnly(around)])
  })

  /** Whose a repository was that is gone: by all its remotes, by the one that kept its settings, and by those around. */
  const ofGone = Effect.fnUntraced(function* ({
    folder,
    met
  }: Pick<Repository, "folder"> & Pick<Asked, "met">): Effect.fn.Return<
    FolderOwners,
    never,
    ChildProcessSpawner.ChildProcessSpawner
  > {
    const settings = path.join(folder, ".git")
    const learnt = MutableHashMap.get(known, folder)
    if (HashSet.has(met, settings) || O.isNone(learnt)) return nobody
    const further = HashSet.add(met, settings)
    const own = yield* ofAddresses({ addresses: learnt.value.remotes, settings, met })
    const kept = yield* O.match(learnt.value.keptBy, {
      onNone: () => Effect.succeed(nobody),
      onSome: (at) => ofPlace({ at, met: further })
    })
    const around = yield* ownersAt({ at: path.dirname(folder), met: further })
    const last = { owners: [], unread: learnt.value.isUnread ? [settings] : [] }
    return together([own, last, kept, clientsOnly(around)])
  })

  /** Whose each repository is that a path stands in. Many paths stand in one. */
  const repositories = yield* Cache.make({
    capacity: Number.POSITIVE_INFINITY,
    lookup: ({ folder, settings }: Repository) => ofRepository({ folder, settings, met: HashSet.empty() })
  })

  /** Whose each repository was that a path stood in and that is gone. */
  const goneOnes = yield* Cache.make({
    capacity: Number.POSITIVE_INFINITY,
    lookup: (folder: string) => ofGone({ folder, met: HashSet.empty() })
  })

  /** Whose a path is as it is written, without following its links. */
  const ownersAt = ({ at, met }: Asked): Found => {
    if (!path.isAbsolute(at) || isShared(at)) return Effect.succeed(nobody)
    const listed = folderOf(at)
    const owners = O.toArray(listedOwner(at))
    /** Whether the listed folder is the repository's own or one inside it. */
    const isWithin = (repository: string): boolean =>
      O.exists(listed, ({ sign }) => Str.split(path.sep)(sign).length >= Str.split(path.sep)(repository).length)
    const isFirst = HashSet.isEmpty(met)
    return Effect.flatMap(around(at), ({ repository, unread }) => {
      const beside = ({ folder, found }: { readonly folder: string; readonly found: Found }): Found =>
        isWithin(folder)
          ? Effect.succeed({ owners, unread: [] })
          : Effect.map(found, (one) => together([{ owners, unread }, one]))
      return pipe(
        goneAround({ at, standing: repository }),
        O.map(({ folder }) =>
          beside({ folder, found: isFirst ? Cache.get(goneOnes, folder) : ofGone({ folder, met }) })
        ),
        O.orElse(() =>
          O.map(repository, (one) =>
            beside({
              folder: one.folder,
              found: isFirst ? Cache.get(repositories, one) : ofRepository({ ...one, met })
            })
          )
        ),
        O.getOrElse(() => Effect.succeed({ owners, unread }))
      )
    })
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
    const gone = goneAround({ at: real, standing: repository })
    if (O.isSome(gone)) return gone.value.remotes
    if (O.isNone(repository)) return []
    yield* lookAt(repository.value)
    // What git told now stands first, and what earlier runs saw follows, so a repository keeps its name.
    return remotesLearnt(repository.value.folder)
  })

  /** Where a path stood that is gone. One that cannot be looked at is not known to be gone. */
  const isStanding = (at: string): Effect.Effect<boolean> => fs.exists(at).pipe(Effect.orElseSucceed(() => true))

  const links = MutableHashMap.fromIterable(A.map(input.learnt.links, (one) => [`${one.at}\n${one.to}`, one] as const))
  /** Keep a link that leads out of its repository. The many inside one, as installed packages have, lead nowhere new. */
  const keepLink = (one: LearntLink): Effect.Effect<void> =>
    Effect.map(around(path.dirname(one.at)), ({ repository }) =>
      O.exists(repository, ({ folder }) => Str.startsWith(`${folder}/`)(one.to))
        ? undefined
        : MutableHashMap.set(links, `${one.at}\n${one.to}`, one)
    )

  const plainBefore = HashMap.fromIterable(
    A.map(input.learnt.plain, ({ folder, isPlain }) => [folder, isPlain] as const)
  )
  const wasPlain = (folder: string): boolean => plainBefore.pipe(HashMap.get(folder), O.contains(true))
  const plainNow = MutableHashSet.empty<string>()
  const ownedNow = MutableHashSet.empty<string>()
  /** Whether it is a folder that can be looked into. A shut one may hide a repository. */
  const isOpenFolder = (at: string): Effect.Effect<boolean> =>
    isFolder(at).pipe(
      Effect.tap(() => fs.exists(path.join(at, ".git"))),
      Effect.orElseSucceed(() => false)
    )
  /**
   * The folders that a path can say something of: itself or the one it stands in, and both where it cannot be looked at
   * or where that one is gone with it.
   */
  const foldersAt = (real: string): Effect.Effect<ReadonlyArray<string>> =>
    fs.stat(real).pipe(
      Effect.map(({ type }) => [type === "Directory" ? real : path.dirname(real)]),
      Effect.catchReason("PlatformError", "NotFound", () =>
        Effect.map(isStanding(path.dirname(real)), (isThere) => (isThere ? [real] : [real, path.dirname(real)]))
      ),
      Effect.orElseSucceed(() => [real, path.dirname(real)])
    )
  /** Note that a path is somebody's, or that nobody could be told. Its folder is then no longer a plain one. */
  const noteOwned = (real: string): Effect.Effect<void> =>
    Effect.map(foldersAt(real), (folders) =>
      A.forEach(folders, (folder) => {
        MutableHashSet.add(ownedNow, folder)
      })
    )
  /** Note the folder of a path that is nobody's, where it stands and can be looked into. */
  const notePlain = Effect.fnUntraced(function* (real: string): Effect.fn.Return<void> {
    const inside = (yield* isFolder(real).pipe(Effect.orElseSucceed(() => false))) ? real : path.dirname(real)
    if (yield* isOpenFolder(inside)) MutableHashSet.add(plainNow, inside)
  })
  const plainOnes = (): ReadonlyArray<PlainFolder> =>
    A.map(A.dedupe([...HashMap.keys(plainBefore), ...plainNow]), (folder) =>
      PlainFolder.make({
        folder,
        isPlain: !plainBefore.pipe(HashMap.get(folder), O.contains(false)) && !MutableHashSet.has(ownedNow, folder)
      })
    )
  const everything = Effect.sync((): LearntPlaces => ({
    folders: pipe(
      A.fromIterable(known),
      A.map(([, one]) => one)
    ),
    links: pipe(
      A.fromIterable(links),
      A.map(([, one]) => one)
    ),
    plain: plainOnes()
  }))
  const nearestStanding = (at: string): Effect.Effect<string> => {
    const parent = path.dirname(at)
    return parent === at
      ? Effect.succeed(at)
      : Effect.flatMap(isStanding(parent), (isThere) => (isThere ? Effect.succeed(parent) : nearestStanding(parent)))
  }
  /** The nearest repository around a place, one that is gone too. */
  const repositoryOf = (at: string): Effect.Effect<O.Option<string>> =>
    Effect.map(around(at), ({ repository }) =>
      O.map(
        O.firstSomeOf<{ readonly folder: string }>([goneAround({ at, standing: repository }), repository]),
        ({ folder }) => folder
      )
    )
  /** Where a path stood that is gone, unless an earlier run saw that its folder was nobody's. */
  const goneOf = Effect.fnUntraced(function* (real: string): Effect.fn.Return<O.Option<GoneFolder>> {
    if (wasPlain(real) || (yield* isStanding(real))) return O.none()
    const standing = yield* nearestStanding(real)
    const parent = path.dirname(real)
    return O.some({ around: standing, isFolderGone: standing !== parent && !wasPlain(parent) })
  })
  /** Note the folder of a path that is nobody's, and say where the path stood if it is gone. */
  const goneIfPlain = (real: string) => Effect.andThen(notePlain(real), goneOf(real))
  const ownersOf: FolderReader["ownersOf"] = Effect.fnUntraced(function* (at): Effect.fn.Return<
    PathOwners,
    never,
    ChildProcessSpawner.ChildProcessSpawner
  > {
    const { owners, unread } = yield* ofPlace({ at, met: HashSet.empty() })
    if (!path.isAbsolute(at) || isShared(at)) return { owners, unread, gone: O.none(), repositories: [] }
    const { places, real, links: followed } = yield* leadsOf(at)
    yield* Effect.forEach(followed, keepLink, { concurrency: 1, discard: true })
    const inside = yield* Effect.forEach(places, repositoryOf, { concurrency: 1 }).pipe(
      Effect.map(flow(A.getSomes, A.dedupe))
    )
    const repositories = A.filter(inside, (folder) => A.isReadonlyArrayNonEmpty(remotesLearnt(folder)))
    if (A.some(places, isShared)) return { owners, unread, gone: O.none(), repositories }
    const isPlain = A.isReadonlyArrayEmpty(owners) && A.isReadonlyArrayEmpty(unread) && A.isReadonlyArrayEmpty(inside)
    const gone = yield* isPlain ? goneIfPlain(real) : Effect.as(noteOwned(real), O.none())
    return { owners, unread, gone, repositories }
  })

  return { ownersOf, remotesOf, learnt: everything }
})
