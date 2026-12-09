/**
 * Reads git and manifests once, then gives the pure plan to the same runner as the full check.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Struct from "effect/Struct"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { readLine } from "../../Text.schema.ts"
import type { TurboCache } from "../Cache/TurboCache.service.ts"
import { changedSince, workspacePackages } from "./CheckChange.task.ts"
import { ChangedCheckInput, CheckPackage, TurboPackages, changedCheckPlan } from "./CheckChanged.schema.ts"
import { lawTasks } from "./CheckLaws.command.ts"
import { installChanged } from "./CheckProfile.schema.ts"
import { coverRecording } from "./CheckRecorder.service.ts"
import { checkRun } from "./CheckRunner.task.ts"
import type { CheckRunFailed } from "./CheckSummary.schema.ts"
import type { HostBudget } from "./HostBudget.service.ts"

/**
 * Resolves changed packages against origin/main, including dirty and untracked files, before running turbo.
 *
 * @category programs
 */
export const checkChanged = Effect.fn("Check.changed")(function* (options: {
  readonly base: O.Option<string>
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<
  void,
  RepoError | CheckRunFailed | PlatformError.PlatformError,
  Repo | HostBudget | TurboCache | ChildProcessSpawner.ChildProcessSpawner
> {
  const repo = yield* Repo
  const main = yield* repo.run("git", ["rev-parse", "--verify", "origin/main^{commit}"])
  if (main.code !== 0)
    return yield* RepoError.make({
      path: "origin/main",
      message:
        "origin/main is missing. Run `git fetch origin refs/heads/main:refs/remotes/origin/main`, then retry check:changed."
    })
  const from = O.getOrElse(options.base, () => "origin/main")
  const merge = yield* repo.run("git", ["merge-base", "HEAD", from])
  if (merge.code !== 0)
    return yield* RepoError.make({
      path: from,
      message: `Cannot find a merge base with ${from}. Run \`git fetch origin refs/heads/main:refs/remotes/origin/main\`, then retry check:changed.`
    })
  const base = yield* readLine(merge.stdout)
  const listed = yield* repo.run("turbo", ["ls", `--filter=[${base}]`, "--output=json"])
  if (listed.code !== 0) return yield* RepoError.make({ path: "turbo ls", message: listed.stderr })
  const selected = yield* TurboPackages.FromJson.decodeEffect(listed.stdout).pipe(
    Effect.mapError((cause) => RepoError.make({ path: "turbo ls", message: cause.message }))
  )
  const changedFiles = yield* changedSince(base)
  yield* coverRecording(changedFiles)
  const globalChange = installChanged(changedFiles)
  const rootTasks = yield* lawTasks()
  const workspaces = yield* workspacePackages()
  const packages = A.map(workspaces, (workspace) =>
    CheckPackage.make(Struct.pick(workspace, ["name", "scripts", "dependencies"]))
  )
  const plan = changedCheckPlan(
    ChangedCheckInput.make({
      base,
      changedPackages: A.map(selected.packages.items, (pkg) => pkg.name),
      packages,
      rootTasks,
      globalChange
    })
  )
  yield* Console.log(plan.sentence)
  yield* checkRun([...plan.words, ...options.args])
})
