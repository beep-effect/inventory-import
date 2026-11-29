/**
 * `bun run beep check affects <base> <subject>...`: whether the change since `base` reaches the named workspaces.
 * Prints the sentence, then `run=true` or `run=false` on the last line, which a workflow appends to `$GITHUB_OUTPUT`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { AffectsInput, AffectsPackage, affectsVerdict } from "./CheckAffects.schema.ts"

/** Reads the files changed since the merge base of `base` and HEAD, the working tree's and untracked ones included. */
export const checkAffects = Effect.fn("Check.affects")(function* (options: {
  readonly base: string
  readonly subjects: ReadonlyArray<string>
}): Effect.fn.Return<void, RepoError, Repo> {
  const { base, subjects } = options
  const repo = yield* Repo
  const merge = yield* repo.run("git", ["merge-base", "HEAD", base])
  if (merge.code !== 0)
    return yield* RepoError.make({
      path: base,
      message: `Cannot find a merge base of HEAD with ${base}: fetch it (CI needs fetch-depth: 0), then retry.`
    })
  const from = Str.trim(merge.stdout)
  const diff = yield* repo.run("git", ["diff", "--name-only", "-z", from, "--"])
  const untracked = yield* repo.run("git", ["ls-files", "--others", "--exclude-standard", "-z"])
  if (diff.code !== 0 || untracked.code !== 0)
    return yield* RepoError.make({
      path: "git",
      message: `Cannot read changed files: ${diff.stderr}${untracked.stderr}`
    })
  const changedFiles = A.filter(Str.split("\0")(`${diff.stdout}${untracked.stdout}`), Str.isNonEmpty)
  const workspaces = yield* repo.workspaces
  const packages = A.flatMap(workspaces, ({ dir, manifest }) =>
    A.map(O.toArray(O.fromUndefinedOr(manifest.name)), (name) =>
      AffectsPackage.make({
        name,
        dir: repo.relative(dir, repo.root),
        dependencies: A.flatMap(
          [manifest.dependencies, manifest.devDependencies, manifest.peerDependencies],
          (dependencies) => A.flatMap(O.toArray(O.fromUndefinedOr(dependencies)), R.keys)
        )
      })
    )
  )
  const verdict = affectsVerdict(AffectsInput.make({ base: from, subjects, packages, changedFiles }))
  yield* Console.log(`check:affects: ${verdict.sentence}`)
  yield* Console.log(`run=${verdict.run}`)
})
