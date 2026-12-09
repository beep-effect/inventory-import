/**
 * `git` as the commands that list paths start it: every path given is read literally, and a non-zero exit is a
 * `RepoError` that names what git said.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import { RepoError } from "./Cli.errors.ts"
import { Repo } from "./Repo.service.ts"
import { readEntries } from "./Text.schema.ts"

/**
 * The entries of a git answer that lists paths with `-z`, or a `RepoError` naming what git said.
 *
 * **Details**
 *
 * Every path given is read literally (`--literal-pathspecs`), so a file named like a glob never matches another file.
 *
 * @category programs
 */
export const gitPaths = Effect.fn("Git.gitPaths")(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["--literal-pathspecs", ...args])
  if (answer.code !== 0)
    return yield* RepoError.make({ path: "git", message: `git ${A.join(args, " ")} failed: ${answer.stderr}` })
  return yield* readEntries(answer.stdout)
})
