/**
 * Runs the CI tier's package tasks through the shared runner. Hosted CI can run these tasks on separate
 * runners from the repository laws while using the same package-task definitions as `check run --tier ci`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import type { Repo } from "../../Repo.service.ts"
import type { TurboCache } from "../Cache/TurboCache.service.ts"
import { checkRun } from "./CheckRunner.task.ts"
import type { CheckRunFailed } from "./CheckSummary.schema.ts"
import { CheckTier } from "./CheckTier.schema.ts"
import type { PartitionId } from "./CiPartition.schema.ts"
import { CiPlan } from "./CiPartition.schema.ts"
import type { HostBudget } from "./HostBudget.service.ts"

const publishedPlan = Config.option(Config.schema(CiPlan.FromJson, "PLAN"))

const partitionPackagesTasks = Effect.fn("Check.packages.tasks")(function* (
  part: O.Option<PartitionId>
): Effect.fn.Return<ReadonlyArray<string>, RepoError> {
  if (O.isNone(part)) return CheckTier.tierTasks("ci")
  const plan = yield* publishedPlan.pipe(
    Effect.mapError((cause) => RepoError.make({ path: "PLAN", message: `Could not read PLAN: ${cause.message}` }))
  )
  if (O.isNone(plan)) return CheckTier.tierTasks("ci")
  const alloc = A.findFirst(plan.value.allocated, (entry) => entry.partition === part.value)
  if (O.isNone(alloc)) {
    return yield* RepoError.make({
      path: part.value,
      message: `The published plan does not hold partition ${part.value}`
    })
  }
  if (O.isNone(alloc.value.tasks)) return CheckTier.tierTasks("ci")
  if (!A.isReadonlyArrayNonEmpty(alloc.value.tasks.value)) {
    return yield* RepoError.make({
      path: part.value,
      message: `The published plan gives partition ${part.value} no tasks to run`
    })
  }
  return alloc.value.tasks.value
})

/**
 * Runs the package tasks of `check:ci` (or the tasks the published `PLAN` allocates to `part`); the words after `--`
 * go to turbo.
 *
 * @category programs
 */
export const checkPackages = Effect.fn("Check.packages")(function* (input: {
  readonly part: O.Option<PartitionId>
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<
  void,
  RepoError | CheckRunFailed | PlatformError.PlatformError,
  Repo | HostBudget | TurboCache | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const tasks = yield* partitionPackagesTasks(input.part)
  yield* checkRun(["turbo", "run", ...tasks, ...input.args])
})
