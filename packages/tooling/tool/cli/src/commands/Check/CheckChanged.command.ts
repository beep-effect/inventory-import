/**
 * `check changed`: the first stage of the change, the laws CI's plan runs before its heavy jobs, through `check laws`;
 * with `--stage reached`, what the change reaches as well, planned from git and the manifests read once and given to
 * the same runner as the full check.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { readLine } from "../../Text.schema.ts"
import type { TurboCache } from "../Cache/TurboCache.service.ts"
import { changedSince, workspacePackages } from "./CheckChange.task.ts"
import type { LocalStage } from "./CheckChanged.schema.ts"
import { ChangedCheckInput, CheckPackage, TurboPackages, changedCheckPlan } from "./CheckChanged.schema.ts"
import { checkLaws, lawTasks, scratchInstalled } from "./CheckLaws.command.ts"
import { readChange } from "./CheckProfile.command.ts"
import { ChangeRead, installChanged } from "./CheckProfile.schema.ts"
import { coverRecording } from "./CheckRecorder.service.ts"
import { checkRun } from "./CheckRunner.task.ts"
import type { CheckRunFailed } from "./CheckSummary.schema.ts"
import { partitions } from "./CiPartitions.data.ts"
import { firstStage, planFor } from "./CiPlan.rules.ts"
import type { HostBudget } from "./HostBudget.service.ts"

/** What a changed check needs: git, the manifests, the host's widths, the turbo cache and processes. */
type ChangedServices = Repo | HostBudget | TurboCache | ChildProcessSpawner.ChildProcessSpawner

const recordAndCheck = Effect.fn("Check.changed.files")(function* (
  changedFiles: ReadonlyArray<string>
): Effect.fn.Return<void, never, Repo> {
  yield* coverRecording(changedFiles)
  yield* Effect.flatMap(
    Effect.promise(() => import("../Laws/DocCompanionLinks.task.ts")),
    ({ changedCompanions }) => changedCompanions(changedFiles)
  )
})

/**
 * The first stage of the change since `from`: the law partitions CI's plan of it allocates, both halves, run as
 * `check laws --part` runs them. Turbo replays each law while the files it reads are unchanged, and the ledger laws
 * proven by file judge the changed files against main's ledger.
 */
const firstStageCheck = Effect.fn("Check.changed.first")(function* (options: {
  readonly from: string
  readonly base: string
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<void, RepoError | CheckRunFailed | PlatformError.PlatformError, ChangedServices | Scope.Scope> {
  const changedFiles = yield* changedSince(options.base)
  yield* recordAndCheck(changedFiles)
  const change = yield* readChange(options.from)
  const plan = planFor({ event: "pull_request", change, table: partitions })
  const parts = [
    ...firstStage({ plan, table: partitions, shard: "Root" }),
    ...firstStage({ plan, table: partitions, shard: "Documentation" })
  ]
  const since = ChangeRead.guards.Read(change) ? `since ${Str.slice(0, 8)(change.base)}` : `(${change.why})`
  yield* Console.log(
    `check:changed: the first stage of the change ${since}: the laws of ${A.join(parts, ", ")}. The type-check, lint, tests, proofs and builds it reaches are CI's; \`bun run beep check changed --stage reached\` runs the package tasks here.`
  )
  yield* checkLaws({ args: options.args, shard: "all", parts })
})

/**
 * What the change since `base` reaches: every law, the type-check and lint of the changed packages and their
 * dependents, and the changed packages' own tests and proofs, in one turbo run.
 */
const reachedCheck = Effect.fn("Check.changed.reached")(function* (options: {
  readonly base: string
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<void, RepoError | CheckRunFailed | PlatformError.PlatformError, ChangedServices> {
  const repo = yield* Repo
  const { base } = options
  const listed = yield* repo.run("turbo", ["ls", `--filter=[${base}]`, "--output=json"])
  if (listed.code !== 0) return yield* RepoError.make({ path: "turbo ls", message: listed.stderr })
  const selected = yield* TurboPackages.FromJson.decodeEffect(listed.stdout).pipe(
    Effect.mapError((cause) => RepoError.make({ path: "turbo ls", message: cause.message }))
  )
  const changedFiles = yield* changedSince(base)
  yield* recordAndCheck(changedFiles)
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
  // The plan runs every law, so the ones that read the scratchpad's libraries are hashed with them installed.
  yield* scratchInstalled({ laws: rootTasks, args: options.args })
  yield* checkRun([...plan.words, ...options.args])
})

/**
 * Checks the change against origin/main, its dirty and untracked files included: its first stage, the laws CI's plan
 * runs before any heavy job, or with the stage `reached`, what it reaches as well.
 *
 * @category programs
 */
export const checkChanged = Effect.fn("Check.changed")(function* (options: {
  readonly base: O.Option<string>
  readonly stage: LocalStage
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<void, RepoError | CheckRunFailed | PlatformError.PlatformError, ChangedServices> {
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
  if (options.stage === "first") return yield* Effect.scoped(firstStageCheck({ from, base, args: options.args }))
  return yield* reachedCheck({ base, args: options.args })
})
