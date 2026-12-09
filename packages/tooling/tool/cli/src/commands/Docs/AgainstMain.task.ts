/**
 * Where this branch left `main`, and the files it changed since: the comparison the plan law made alone, lifted out so
 * the freeze of the decisions makes the same one.
 *
 * **Details**
 *
 * The base is the merge base of HEAD and `origin/main`, else `main`, and the changed files are those of the tree as it
 * is on disk against it, tracked or new and not ignored, so a check before a commit sees what the commit holds. When
 * HEAD and main have two merge bases, the one on main's own line (its first parents) is where the branch left it: a
 * pull request's run checks out the merge of the branch into main, and once main has merged the branch too, the
 * branch's last commit is the other merge base, often the newer, which `git merge-base` alone would take. Main's
 * changes since then would count as the branch's. In a merge group the base is the commit the group was built on,
 * which its branch names (`gh-readonly-queue/<base>/pr-<number>-<sha>`, read with git, never from the environment),
 * when that commit is here and HEAD descends from it: the groups queued ahead are on top of `origin/main`, and against
 * it their changes would count as this pull request's. On
 * `main` itself the base is HEAD and only what is not committed yet is changed. Outside a git checkout, before a first
 * commit, or with no history shared with `main`, nothing is compared. A checkout with no `main`, or a shallow one, is
 * `Uncompared`: there the comparison would pass in silence, so a law refuses it. A rename is read as its old path and
 * its new one (`--no-renames`), so a law sees a file leave its path.
 *
 * Whether a branch of Markdown alone is compared is each law's own: the plan law leaves it, so a plan's owner can
 * reshape the plan; the freeze does not, since every change to a decision is Markdown.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { MainBase } from "./AgainstMain.schema.ts"

/** The paths git answers, one per NUL. */
const pathsOf = (stdout: string): ReadonlyArray<string> => A.filter(Str.split("\0")(stdout), Str.isNonEmpty)

/** A merge group's branch, as GitHub names it: the base branch, the pull request's number and the group's base. */
const groupBranch = /^gh-readonly-queue\/.+\/pr-\d+-([0-9a-f]{40})$/

/**
 * The commit a merge group was built on, read from the name of the branch its run checks out; none for any other
 * branch.
 *
 * **Details**
 *
 * GitHub names a group's branch `gh-readonly-queue/<base branch>/pr-<number>-<sha>`, and the forty lower-case hex
 * digits at its end are the commit the group was built on, which holds main and the groups queued ahead of it. A name
 * with a shorter or upper-case hash, or one that only begins or ends like a group's, is no group's.
 *
 * @category converting
 */
export const mergeGroupBase = (branch: string): O.Option<string> =>
  O.flatMap(Str.match(groupBranch)(branch), (found) => A.get(found, 1))

/** The commit HEAD's merge group was built on, when HEAD is on a group's branch and descends from that commit. */
const groupBaseHere = Effect.fnUntraced(function* (): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const branch = yield* repo.run("git", ["symbolic-ref", "--short", "-q", "HEAD"])
  const named = branch.code === 0 ? mergeGroupBase(Str.trim(branch.stdout)) : O.none<string>()
  if (O.isNone(named)) return named
  // A commit that is missing, or that HEAD does not descend from, is no base: the comparison is then made with main.
  const descends = yield* repo.run("git", ["merge-base", "--is-ancestor", named.value, "HEAD"])
  return descends.code === 0 ? named : O.none<string>()
})

/** The files changed since a base, tracked or new and not ignored. */
const changedSince = Effect.fnUntraced(function* (base: string): Effect.fn.Return<MainBase, RepoError, Repo> {
  const repo = yield* Repo
  const tracked = yield* repo.run("git", ["diff", "--name-only", "--no-renames", "-z", base])
  const untracked = yield* repo.run("git", ["ls-files", "--others", "--exclude-standard", "-z"])
  return MainBase.cases.Found.make({
    base,
    changed: A.dedupe(A.appendAll(pathsOf(tracked.stdout), pathsOf(untracked.stdout)))
  })
})

/** Main's commit, or why this checkout cannot be compared with it: not a git checkout, no main, or shallow. */
const mainHere = Effect.fnUntraced(function* (): Effect.fn.Return<Result.Result<string, MainBase>, RepoError, Repo> {
  const repo = yield* Repo
  const git = (args: ReadonlyArray<string>) => repo.run("git", args)
  const inside = yield* git(["rev-parse", "--is-inside-work-tree"])
  if (inside.code !== 0 || Str.trim(inside.stdout) !== "true") {
    return Result.fail(MainBase.cases.NotCompared.make({ why: "this folder is not a git checkout" }))
  }
  const mains = yield* Effect.forEach(
    ["origin/main", "main"],
    (ref) => git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]),
    { concurrency: 1 }
  )
  const main = A.findFirst(mains, (answer) => answer.code === 0)
  if (O.isNone(main)) {
    return Result.fail(
      MainBase.cases.Uncompared.make({
        problem: "neither origin/main nor main is here. Fetch it (git fetch origin main)."
      })
    )
  }
  const shallow = yield* git(["rev-parse", "--is-shallow-repository"])
  if (Str.trim(shallow.stdout) === "true") {
    return Result.fail(
      MainBase.cases.Uncompared.make({
        problem:
          "the checkout is shallow, so where this branch left main may be missing. Fetch main's history (git fetch --unshallow origin main)."
      })
    )
  }
  return Result.succeed(Str.trim(main.value.stdout))
})

/** The files changed since the merge base of HEAD and main on main's own line (its first parents). */
const sinceMain = Effect.fnUntraced(function* (mainSha: string): Effect.fn.Return<MainBase, RepoError, Repo> {
  const repo = yield* Repo
  const merged = yield* repo.run("git", ["merge-base", "--all", "HEAD", mainSha])
  const bases = A.filter(A.map(Str.split("\n")(merged.stdout), Str.trim), Str.isNonEmpty)
  if (merged.code !== 0 || !A.isReadonlyArrayNonEmpty(bases)) {
    return MainBase.cases.NotCompared.make({ why: "HEAD shares no history with main" })
  }
  const line = yield* repo.run("git", ["rev-list", "--first-parent", mainSha])
  const onLine = HashSet.fromIterable(A.map(Str.split("\n")(line.stdout), Str.trim))
  const base = pipe(
    A.findFirst(bases, (candidate) => HashSet.has(onLine, candidate)),
    O.getOrElse(() => A.headNonEmpty(bases))
  )
  return yield* changedSince(base)
})

/**
 * Where this branch left `main`, and every file changed since.
 *
 * @category programs
 */
export const againstMain = Effect.fn("AgainstMain.base")(function* (): Effect.fn.Return<MainBase, RepoError, Repo> {
  const repo = yield* Repo
  const main = yield* mainHere()
  if (Result.isFailure(main)) return main.failure
  const head = yield* repo.run("git", ["rev-parse", "--verify", "--quiet", "HEAD^{commit}"])
  if (head.code !== 0) return MainBase.cases.NotCompared.make({ why: "this checkout has no commit yet" })
  const group = yield* groupBaseHere()
  if (O.isSome(group)) return yield* changedSince(group.value)
  return yield* sinceMain(main.success)
})
