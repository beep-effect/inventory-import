/**
 * Whose a folder or a file on this machine is: by the list of owners, by the remotes of the repository it is in, and by
 * what a link leads to.
 *
 * **Details**
 *
 * It only reads. The one thing not to break: a repository that may be a client's and cannot be read is named as unread,
 * never taken for one without remotes. One that is gone keeps what earlier runs learnt of it.
 *
 * What a run remembers may add a client's sign or a doubt. It never makes a place the person's own, and it never takes
 * away a doubt from something that no run judged while it stood. So only a link of today can lead to a folder of the
 * person's, and one that an earlier run saw adds what a client or a doubt says of where it led.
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
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { ListedOwner, Owner, OwnerList } from "@beep/agent-record-model/Owner"

import { ViewStopped } from "./AgentRecordTool.errors.ts"
import type { Learnt } from "./Learnt.schema.ts"
import { LearntFolder, LearntLink } from "./Learnt.schema.ts"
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

/**
 * The folder that a remote's address names on this machine. Git takes an address with a colon first for another host.
 *
 * @category getters
 */
export const localFolder = (address: string): O.Option<string> =>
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

/**
 * The addresses of a repository's remotes, those of `origin` first, or none when git could not read it. That stays a
 * doubt for good, so it has to be git's own answer: where git did not start or was stopped, the whole run stops.
 */
