/**
 * The sessions that ended before the repository that now stands where they worked was there.
 *
 * **Details**
 *
 * Another clone can have stood at that path when they ran, and before the first run nobody saw whose it was. This raises
 * no doubt. It says how many there are, so that the person can look at the folders.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Path from "effect/Path"

import type { ThreadPart } from "./Threads.rules.ts"

/**
 * The repositories that one session ran in or opened files in
 *
 * @category models
 */
export interface UsedRepositories {
  readonly session: string
  readonly folders: ReadonlyArray<string>
}

/**
 * The sessions that ended before a repository they worked in was there, and what could not be told
 *
 * @category models
 */
export interface OlderSessions {
  /** Each with the repositories that are younger than it. */
  readonly sessions: ReadonlyArray<UsedRepositories>
  /** The repositories whose age the disk does not tell, or that nobody can look into. */
  readonly untold: ReadonlyArray<string>
}

/**
 * Look when each repository came to stand where it is, and which sessions ended before that.
 *
 * **Details**
 *
 * The age is that of its settings, which a clone makes anew and a move keeps. A session that goes on after the change is
 * not among them, because nothing says which of its lines came first. A repository that is gone has no age. One that
 * stands where nobody can look is named among those whose age is not told.
 *
 * @category programs
 */
export const olderSessions = Effect.fn("agents.olderSessions")(function* ({
  parts,
  used
}: {
  readonly parts: ReadonlyArray<Pick<ThreadPart, "session" | "changedAt">>
  readonly used: ReadonlyArray<UsedRepositories>
}): Effect.fn.Return<OlderSessions, never, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const endedAt = HashMap.fromIterable(A.map(parts, ({ session, changedAt }) => [session, changedAt] as const))
  const asked = A.filter(used, ({ session }) => HashMap.has(endedAt, session))
  const standing = yield* Effect.forEach(
    HashSet.fromIterable(A.flatMap(asked, ({ folders }) => folders)),
    (folder) =>
      fs.stat(path.join(folder, ".git")).pipe(
        Effect.catchReason("PlatformError", "NotFound", () => fs.stat(folder)),
        Effect.map((found) => O.some([folder, O.flatMap(found.birthtime, DateTime.make)] as const)),
        Effect.catchReason("PlatformError", "NotFound", () => Effect.succeedNone),
        Effect.orElseSucceed(() => O.some([folder, O.none<DateTime.DateTime>()] as const))
      ),
    { concurrency: 16 }
  )
  const ages = A.getSomes(standing)
  const since = HashMap.fromIterable(ages)
  const sessions = A.flatMap(asked, ({ session, folders }) => {
    const isYounger = (folder: string): boolean =>
      O.all([since.pipe(HashMap.get(folder), O.flatten), HashMap.get(endedAt, session)]).pipe(
        O.exists(([stoodAt, ended]) => DateTime.isGreaterThan(stoodAt, ended))
      )
    const younger = A.filter(folders, isYounger)
    return A.isReadonlyArrayNonEmpty(younger) ? [{ session, folders: younger }] : []
  })
  return { sessions, untold: A.flatMap(ages, ([folder, at]) => (O.isNone(at) ? [folder] : [])) }
})
