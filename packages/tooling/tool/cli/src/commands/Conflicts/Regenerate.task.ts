/**
 * Git calls this on a complete merge index, before it makes the commit. Both docs commands read the working tree.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { generatedPages } from "./Driver.data.ts"

/** Read Git's staged modes, object IDs and paths for the generated pages. */
const pageIndex = Effect.fnUntraced(function* (
  paths: ReadonlyArray<string>
): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const index = yield* repo.run("git", ["ls-files", "--stage", "--", ...paths])
  if (index.code !== 0) return yield* RepoError.make({ path: "git ls-files", message: index.stderr })
  return index.stdout
})

/** The generators read the working tree, so every tracked change and every new standard must already be staged. */
const requireStagedInputs = Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const dirty = yield* repo.run("git", ["diff", "--name-only", "--"])
  const standards = yield* repo.run("git", ["ls-files", "--others", "--", "docs/standards/*.md"])
  if (dirty.code !== 0 || standards.code !== 0 || Str.isNonEmpty(dirty.stdout) || Str.isNonEmpty(standards.stdout))
    return yield* RepoError.make({
      path: "git",
      message: `The docs commands need the staged merge inputs. Stage or set aside unstaged changes before committing:\n${dirty.stdout}${standards.stdout}${dirty.stderr}${standards.stderr}`
    })
})

/**
 * Regenerates the pages and stages only their paths. Report the failing command before Git writes a merge commit.
 *
 * @category programs
 */
export const regeneratePages = Effect.fn("Driver.regenerate")(function* (
  automatic: boolean
): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const paths = A.map(generatedPages, (page) => page.path)
  const before = yield* pageIndex(paths)
  yield* requireStagedInputs()
  for (const page of generatedPages) {
    const args = ["run", "beep", "docs", page.command, "--write"]
    const result = yield* repo.run("bun", args)
    if (result.code !== 0)
      return yield* RepoError.make({
        path: page.path,
        message: `bun ${A.join(args, " ")} failed. Inspect the generated pages, stage any writes and retry the merge commit.\n${result.stdout}${result.stderr}`
      })
  }
  const staged = yield* repo.run("git", ["add", "--", ...paths])
  if (staged.code !== 0) return yield* RepoError.make({ path: "git add", message: staged.stderr })

  // Git merge snapshots the tree before pre-merge-commit. Git commit reads the index after pre-commit.
  if (automatic) {
    const after = yield* pageIndex(paths)
    if (before !== after)
      return yield* RepoError.make({
        path: "merge commit",
        message: "Regenerated pages are staged. Run git merge --continue to include them in the merge commit."
      })
  }
})
