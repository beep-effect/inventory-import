/**
 * `changes census`: every commit reachable from a revision, merges left out, read from `git log` with the paths each
 * changed, and classified by `Changes.rules.ts`. Reads nothing but git and the workspace list; writes nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { readLine } from "../../Text.schema.ts"
import { censusLines } from "./Changes.rules.ts"
import { readLoggedCommits } from "./Changes.schema.ts"

/** The commit a revision names, or a failure that says it names none. */
const commitOf = Effect.fn("Changes.commitOf")(function* (revision: string): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["rev-parse", "--verify", "--quiet", `${revision}^{commit}`])
  if (answer.code !== 0) return yield* RepoError.make({ path: revision, message: `${revision} names no commit here` })
  return yield* readLine(answer.stdout)
})

/**
 * The census of the commits `at` reaches, merges left out; with `limit`, only that many, the newest.
 *
 * @category programs
 */
export const census = Effect.fn("Changes.census")(function* (input: {
  readonly at: string
  readonly limit: O.Option<number>
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const repo = yield* Repo
  const at = yield* commitOf(input.at)
  const listed = yield* repo.run("git", [
    "log",
    "--no-merges",
    "--no-renames",
    "--format=%x1e%H%x09%cs%x09%s",
    "--name-only",
    ...O.match(input.limit, { onNone: () => [], onSome: (count) => [`--max-count=${count}`] }),
    at
  ])
  if (listed.code !== 0) {
    const said = yield* readLine(listed.stderr)
    return yield* RepoError.make({ path: at, message: `git could not list the commits: ${said}` })
  }
  const commits = yield* readLoggedCommits(listed.stdout)
  const workspaces = yield* repo.workspaces
  return censusLines({
    at,
    commits,
    workspaces: A.getSomes(
      A.map(workspaces, (workspace) =>
        O.map(workspace.manifest.name, (name) => [repo.relative(repo.root)(workspace.dir), name] as const)
      )
    )
  })
})
