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
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { Owner } from "@beep/agent-record-model/Owner"
import { OwnerList } from "@beep/agent-record-model/Owner"

import { runOutcomeReader } from "./Outcomes.task.ts"
import type { FolderOwners } from "./ThreadSigns.rules.ts"
import { remoteName } from "./ThreadSigns.rules.ts"

/** The repository around a path, and the places on the way to it that could not be looked into. */
interface Around {
  readonly repository: O.Option<string>
  readonly unread: ReadonlyArray<string>
}

/** A repository by its folder and the folder where git keeps its settings. In a bare one they are the same. */
interface Repository {
  readonly folder: string
  readonly settings: string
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
  const isShared = OwnerList.isSharedTool(input.list)
  const ofRemote = OwnerList.ofRemote(input.list)

  const arounds = MutableHashMap.empty<string, Around>()
  const lookAround = (at: string): Effect.Effect<Around> => {
    const settings = path.join(at, ".git")
    const parent = path.dirname(at)
    const further = parent === at ? Effect.succeed({ repository: O.none(), unread: [] }) : around(parent)
    return fs.exists(settings).pipe(
      Effect.flatMap((isRoot) => (isRoot ? Effect.succeed({ repository: O.some(at), unread: [] }) : further)),
      Effect.catch(({ reason }) =>
        // Only a folder that is shut can hide a repository, and only the person's own ones are asked about: a path
        // that a text seemed to name can lead anywhere on the machine.
        Effect.map(further, ({ repository, unread }) => ({
          repository,
          unread:
            reason._tag === "PermissionDenied" && Str.startsWith(`${input.home}/`)(at)
              ? A.append(unread, settings)
              : unread
        }))
      ),
      Effect.tap((found) => Effect.sync(() => MutableHashMap.set(arounds, at, found)))
    )
  }
  const around = (at: string): Effect.Effect<Around> =>
    MutableHashMap.get(arounds, at).pipe(O.match({ onSome: Effect.succeed, onNone: () => lookAround(at) }))

  const reals = MutableHashMap.empty<string, string>()
  /** Where a path leads once its links are followed, as far as it exists. */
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
                      onNone: () =>
                        Effect.succeed({
                          owners: remoteName(address).pipe(O.flatMap(ofRemote), O.toArray),
                          unread: []
                        }),
                      onSome: (local) =>
                        ofLocalRemote({ at: path.resolve(folder, local), met: HashSet.add(met, settings) })
                    }),
                  { concurrency: 1 }
                ),
                together
              )
          })
        )

  /** Whose a repository on this machine is that another one was cloned from. */
  const ofLocalRemote = ({ at, met }: Asked): Found => {
    const folder = Str.replace(/\/\.git$/, "")(at)
    const exists = (...inside: ReadonlyArray<string>) =>
      fs.exists(path.join(folder, ...inside)).pipe(Effect.orElseSucceed(() => false))
    return Effect.flatMap(
      Effect.all(
        { hasSettings: exists(".git"), hasHead: exists("HEAD"), hasObjects: exists("objects") },
        { concurrency: 1 }
      ),
      ({ hasSettings, hasHead, hasObjects }) => {
        if (hasSettings) return ownersAt({ at: folder, met })
        const listed = folderOf(folder).pipe(
          O.map(({ owner }) => owner),
          O.toArray
        )
        const isKnown = isShared(folder) || A.isReadonlyArrayNonEmpty(listed)
        return hasHead && hasObjects
          ? Effect.map(byRemotes({ folder, settings: folder, met }), (found) =>
              together([{ owners: listed, unread: [] }, found])
            )
          : Effect.succeed({ owners: listed, unread: isKnown ? [] : [folder] })
      }
    )
  }

  /** Whose a path is as it is written, without following its links. */
  const ownersAt = ({ at, met }: Asked): Found => {
    if (!path.isAbsolute(at) || isShared(at)) return Effect.succeed(nobody)
    const listed = folderOf(at)
    const owners: ReadonlyArray<Owner> = listed.pipe(
      O.map(({ owner }) => owner),
      O.toArray
    )
    /** Whether the listed folder is the repository's own or one inside it. */
    const isWithin = (repository: string): boolean =>
      O.exists(listed, ({ sign }) => Str.split(path.sep)(sign).length >= Str.split(path.sep)(repository).length)
    return Effect.flatMap(around(at), ({ repository, unread }) =>
      O.match(repository, {
        onNone: () => Effect.succeed({ owners, unread }),
        onSome: (folder) =>
          isWithin(folder)
            ? Effect.succeed({ owners, unread: [] })
            : Effect.map(byRemotes({ folder, settings: path.join(folder, ".git"), met }), (found) =>
                together([{ owners, unread }, found])
              )
      })
    )
  }

  return (at) =>
    !path.isAbsolute(at) || isShared(at)
      ? Effect.succeed(nobody)
      : Effect.flatMap(realOf({ at, links: 40 }), (real) =>
          Effect.map(
            Effect.forEach(A.dedupe([at, real]), (one) => ownersAt({ at: one, met: HashSet.empty() }), {
              concurrency: 1
            }),
            together
          )
        )
})
