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
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { readEntries } from "../../Text.schema.ts"
import { ProfilePackage, lockfile } from "./CheckProfile.schema.ts"

/** The paths `git diff` names since a commit under `flags`, and the untracked ones, from the repository's root. */
const pathsSince = Effect.fn("Check.pathsSince")(function* (input: {
  readonly from: string
  readonly flags: ReadonlyArray<string>
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const diff = yield* repo.run("git", ["diff", "--name-only", ...input.flags, "-z", input.from, "--"])
  const untracked = yield* repo.run("git", ["ls-files", "--others", "--exclude-standard", "-z"])
  if (diff.code !== 0 || untracked.code !== 0)
    return yield* RepoError.make({
      path: "git",
      message: `Cannot read changed files: ${diff.stderr}${untracked.stderr}`
    })
  return yield* readEntries(`${diff.stdout}${untracked.stdout}`)
})

/**
 * The paths changed since a commit, the working tree's and untracked ones included, from the repository's root.
 *
 * @category programs
 */
export const changedSince = (from: string): Effect.Effect<ReadonlyArray<string>, RepoError, Repo> =>
  pathsSince({ from, flags: [] })

/**
 * The paths the branch changes against `origin/main`: those changed since their merge base, the working tree's and
 * untracked ones included, from the repository's root. Fails when there is no `origin/main` or no merge base.
 *
 * @category programs
 */
export const branchPaths = Effect.fn("Check.branchPaths")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const merge = yield* repo.run("git", ["merge-base", "HEAD", "origin/main"])
  if (merge.code !== 0)
    return yield* RepoError.make({ path: "origin/main", message: `No merge base with origin/main: ${merge.stderr}` })
  return yield* changedSince(Str.trim(merge.stdout))
})

/**
 * Every path changed since a commit, the working tree's and untracked ones included, from the repository's root, with
 * no rename found: a deleted file is named, and a moved one by both its names.
 *
 * @category programs
 */
export const touchedSince = (from: string): Effect.Effect<ReadonlyArray<string>, RepoError, Repo> =>
  Effect.map(pathsSince({ from, flags: ["--no-renames"] }), A.dedupe)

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
  // By folder, as a file system lists folders in an order of its own and what a plan says must not follow it.
  return A.filterMap(
    A.sortWith(workspaces, ({ dir }) => dir, Order.String),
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

/** A folder name the walk of the tree never enters: dependencies, and hidden folders. */
const unwalked = (segment: string): boolean => segment === "node_modules" || Str.startsWith(".")(segment)

/** The folder of a `package.json` path, when the walk of `apps/` and `packages/` would find a workspace there. */
const walkedDir = (path: string): O.Option<string> => {
  const segments = Str.split("/")(path)
  const folders = A.dropRight(segments, 1)
  const [top, ...below] = folders
  return A.last(segments).pipe(
    O.filter((name) => name === "package.json"),
    O.filter(
      () =>
        (top === "apps" || top === "packages") &&
        A.isReadonlyArrayNonEmpty(below) &&
        below.length <= 5 &&
        !A.some(below, unwalked)
    ),
    O.map(() => A.join(folders, "/"))
  )
}

/**
 * The workspace folders a list of tracked paths holds, as `Repo`'s walk finds them in a tree: a folder under `apps/`
 * or `packages/`, five deep at most, that holds a `package.json` and is inside no other such folder.
 *
 * @category getters
 */
export const workspaceDirs = (paths: ReadonlyArray<string>): ReadonlyArray<string> => {
  const dirs = A.filterMap(paths, Filter.fromPredicateOption(walkedDir))
  return A.filter(dirs, (dir) => !A.some(dirs, (other) => Str.startsWith(`${other}/`)(dir)))
}

/** A tracked file at a commit: its blob and its path. */
const treeEntryOf = (entry: string): O.Option<{ readonly blob: string; readonly path: string }> => {
  const [meta, path = ""] = Str.split("\t")(entry)
  const [, kind = "", blob = ""] = Str.split(" ")(meta)
  return kind === "blob" && Str.isNonEmpty(blob) && Str.isNonEmpty(path) ? O.some({ blob, path }) : O.none()
}

/**
 * The text of a blob of the repository, by its object name.
 *
 * @category programs
 */
export const gitBlob = Effect.fn("Check.gitBlob")(function* (blob: string): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["cat-file", "blob", blob])
  if (answer.code !== 0)
    return yield* RepoError.make({ path: blob, message: `Cannot read blob ${blob}: ${answer.stderr}` })
  return answer.stdout
})

/**
 * Every named workspace of a commit, read from git and not from the working tree: its folder, script names and the
 * dependencies it lists, as `workspacePackages` reads them. `blobText` reads a manifest by its blob, so a caller that
 * reads many commits can read each manifest once.
 *
 * @category programs
 */
export const packagesAt = Effect.fn("Check.packagesAt")(function* (options: {
  readonly rev: string
  readonly blobText: (blob: string) => Effect.Effect<string, RepoError>
}): Effect.fn.Return<ReadonlyArray<ProfilePackage>, RepoError, Repo> {
  const repo = yield* Repo
  const listed = yield* repo.run("git", ["ls-tree", "-r", "-z", options.rev, "--", "apps", "packages"])
  if (listed.code !== 0)
    return yield* RepoError.make({
      path: options.rev,
      message: `Cannot list the tree of ${options.rev}: ${listed.stderr}`
    })
  const tracked = yield* readEntries(listed.stdout)
  const entries = A.filterMap(tracked, Filter.fromPredicateOption(treeEntryOf))
  const dirs = workspaceDirs(A.map(entries, (entry) => entry.path))
  const manifests = A.filter(entries, (entry) => A.some(dirs, (dir) => entry.path === `${dir}/package.json`))
  const read = yield* Effect.forEach(
    manifests,
    Effect.fnUntraced(function* ({ blob, path }): Effect.fn.Return<O.Option<ProfilePackage>, RepoError> {
      const text = yield* options.blobText(blob)
      const manifest = yield* Manifest.FromJson.decodeEffect(text).pipe(
        Effect.mapError((cause) => RepoError.make({ path: `${options.rev}:${path}`, message: cause.message }))
      )
      return O.map(manifest.name, (name) =>
        ProfilePackage.make({
          name,
          dir: Str.slice(0, -"/package.json".length)(path),
          scripts: R.keys(manifest.scripts),
          dependencies: Manifest.dependencyNames(manifest)
        })
      )
    }),
    { concurrency: 1 }
  )
  return A.getSomes(read)
})

/**
 * The lockfile's text at a commit, read from git; none when the commit holds no lockfile or git refuses.
 *
 * @category programs
 */
export const lockAt = Effect.fn("Check.lockAt")(function* (
  rev: string
): Effect.fn.Return<O.Option<string>, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["show", `${rev}:${lockfile}`])
  return answer.code === 0 ? O.some(answer.stdout) : O.none()
})
