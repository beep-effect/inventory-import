/**
 * `bun run beep check affects <base> <subject>...`: whether the change since `base` reaches the named workspaces.
 * Prints the sentence, then `run=true` or `run=false` on the last line, which a workflow appends to `$GITHUB_OUTPUT`.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { readLine } from "../../Text.schema.ts"
import { AffectsInput, AffectsVerdict, affectsVerdict } from "./CheckAffects.schema.ts"
import { changedSince, workspacePackages } from "./CheckChange.task.ts"

/**
 * Prints whether the files changed since the merge base of `base` and HEAD reach `subjects`, the working tree's and untracked ones included, then a `run=` line; fails when HEAD has no merge base with `base`.
 *
 * @category programs
 */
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
  const from = yield* readLine(merge.stdout)
  const changedFiles = yield* changedSince(from)
  const packages = yield* workspacePackages()
  const verdict = affectsVerdict(AffectsInput.make({ base: from, subjects, packages, changedFiles }))
  yield* Console.log(`check:affects: ${AffectsVerdict.affectsSentence(verdict)}`)
  yield* Console.log(`run=${AffectsVerdict.affectsRun(verdict)}`)
})
