/**
 * Git commands that read another worktree during a hook must see its own index.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"

import type { RepoShape, RunOptions } from "../Repo.service.ts"
import { Repo } from "../Repo.service.ts"

// Hooks can export the calling checkout's index and object paths. Leave the
// process environment intact and remove those overrides only in child processes.
const unsetGit = A.flatMap(
  [
    "GIT_DIR",
    "GIT_WORK_TREE",
    "GIT_COMMON_DIR",
    "GIT_INDEX_FILE",
    "GIT_OBJECT_DIRECTORY",
    "GIT_ALTERNATE_OBJECT_DIRECTORIES",
    "GIT_PREFIX"
  ],
  (name) => ["-u", name]
)

/**
 * Remove the invoking checkout's Git overrides only in the returned runner's children.
 * Commands that act on the original checkout keep using the original runner.
 *
 * @category constructors
 */
export const isolatedGit = (repo: RepoShape) => {
  const run: RepoShape["run"] = dual(
    (args) => P.isString(args[0]),
    (self: string, args: ReadonlyArray<string>, options?: RunOptions) =>
      repo.run("env", [...unsetGit, self, ...args], options)
  )
  return Repo.of({ ...repo, run })
}
