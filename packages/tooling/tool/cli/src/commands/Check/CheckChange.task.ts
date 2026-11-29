/**
 * What the three check commands read the same way: the files changed since a commit, and every workspace's folder,
 * scripts and dependency edges.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { ProfilePackage } from "./CheckProfile.schema.ts"

/** The paths changed since a commit, the working tree's and untracked ones included, from the repository's root. */
export const changedSince = Effect.fn("Check.changedSince")(function* (
  from: string
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const diff = yield* repo.run("git", ["diff", "--name-only", "-z", from, "--"])
  const untracked = yield* repo.run("git", ["ls-files", "--others", "--exclude-standard", "-z"])
  if (diff.code !== 0 || untracked.code !== 0)
    return yield* RepoError.make({
      path: "git",
      message: `Cannot read changed files: ${diff.stderr}${untracked.stderr}`
    })
  return A.filter(Str.split("\0")(`${diff.stdout}${untracked.stdout}`), Str.isNonEmpty)
})

/** Every named workspace: its folder from the root, its script names and every dependency it lists. */
export const workspacePackages = Effect.fn("Check.workspacePackages")(function* (): Effect.fn.Return<
  ReadonlyArray<ProfilePackage>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const workspaces = yield* repo.workspaces
  return A.flatMap(workspaces, ({ dir, manifest }) =>
    A.map(O.toArray(O.fromUndefinedOr(manifest.name)), (name) =>
      ProfilePackage.make({
        name,
        dir: repo.relative(dir, repo.root),
        scripts: R.keys(manifest.scripts),
        dependencies: A.flatMap(
          [manifest.dependencies, manifest.devDependencies, manifest.peerDependencies],
          (dependencies) => A.flatMap(O.toArray(O.fromUndefinedOr(dependencies)), R.keys)
        )
      })
    )
  )
})
