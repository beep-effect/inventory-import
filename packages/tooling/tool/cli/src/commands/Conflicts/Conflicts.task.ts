/**
 * `conflicts census`: every merge commit in a range replayed with `git merge-tree --write-tree --name-only` on its two
 * parents (research 01's method). Exit 1 means the merge conflicted, and the names before the first empty line are
 * the conflicted files. A rebased branch leaves no merge commit, so every count is a lower bound.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { MergeOfTwo, readMergeLines } from "../../GitAnswer.schema.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { readLine } from "../../Text.schema.ts"
import { censusLines, targetLines } from "./Conflicts.rules.ts"
import { ReplayedMerge } from "./Conflicts.schema.ts"
import { driverCommand, driverName } from "./Driver.data.ts"

/** The commit a revision names, or a failure that says it names none. */
const commitOf = Effect.fn("Conflicts.commitOf")(function* (
  revision: string
): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["rev-parse", "--verify", "--quiet", `${revision}^{commit}`])
  if (answer.code !== 0) return yield* RepoError.make({ path: revision, message: `${revision} names no commit here` })
  return yield* readLine(answer.stdout)
})

/**
 * One merge of the range, replayed: its two parents merged again in memory, and the files that conflicted. The merge
 * driver is named for the replay, so a file the attributes file gives it is merged as a registered clone merges it.
 */
const replay = Effect.fn("Conflicts.replay")(function* ({
  commit,
  day,
  first,
  second
}: MergeOfTwo): Effect.fn.Return<O.Option<ReplayedMerge>, RepoError, Repo> {
  const repo = yield* Repo
  const merged = yield* repo.run("git", [
    "-c",
    `merge.${driverName}.driver=${driverCommand}`,
    "merge-tree",
    "--write-tree",
    "--name-only",
    first,
    second
  ])
  if (merged.code > 1) {
    const said = yield* readLine(merged.stderr)
    return yield* RepoError.make({
      path: commit,
      message: `git merge-tree could not replay ${commit}: ${said}`
    })
  }
  // Exit 1: the tree's id, then each conflicted file, then an empty line before git's messages.
  const files =
    merged.code === 1 ? A.takeWhile(A.drop(Str.split("\n")(merged.stdout), 1), Str.isNonEmpty) : A.empty<string>()
  return O.some(ReplayedMerge.make({ commit, day, files: A.dedupe(files) }))
})

/** Every merge commit `range` names (git's revision range), each replayed; oldest first when `oldestFirst`. */
const replayed = Effect.fn("Conflicts.replayed")(function* (input: {
  readonly range: string
  readonly oldestFirst: boolean
}): Effect.fn.Return<ReadonlyArray<ReplayedMerge>, RepoError, Repo> {
  const repo = yield* Repo
  const listed = yield* repo.run("git", [
    "log",
    "--merges",
    "--format=%H%x09%cs%x09%P",
    ...(input.oldestFirst ? ["--reverse"] : []),
    input.range
  ])
  if (listed.code !== 0) {
    const said = yield* readLine(listed.stderr)
    return yield* RepoError.make({
      path: input.range,
      message: `git could not list the merges: ${said}`
    })
  }
  const merges = yield* readMergeLines(listed.stdout)
  const each = yield* Effect.forEach(merges, replay, {
    concurrency: 4
  })
  return A.getSomes(each)
})

/**
 * The census of every merge reachable from `at`; with `after`, the goal's count instead: the first `limit` merges
 * after that commit and reachable from `at`, oldest first, and each that conflicted in bookkeeping only.
 *
 * @category programs
 */
export const census = Effect.fn("Conflicts.census")(function* (input: {
  readonly at: string
  readonly after: O.Option<string>
  readonly limit: number
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const at = yield* commitOf(input.at)
  if (O.isNone(input.after)) {
    const merges = yield* replayed({ range: at, oldestFirst: false })
    return censusLines(merges, at)
  }
  const after = yield* commitOf(input.after.value)
  const merges = yield* replayed({ range: `${after}..${at}`, oldestFirst: true })
  return targetLines({ after, limit: input.limit, merges })
})