const readRemotes = ({ folder, settings }: Repository) =>
  runOutcomeReader({
    program: "git",
    // A folder that cannot be entered would look like a git that did not start.
    cwd: "/",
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
    Effect.map((addresses: ReadonlyArray<string>) => O.some(addresses)),
    Effect.catchTags({
      TransferStopped: () => Effect.succeed(O.none<ReadonlyArray<string>>()),
      PlatformError: ({ message }) =>
        ViewStopped.make({ reason: `Git gave no answer about ${folder}, so nothing is kept. Run it again. ${message}` })
    })
  )

const nobody: FolderOwners = { owners: [], unread: [], once: [], behind: [] }
/** Whose something is where nothing of it could be read. */
const unreadAt = (places: ReadonlyArray<string>): FolderOwners => ({ ...nobody, unread: places })
/** The same answer with the owners that pass alone. What could not be read stays, and what a private line hides. */
const onlyOwners =
  (isKept: (owner: Owner) => boolean) =>
  ({ owners, unread, behind }: FolderOwners): FolderOwners => ({
    owners: A.filter(owners, isKept),
    unread,
    once: [],
    behind
  })
/** What a repository says of another one inside it: that it is a client's, also where a private line hides that. */
const clientsOnly = onlyOwners(Owner.guards.Client)
const notMine = onlyOwners((owner) => !Owner.guards.Mine(owner))
/**
 * What an earlier run alone says of a place: whose it is, unless it is the person's own. That it was private settles
 * nothing for a session that no run read while it stood, so that is told apart too.
 */
const othersOnly = (found: FolderOwners): FolderOwners => ({
  ...onlyOwners((owner) => !Owner.guards.Mine(owner))(found),
  once: A.filter(found.owners, Owner.guards.Private)
})
/** The clients of a place that a line hides, because it calls the place private. */
const clientsBehind = ({ owners }: Pick<FolderOwners, "owners">): FolderOwners => ({
  ...nobody,
  behind: A.filter(owners, Owner.guards.Client)
})
const together = (several: ReadonlyArray<FolderOwners>): FolderOwners => ({
  owners: A.dedupe(A.flatMap(several, ({ owners }) => owners)),
  unread: A.dedupe(A.flatMap(several, ({ unread }) => unread)),
  once: A.dedupe(A.flatMap(several, ({ once }) => once)),
  behind: A.dedupe(A.flatMap(several, ({ behind }) => behind))
})
/**
 * What a place on the way of a link says of a path that ends elsewhere. That the link stands in a folder of the person's
 * does not make the folder theirs that it leads to.
 */
const onTheWay = (found: FolderOwners): FolderOwners => {
  const isAnothers = (owner: Owner): boolean => !Owner.guards.Mine(owner)
  return { ...found, owners: A.filter(found.owners, isAnothers), once: A.filter(found.once, isAnothers) }
}
/** What only the memory of a repository says that is gone. That it was the person's or private is set apart. */
const byMemory = (found: FolderOwners): FolderOwners => ({
  ...othersOnly(found),
  once: A.dedupe([...found.once, ...A.filter(found.owners, (owner) => !Owner.guards.Client(owner))])
})

/** Whether an error leaves open what is there. A path through a file, or one too long to be any, leads to nothing. */
const hidesPlace = ({ reason }: PlatformError.PlatformError): boolean =>
  Match.value(reason).pipe(
    Match.tag("NotFound", "BadArgument", "BadResource", () => false),
    Match.orElse(({ cause }) => !(P.hasProperty(cause, "code") && cause.code === "ENAMETOOLONG"))
  )

/** Whether an error says that a folder is shut to this account. */
const isShutBy = ({ reason }: PlatformError.PlatformError): boolean =>
  Match.value(reason).pipe(
    Match.tag("PermissionDenied", () => true),
    Match.orElse(() => false)
  )

/** A repository that a path is in, as it stands or as an earlier run learnt of it. */
type Inside = Pick<LearntFolder, "folder" | "remotes" | "wasNameless"> & { readonly isGone: boolean }

/** What the repositories say of a path that is in them. */
const inRepositories = (inside: ReadonlyArray<Inside>) => ({
  repositories: A.dedupe(
    A.map(
      A.filter(inside, ({ remotes }) => A.isReadonlyArrayNonEmpty(remotes)),
      ({ folder }) => folder
    )
  ),
  within: A.dedupe(A.map(inside, ({ folder }) => folder)),
  nameless: A.dedupe(
    A.map(
      A.filter(inside, ({ remotes, wasNameless }) => wasNameless || A.isReadonlyArrayEmpty(remotes)),
      ({ folder }) => folder
    )
  ),
  remotes: A.dedupe(A.flatMap(inside, ({ remotes }) => remotes)),
  isInStanding: A.isReadonlyArrayNonEmpty(inside) && A.every(inside, ({ isGone }) => !isGone)
})

/** Whether what was found of a place holds, gone or not: a client's it is, or it could not be read. */
const isToldAnyway = ({ owners, unread }: FolderOwners): boolean =>
  A.some(owners, Owner.guards.Client) || A.isReadonlyArrayNonEmpty(unread)

/** One listed folder and whose it is. */
interface ListedPlace {
  readonly owner: Owner
  readonly folder: string
}

/** The folders that a listed one leads to: by the links of today, and by those alone that an earlier run saw. */
interface Ends {
  readonly now: ReadonlyArray<string>
  readonly once: ReadonlyArray<string>
  /** Whether the links of earlier runs lead to more places than these. */
  readonly isCut: boolean
}

/** Where a path leads: every place on the way of its links, the last of them, and the links themselves. */
interface Leads {
  /** The path itself, and every place that the links of today lead to. */
  readonly places: ReadonlyArray<string>
  /** Where it ends by the links of today. */
  readonly real: string
  /** The places that only a link which an earlier run saw leads to. They are never the person's by it. */
  readonly once: ReadonlyArray<string>
  /** Where the path ended by such links. */
  readonly onceEnds: ReadonlyArray<string>
  readonly links: ReadonlyArray<LearntLink>
  /** Whether such links lead to more places than are followed, so that an owner can be missing. */
  readonly isCut: boolean
}

/** Where a path leads by the links of today alone, and where a link that an earlier run saw leads away from that way. */
interface Walk extends Pick<Leads, "places" | "real" | "links"> {
  /** Each such link by where it stood, with the path that it makes of this one. */
  readonly turns: ReadonlyArray<LearntLink>
}

const uniqueLinks = (links: ReadonlyArray<LearntLink>): ReadonlyArray<LearntLink> =>
  A.dedupeWith(links, (one, other) => one.at === other.at && one.to === other.to)

/** How many places the links of earlier runs are followed to from one path. */
const mostReached = 200

/**
 * Make the reader of where a path leads as its links are followed, as far as it exists. A link that an earlier run saw is
 * followed too when it is removed or leads elsewhere now, because the threads that used it opened what it led to then.
 * What only such a link leads to is told apart from what the links of today do.
 *
 * What is kept from one question to the next depends on the path alone, so the order of the questions changes no answer.
 */
const makeLeadsOf = Effect.fnUntraced(function* (
  learnt: ReadonlyArray<LearntLink>
): Effect.fn.Return<(at: string) => Effect.Effect<Leads>, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const before = HashMap.fromIterable(R.toEntries(A.groupBy(learnt, ({ at }) => at)))

  const walks = MutableHashMap.empty<string, Walk>()
  const walkOf = ({ at, links }: { readonly at: string; readonly links: number }): Effect.Effect<Walk> => {
    const parent = path.dirname(at)
    if (parent === at || links === 0) return Effect.succeed({ places: [at], real: at, links: [], turns: [] })
    const key = `${links}\n${at}`
    const walk = walkOf({ at: parent, links }).pipe(
      Effect.flatMap(
        Effect.fnUntraced(function* (folder): Effect.fn.Return<Walk> {
          const inside = (one: string) => path.join(one, path.basename(at))
          const here = inside(folder.real)
          const now = yield* fs.readLink(here).pipe(
            Effect.map((to) => path.resolve(folder.real, to)),
            Effect.option
          )
          const remembered = pipe(
            HashMap.get(before, here),
            O.toArray,
            A.flatten,
            A.filter(({ to }) => !O.contains(now, to))
          )
          const further = yield* pipe(
            O.toArray(now),
            Effect.forEach((to) => walkOf({ at: to, links: links - 1 }), { concurrency: 1 })
          )
          return {
            places: A.dedupe([...A.map(folder.places, inside), ...A.flatMap(further, ({ places }) => places)]),
            real: pipe(
              further,
              A.map(({ real }) => real),
              A.head,
              O.getOrElse(() => here)
            ),
            links: uniqueLinks([
              ...folder.links,
              ...now.pipe(
                O.toArray,
                A.map((to) => LearntLink.make({ at: here, to }))
              ),
              ...remembered,
              ...A.flatMap(further, (one) => one.links)
            ]),
            turns: uniqueLinks([
              ...A.map(folder.turns, (one) => LearntLink.make({ at: one.at, to: inside(one.to) })),
              ...remembered,
              ...A.flatMap(further, ({ turns }) => turns)
            ])
          }
        })
      ),
      Effect.tap((found) => Effect.sync(() => MutableHashMap.set(walks, key, found)))
    )
    return MutableHashMap.get(walks, key).pipe(O.match({ onSome: Effect.succeed, onNone: () => walk }))
  }

  const startOf = (at: string) => walkOf({ at, links: 40 })
  interface Way extends Pick<Leads, "isCut"> {
    readonly walks: ReadonlyArray<Walk>
  }
  /** Every walk that the links of earlier runs lead to from the last ones, the shortest ways first and each path once. */
  const walksFrom = Effect.fnUntraced(function* ({
    done,
    last,
    seen
  }: {
    readonly done: ReadonlyArray<Walk>
    readonly last: ReadonlyArray<Walk>
    readonly seen: HashSet.HashSet<string>
  }): Effect.fn.Return<Way> {
    const walks = [...done, ...last]
    const led = HashSet.fromIterable(A.flatMap(last, ({ turns }) => A.map(turns, ({ to }) => to)))
    const fresh = HashSet.difference(led, seen)
    if (HashSet.isEmpty(fresh)) return { walks, isCut: false }
    if (HashSet.size(seen) + HashSet.size(fresh) > mostReached) return { walks, isCut: true }
    const further = yield* Effect.forEach(fresh, startOf, { concurrency: 1 })
    return yield* walksFrom({ done: walks, last: further, seen: HashSet.union(seen, fresh) })
  })

  const known = MutableHashMap.empty<string, Leads>()
  const follow = Effect.fnUntraced(function* (at: string): Effect.fn.Return<Leads> {
    const first = yield* startOf(at)
    const { walks: found, isCut } = yield* walksFrom({ done: [], last: [first], seen: HashSet.make(at) })
    const earlier = A.drop(found, 1)
    const leads = {
      places: first.places,
      real: first.real,
      once: A.difference(A.dedupe(A.flatMap(earlier, ({ places }) => places)), first.places),
      onceEnds: A.dedupe(A.map(earlier, ({ real }) => real)),
      links: uniqueLinks(A.flatMap(found, ({ links }) => links)),
      isCut
    }
    MutableHashMap.set(known, at, leads)
    return leads
  })
  return (at) => MutableHashMap.get(known, at).pipe(O.match({ onSome: Effect.succeed, onNone: () => follow(at) }))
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
 * lists a folder twice is. Where a client's link led that an earlier run saw is the client's still when the link is
 * removed. Where the person's own led is theirs no longer. The list is refused too where such links lead from a folder of
 * another owner to more places than are followed, because one of them would then count as the person's.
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
      Effect.map(({ real, onceEnds, isCut }): Ends => ({ now: [real], once: onceEnds, isCut }))
    )
  /** The folders that a star stands for and that are links. The name around it can be a link too. */
  const starred = Effect.fnUntraced(function* (folder: string): Effect.fn.Return<Ends> {
    const around = path.dirname(folder)
    const beginning = Str.replace(/\*$/, "")(path.basename(folder))
    const owner = O.map(ofPath(folder), Owner.storeName)
    const names = yield* fs.readDirectory(around).pipe(Effect.orElseSucceed(() => A.empty<string>()))
    const ends = yield* endsOf(around)
    const places = [...ends.now, ...ends.once]
    const removed = A.map(
      A.filter(input.links, ({ at }) => A.contains(places, path.dirname(at))),
      ({ at }) => path.basename(at)
    )
    const members = yield* Effect.forEach(
      A.filter(A.filter(A.dedupe([...names, ...removed]), Str.startsWith(beginning)), (name) =>
        // One that is listed for another owner is theirs.
        Eq.equals(ofPath(path.join(around, name)).pipe(O.map(Owner.storeName)), owner)
      ),
      (name) => endsOf(path.join(around, name)),
      { concurrency: 1 }
    )
    const stars = A.map((one: string) => path.join(one, path.basename(folder)))
    // One that is no link ends in its own place, which the star stands for.
    const linked = (ends: ReadonlyArray<string>) => A.filter(ends, (to) => !A.contains(places, path.dirname(to)))
    return {
      now: [...stars(ends.now), ...linked(A.flatMap(members, ({ now }) => now))],
      once: [...stars(ends.once), ...linked(A.flatMap(members, ({ once }) => once))],
      isCut: ends.isCut || A.some(members, ({ isCut }) => isCut)
    }
  })
  const realFolders = (folder: string) => (Str.endsWith("*")(folder) ? starred(folder) : endsOf(folder))
  const listed = A.flatMap(list.listed, ({ owner, folders }) => A.map(folders, (folder) => ({ owner, folder })))
  const isNew = ({ owner, folder }: ListedPlace): boolean =>
    Owner.guards.Client(owner)
      ? !A.some(listed, (one) => one.folder === folder) && !O.exists(ofPath(folder), Owner.guards.Client)
      : O.isNone(ofPath(folder))
  /** The folders that a listed one leads to. What a remembered link leads to is never the person's own by it. */
  const realsOf = Effect.fnUntraced(function* ({
    owner,
    folder
  }: ListedPlace): Effect.fn.Return<ReadonlyArray<ListedPlace>, ViewStopped> {
    const { now, once, isCut } = yield* realFolders(folder)
    const isMine = Owner.guards.Mine(owner)
    if (isCut && !isMine)
      return yield* ViewStopped.make({
        reason: `The links that earlier runs saw lead from ${folder} to more than ${mostReached} places, so a place of its owner can be missed. In the list of owners, put the folders it leads to, now and earlier, in its place.`
      })
    return A.map([...now, ...(isMine ? [] : once)], (real) => ({ owner, folder: real }))
  })
  const reals = yield* Effect.forEach(listed, realsOf, { concurrency: 1 })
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
      // A shared tool says nothing of an owner, so a remembered link to one would take a doubt away.
      sharedTools: A.dedupe([...list.sharedTools, ...A.flatMap(tools, ({ now }) => now)]),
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
export type LearntPlaces = Pick<Learnt, "folders" | "links">

/**
 * What can be told of a folder that a thread ran in or opened a file of
 *
 * @category models
 */
export interface FolderReader {
  /** Whose the folder is, and whether it is gone with nothing known of it. */
  readonly ownersOf: (at: string) => Effect.Effect<PathOwners, ViewStopped, ChildProcessSpawner.ChildProcessSpawner>
  /** The addresses of the remotes of the repository it stands in, those of `origin` first. */
  readonly remotesOf: (
    at: string
  ) => Effect.Effect<ReadonlyArray<string>, ViewStopped, ChildProcessSpawner.ChildProcessSpawner>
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
 * by an earlier one only when it was a client's. One that could not be read before it was deleted stays unread, and so
 * does a folder of the person's that was shut, because it can have hidden a repository. The list of owners lifts that:
 * it decides alone for a folder that it names itself.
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
  const linesOn = OwnerList.foldersOf(input.list)
  /** Whose the list alone says that a place is, by its deepest line, and the clients of the lines around a private one. */
  const listedAt = (at: string): FolderOwners => {
    const owners = O.toArray(listedOwner(at))
    const isPrivate = A.some(owners, Owner.guards.Private)
    return { ...clientsBehind({ owners: isPrivate ? A.map(linesOn(at), ({ owner }) => owner) : [] }), owners }
  }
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

  /** Whether something of a repository is there. A link to nowhere is too, and git then says whether it can be read. */
  const isThere = (at: string): Effect.Effect<boolean, PlatformError.PlatformError> =>
    fs.readLink(at).pipe(
      Effect.as(true),
      Effect.catch(() => fs.exists(at))
    )

  /** The repository whose folder this is, if it is one. */
  const repositoryAt = Effect.fnUntraced(function* (
    folder: string
  ): Effect.fn.Return<O.Option<Repository>, PlatformError.PlatformError> {
    // Most of the paths that a text seems to name are files or nothing at all.
    if (!(yield* isFolder(folder))) return O.none()
    const settings = path.join(folder, ".git")
    if (yield* isThere(settings)) return O.some({ folder, settings })
    // The settings of a repository look like a bare one, and they are the repository's around them.
    if (path.basename(folder) === ".git") return O.none()
    const isBare = yield* Effect.forEach(["HEAD", "objects", "refs"], (name) => isThere(path.join(folder, name)), {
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
      // repository counts as that repository's, as the data folder of a local database does. A disk that gives no answer
      // hides one anywhere.
      Effect.catch((error) =>
        Effect.flatMap(further, (outer) => {
          const isShut = isShutBy(error)
          const isAsked = isShut ? Str.startsWith(`${input.home}/`)(at) : hidesPlace(error)
          const isNamed = isAsked && O.isNone(outer.repository) && A.isReadonlyArrayEmpty(outer.unread)
          return isNamed
            ? Effect.as(keepShut(at), { repository: outer.repository, unread: [at] })
            : Effect.succeed(outer)
        })
      ),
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

  /** What earlier runs learnt. Whose a place is rests on this alone, so what this run learns changes no answer of it. */
  const before = HashMap.fromIterable(A.map(input.learnt.folders, (one) => [one.folder, one] as const))
  /** The same with what this run learns, for the next one. */
  const known = MutableHashMap.fromIterable(before)
  const keep = (now: LearntFolder): Effect.Effect<void> =>
    Effect.sync(() =>
      MutableHashMap.set(known, now.folder, LearntFolder.after(MutableHashMap.get(known, now.folder))(now))
    )
  /** Keep that a folder was shut, so that what it can have hidden stays in doubt once it is gone. */
  const keepShut = (folder: string): Effect.Effect<void> =>
    keep(LearntFolder.make({ folder, remotes: [], keptBy: [], isUnread: true, wasNameless: false }))
  /** The nearest repository around a path that earlier runs saw. A folder that is shut today is passed over. */
  const learntAround = ({ at, unread }: Pick<Asked, "at"> & Pick<Around, "unread">): O.Option<LearntFolder> => {
    const parent = path.dirname(at)
    const here = before.pipe(
      HashMap.get(at),
      O.filter(({ folder }) => !A.contains(unread, folder))
    )
    return O.isSome(here) || parent === at ? here : learntAround({ at: parent, unread })
  }
  /** The repository that a path stood in, where it is gone and only one further out, or none, still stands. */
  const goneAround = ({ at, found }: Pick<Asked, "at"> & { readonly found: Around }) =>
    O.filter(
      learntAround({ at, unread: found.unread }),
      ({ folder }) => !O.exists(found.repository, (one) => Str.length(one.folder) >= Str.length(folder))
    )

  interface Asked {
    readonly at: string
    /** The repositories whose remotes led here. */
    readonly met: HashSet.HashSet<string>
  }
  type Found = Effect.Effect<FolderOwners, ViewStopped, ChildProcessSpawner.ChildProcessSpawner>

  /** Whose a remote on another host is. One that only its host tells from a client's may be theirs, by an SSH alias. */
  const byName = ({ address, settings }: { readonly address: string } & Pick<Repository, "settings">): FolderOwners => {
    const name = remoteName(address)
    const owners = name.pipe(O.flatMap(ofRemote), O.toArray)
    const unread = A.isReadonlyArrayEmpty(owners) && O.exists(name, isNamesake) ? [settings] : []
    return { ...nobody, owners, unread }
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
            onNone: () => Effect.succeed(unreadAt([settings])),
            onSome: (addresses) => ofAddresses({ addresses, settings, met })
          })
        )

  /** Whether the list names this very folder, or one inside it that a path is in. */
  const isNamedBy =
    (folder: string) =>
    ({ sign }: { readonly sign: string }): boolean =>
      Str.split(path.sep)(sign).length >= Str.split(path.sep)(folder).length
  /** Whether the list says whose it is. That a place is private does not say what could not be read of it. */
  const isSomebodys = (owner: Owner): boolean => !Owner.guards.Private(owner)
  const isListedItself = (at: string): boolean =>
    O.exists(folderOf(at), isNamedBy(at)) && O.exists(listedOwner(at), isSomebodys)

  /**
   * Where a repository stands or once stood that another one was cloned from, and the doubt where that cannot be seen. Git
   * finds it without its `.git` too.
   */
  const sourceAt = Effect.fnUntraced(function* (
    folder: string
  ): Effect.fn.Return<{ readonly source: O.Option<string>; readonly hidden: FolderOwners }> {
    const names = [folder, `${folder}.git`]
    const looked = yield* Effect.forEach(names, (one) => Effect.option(repositoryAt(one)), { concurrency: 1 })
    const standing = A.map(A.getSomes(A.getSomes(looked)), (one) => one.folder)
    // One that cannot be looked at can be anybody's, wherever it lies. Only the list says whose, where it names it.
    const isHidden = A.some(looked, O.isNone) && !A.some(names, isListedItself)
    return {
      source: O.orElse(A.head(standing), () => A.findFirst(names, (one) => HashMap.has(before, one))),
      hidden: unreadAt(isHidden ? [folder] : [])
    }
  })

  /** Whose a repository on this machine is that another one was cloned from. */
  const ofLocalRemote = Effect.fnUntraced(function* ({
    at,
    met
  }: Asked): Effect.fn.Return<FolderOwners, ViewStopped, ChildProcessSpawner.ChildProcessSpawner> {
    const folder = Str.replace(/\/\.git\/*$/, "")(at)
    const { source, hidden } = yield* sourceAt(folder)
    if (O.isSome(source)) return together([yield* ofPlace({ at: source.value, met }), hidden])
    const { places, real, once, isCut } = yield* leadsOf(folder)
    const { owners, behind } = together([
      ...A.map(places, (one) => (one === real ? listedAt(one) : onTheWay(listedAt(one)))),
      ...A.map(once, (one) => othersOnly(listedAt(one)))
    ])
    const isKnown = isShared(folder) || A.some(owners, isSomebodys)
    return { ...nobody, owners, behind, unread: isKnown && !isCut ? hidden.unread : [folder] }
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
  }): Effect.fn.Return<Repository, ViewStopped, ChildProcessSpawner.ChildProcessSpawner> {
    if (O.isNone(keeper) || !keeper.value.isWorktrees) return repository
    const told = yield* Cache.get(remotes, repository.settings)
    if (O.isSome(told)) return repository
    const kept = yield* repositoryAt(keeper.value.at).pipe(Effect.orElseSucceed(() => O.none<Repository>()))
    return O.getOrElse(kept, () => repository)
  })

  /** The addresses of the remotes a repository has now, and the repository that keeps its settings. Both are kept. */
  const lookOnce = Effect.fnUntraced(function* (repository: Repository): Effect.fn.Return<
    {
      readonly keeper: Effect.Success<ReturnType<typeof keeperOf>>
      readonly holder: Repository
      readonly told: O.Option<ReadonlyArray<string>>
      readonly learnt: LearntFolder
    },
    ViewStopped,
    ChildProcessSpawner.ChildProcessSpawner
  > {
    const keeper = yield* keeperOf(repository)
    const holder = yield* holderOf({ repository, keeper })
    const told = yield* Cache.get(remotes, holder.settings)
    const now = LearntFolder.make({
      folder: repository.folder,
      remotes: told.pipe(O.toArray, A.flatten),
      keptBy: keeper.pipe(
        O.map(({ at }) => at),
        O.toArray
      ),
      isUnread: O.isNone(told),
      wasNameless: O.exists(told, A.isReadonlyArrayEmpty)
    })
    yield* keep(now)
    const seenBefore = HashMap.get(before, repository.folder)
    const learnt = LearntFolder.after(seenBefore)(now)
    return { keeper, holder, told, learnt }
  })
  const lookedAt = yield* Cache.make({ capacity: Number.POSITIVE_INFINITY, lookup: lookOnce })
  const lookAt = ({ folder, settings }: Repository) => Cache.get(lookedAt, { folder, settings })

  /** Whose the repositories are that kept the settings of another one. */
  const ofKeepers = ({ keepers, met }: { readonly keepers: ReadonlyArray<string> } & Pick<Asked, "met">): Found =>
    Effect.map(
      Effect.forEach(keepers, (at) => ofPlace({ at, met }), { concurrency: 1 }),
      together
    )

  /** Whose a repository is: by its remotes, by the one that keeps its settings, and a client's by the ones around it. */
  const ofRepository = Effect.fnUntraced(function* ({
    met,
    ...repository
  }: Repository & Pick<Asked, "met">): Effect.fn.Return<
    FolderOwners,
    ViewStopped,
    ChildProcessSpawner.ChildProcessSpawner
  > {
    if (HashSet.has(met, repository.settings)) return nobody
    const further = HashSet.add(met, repository.settings)
    const learnt = before.pipe(HashMap.get(repository.folder), O.toArray)
    const { keeper, holder, told } = yield* lookAt(repository)
    const own = yield* byRemotes({ ...holder, met })
    const isNow = (address: string): boolean => O.exists(told, A.contains(address))
    const earlier = yield* ofAddresses({
      addresses: A.filter(
        A.flatMap(learnt, (one) => one.remotes),
        (address) => !isNow(address)
      ),
      settings: repository.settings,
      met
    })
    const kept = yield* O.match(keeper, {
      onNone: () => Effect.succeed(nobody),
      onSome: ({ at }) => ofPlace({ at, met: further })
    })
    const isKeeperNow = (at: string): boolean => O.exists(keeper, (one) => one.at === at)
    const keptBefore = yield* ofKeepers({
      keepers: A.filter(
        A.flatMap(learnt, ({ keptBy }) => keptBy),
        (at) => !isKeeperNow(at)
      ),
      met: further
    })
    const outer = path.dirname(repository.folder)
    const around = outer === repository.folder ? nobody : yield* ownersAt({ at: outer, met: further })
    return together([own, kept, othersOnly(earlier), othersOnly(keptBefore), clientsOnly(around)])
  })

  /**
   * Whose a repository was that is gone: by all its remotes, by the one that kept its settings, and by those around. That
   * it was the person's is told apart, because another one can have stood there since. What is there now belongs to the
   * repository around it, so that one tells of it what is private too.
   */
  const ofGone = Effect.fnUntraced(function* ({
    folder,
    met
  }: Pick<Repository, "folder"> & Pick<Asked, "met">): Effect.fn.Return<
    FolderOwners,
    ViewStopped,
    ChildProcessSpawner.ChildProcessSpawner
  > {
    const settings = path.join(folder, ".git")
    const learnt = HashMap.get(before, folder)
    if (HashSet.has(met, settings) || O.isNone(learnt)) return nobody
    const further = HashSet.add(met, settings)
    const own = yield* ofAddresses({ addresses: learnt.value.remotes, settings, met })
    const kept = yield* ofKeepers({ keepers: learnt.value.keptBy, met: further })
    const around = yield* ownersAt({ at: path.dirname(folder), met: further })
    const last = unreadAt(learnt.value.isUnread ? [settings] : [])
    return together([byMemory(own), last, byMemory(kept), notMine(around)])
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
    const byLine = listedAt(at)
    const { owners } = byLine
    /** Whether the listed folder is the repository's own or one inside it. */
    const isWithin = (repository: string): boolean => O.exists(listed, isNamedBy(repository))
    const isFirst = HashSet.isEmpty(met)
    return Effect.flatMap(around(at), (nearest) => {
      const { repository } = nearest
      // That a place is private does not say what could not be read of it.
      const isPrivate = A.some(owners, Owner.guards.Private)
      // Where the list names the very place, nothing between can hide whose it is.
      const unread = !isPrivate && O.exists(listed, ({ sign }) => sign === at) ? [] : nearest.unread
      const beside = ({ folder, found }: { readonly folder: string; readonly found: Found }): Found =>
        Effect.map(found, (one) => {
          if (!isWithin(folder)) return together([{ ...byLine, unread }, one])
          // What lies behind a repository that the list gives to somebody changes nothing today, and is learnt for a day
          // without its line. A line that only calls it private does not say that no client owns it.
          return isPrivate
            ? together([{ ...byLine, unread }, { ...one, owners: [], once: [] }, clientsBehind(one)])
            : byLine
        })
      return pipe(
        goneAround({ at, found: nearest }),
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
        O.getOrElse(() => Effect.succeed({ ...byLine, unread }))
      )
    })
  }

  /** Whose a path is, as it is written and where its links lead. Only where it ends now says that it is the person's. */
  const ofPlace = ({ at, met }: Asked): Found => {
    const foundAt = (places: ReadonlyArray<string>) =>
      Effect.forEach(places, (one) => ownersAt({ at: one, met }), { concurrency: 1 })
    return !path.isAbsolute(at) || isShared(at)
      ? Effect.succeed(nobody)
      : Effect.flatMap(leadsOf(at), ({ places, real, once, isCut }) =>
          Effect.zipWith(foundAt(places), foundAt(once), (now, earlier) =>
            together([
              ...A.zipWith(now, places, (found, one) => (one === real ? found : onTheWay(found))),
              ...A.map(earlier, othersOnly),
              unreadAt(isCut ? [at] : [])
            ])
          )
        )
  }

  /**
   * The nearest repository around a place, one that is gone too, with the addresses of its remotes. What git tells now
   * stands first, and what earlier runs saw follows, so a repository keeps its name.
   */
  const repositoryOf = Effect.fnUntraced(function* (
    at: string
  ): Effect.fn.Return<O.Option<Inside>, ViewStopped, ChildProcessSpawner.ChildProcessSpawner> {
    const found = yield* around(at)
    const gone = goneAround({ at, found })
    if (O.isSome(gone) || O.isNone(found.repository)) return O.map(gone, (one) => Struct.assign(one, { isGone: true }))
    const { learnt } = yield* lookAt(found.repository.value)
    return O.some(Struct.assign(learnt, { isGone: false }))
  })

  /** The repositories around a place: each that is gone, from the nearest outwards, and the first that still stands. */
  const repositoriesOf = (
    at: string
  ): Effect.Effect<ReadonlyArray<Inside>, ViewStopped, ChildProcessSpawner.ChildProcessSpawner> =>
    Effect.flatMap(
      repositoryOf(at),
      O.match({
        onNone: () => Effect.succeed([]),
        onSome: (one) => {
          const outer = path.dirname(one.folder)
          return !one.isGone || outer === one.folder
            ? Effect.succeed([one])
            : Effect.map(repositoriesOf(outer), (further) => [one, ...further])
        }
      })
    )

  /** The addresses of the remotes that a path's repository has, a linked worktree's from the one that keeps it. */
  const remotesOf: FolderReader["remotesOf"] = Effect.fnUntraced(function* (at): Effect.fn.Return<
    ReadonlyArray<string>,
    ViewStopped,
    ChildProcessSpawner.ChildProcessSpawner
  > {
    if (!path.isAbsolute(at)) return []
    const { real } = yield* leadsOf(at)
    const repository = yield* repositoryOf(real)
    return A.flatMap(O.toArray(repository), (one) => one.remotes)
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

  /** Whether it is a folder that can be looked into. A shut one may hide a repository. */
  const isOpenFolder = (at: string): Effect.Effect<boolean> =>
    isFolder(at).pipe(
      Effect.tap(() => fs.exists(path.join(at, ".git"))),
      Effect.orElseSucceed(() => false)
    )
  /** Whether the folder of a path stands and can be looked into: the path itself, or the one it is in. */
  const isInOpenFolder = Effect.fnUntraced(function* (real: string): Effect.fn.Return<boolean> {
    const isItself = yield* isFolder(real).pipe(Effect.orElseSucceed(() => false))
    return yield* isOpenFolder(isItself ? real : path.dirname(real))
  })
  const everything = Effect.sync((): LearntPlaces => ({
    folders: pipe(
      A.fromIterable(known),
      A.map(([, one]) => one)
    ),
    links: pipe(
      A.fromIterable(links),
      A.map(([, one]) => one)
    )
  }))
  const nearestStanding = (at: string): Effect.Effect<string> => {
    const parent = path.dirname(at)
    return parent === at
      ? Effect.succeed(at)
      : Effect.flatMap(isStanding(parent), (isThere) => (isThere ? Effect.succeed(parent) : nearestStanding(parent)))
  }
  /** Where a path stood that is gone. */
  const goneOf = Effect.fnUntraced(function* (real: string): Effect.fn.Return<O.Option<GoneFolder>> {
    if (yield* isStanding(real)) return O.none()
    const standing = yield* nearestStanding(real)
    return O.some({ around: standing, isFolderGone: standing !== path.dirname(real) })
  })
  /** What a path itself says that no line settles: whether it is gone, and whether it is a plain folder. */
  const unsettled = Effect.fnUntraced(function* ({
    found,
    inside,
    real
  }: {
    readonly found: Pick<PathOwners, "owners" | "once">
    readonly inside: ReadonlyArray<Inside>
    readonly real: string
  }): Effect.fn.Return<Pick<PathOwners, "gone" | "isPlain">, ViewStopped, ChildProcessSpawner.ChildProcessSpawner> {
    const end = yield* repositoryOf(real)
    if (O.exists(end, ({ isGone }) => !isGone) && A.isReadonlyArrayEmpty(found.once)) {
      return { gone: O.none(), isPlain: false }
    }
    const isNowhere = A.isReadonlyArrayEmpty(found.owners) && A.isReadonlyArrayEmpty(inside)
    return { gone: yield* goneOf(real), isPlain: isNowhere && (yield* isInOpenFolder(real)) }
  })
  const ownersOf: FolderReader["ownersOf"] = Effect.fnUntraced(function* (at): Effect.fn.Return<
    PathOwners,
    ViewStopped,
    ChildProcessSpawner.ChildProcessSpawner
  > {
    const found = yield* ofPlace({ at, met: HashSet.empty() })
    const nowhere = {
      ...found,
      gone: O.none(),
      isPlain: false,
      isInStanding: false,
      repositories: [],
      ends: [],
      within: [],
      nameless: [],
      remotes: []
    }
    if (!path.isAbsolute(at) || isShared(at)) return nowhere
    const { places, once, real, links: followed } = yield* leadsOf(at)
    yield* Effect.forEach(followed, keepLink, { concurrency: 1, discard: true })
    const inside = yield* Effect.forEach([...places, ...once], repositoriesOf, { concurrency: 1 }).pipe(
      Effect.map(A.flatten)
    )
    const told = {
      ...nowhere,
      ...inRepositories(inside),
      ends: A.filter(A.dedupe([...places, ...once]), (one) => one !== at)
    }
    // Only the end of today's links tells whether the place is gone. What stands around a link, or where it led once,
    // does not. A line that lists it private does not settle it: that says nothing of whose files stood there.
    const isListed = O.exists(listedOwner(real), isSomebodys)
    const isSettled = isListed || A.some(places, isShared)
    if (isSettled || isToldAnyway(found)) return told
    return { ...told, ...(yield* unsettled({ found, inside, real })) }
  })

  return { ownersOf, remotesOf, learnt: everything }
})
