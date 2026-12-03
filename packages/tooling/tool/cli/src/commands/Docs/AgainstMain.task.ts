/**
 * Where this branch left `main`, and the files it changed since: the comparison the plan law made alone, lifted out so
 * the freeze of the decisions makes the same one (goals/decisions-frozen, step 1).
 *
 * The base is the merge base of HEAD and `origin/main`, else `main`, and the changed files are those of the tree as it
 * is on disk against it, tracked or new and not ignored, so a check before a commit sees what the commit holds. On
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
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { MainBase } from "./AgainstMain.schema.ts"

/** The paths git answers, one per NUL. */
const pathsOf = (stdout: string): ReadonlyArray<string> => A.filter(Str.split("\0")(stdout), Str.isNonEmpty)

/**
 * Where this branch left `main`, and every file changed since.
 *
 * @category tasks
 */
export const againstMain = Effect.fn("AgainstMain.base")(function* (): Effect.fn.Return<MainBase, RepoError, Repo> {
  const repo = yield* Repo
  const git = (args: ReadonlyArray<string>) => repo.run("git", args)
  const inside = yield* git(["rev-parse", "--is-inside-work-tree"])
  if (inside.code !== 0 || Str.trim(inside.stdout) !== "true") {
    return MainBase.cases.NotCompared.make({ why: "this folder is not a git checkout" })
  }
  const mains = yield* Effect.forEach(
    ["origin/main", "main"],
    (ref) => git(["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]),
    { concurrency: 1 }
  )
  const main = A.findFirst(mains, (answer) => answer.code === 0)
  if (O.isNone(main)) {
    return MainBase.cases.Uncompared.make({
      problem: "neither origin/main nor main is here. Fetch it (git fetch origin main)."
    })
  }
  const shallow = yield* git(["rev-parse", "--is-shallow-repository"])
  if (Str.trim(shallow.stdout) === "true") {
    return MainBase.cases.Uncompared.make({
      problem:
        "the checkout is shallow, so where this branch left main may be missing. Fetch main's history (git fetch --unshallow origin main)."
    })
  }
  const head = yield* git(["rev-parse", "--verify", "--quiet", "HEAD^{commit}"])
  if (head.code !== 0) return MainBase.cases.NotCompared.make({ why: "this checkout has no commit yet" })
  const merged = yield* git(["merge-base", "HEAD", Str.trim(main.value.stdout)])
  if (merged.code !== 0) return MainBase.cases.NotCompared.make({ why: "HEAD shares no history with main" })
  const base = Str.trim(merged.stdout)
  const tracked = yield* git(["diff", "--name-only", "--no-renames", "-z", base])
  const untracked = yield* git(["ls-files", "--others", "--exclude-standard", "-z"])
  return MainBase.cases.Found.make({
    base,
    changed: A.dedupe(A.appendAll(pathsOf(tracked.stdout), pathsOf(untracked.stdout)))
  })
})
