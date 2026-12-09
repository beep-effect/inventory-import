/**
 * What the three check commands read the same way: the files changed since a commit, and every workspace's folder,
 * scripts and dependency edges.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries } from "../../Text.schema.ts"
import { ProfilePackage } from "./CheckProfile.schema.ts"

/**
 * The paths changed since a commit, the working tree's and untracked ones included, from the repository's root.
 *
 * @category programs
 */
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
  return yield* readEntries(`${diff.stdout}${untracked.stdout}`)
})

/**
 * Every path changed since a commit, the working tree's and untracked ones included, from the repository's root, with
 * no rename found: a deleted file is named, and a moved one by both its names.
 *
 * @category programs
 */
export const touchedSince = Effect.fn("Check.touchedSince")(function* (
  from: string
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const diff = yield* repo.run("git", ["diff", "--name-only", "--no-renames", "-z", from, "--"])
  const untracked = yield* repo.run("git", ["ls-files", "--others", "--exclude-standard", "-z"])
  if (diff.code !== 0 || untracked.code !== 0)
    return yield* RepoError.make({
      path: "git",
      message: `Cannot read changed files: ${diff.stderr}${untracked.stderr}`
    })
  const entries = yield* readEntries(`${diff.stdout}${untracked.stdout}`)
  return A.dedupe(entries)
})

/**
 * Every named workspace: its folder from the root, its script names and every dependency it lists.
 *
 * @category programs
 */
export const workspacePackages = Effect.fn("Check.workspacePackages")(function* (): Effect.fn.Return<
  ReadonlyArray<ProfilePackage>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const workspaces = yield* repo.workspaces
  return A.filterMap(
    workspaces,
    Filter.fromPredicateOption(({ dir, manifest }) =>
      O.map(manifest.name, (name) =>
        ProfilePackage.make({
          name,
          dir: repo.relative(dir, repo.root),
          scripts: R.keys(manifest.scripts),
          dependencies: Manifest.dependencyNames(manifest)
        })
      )
    )
  )
})
