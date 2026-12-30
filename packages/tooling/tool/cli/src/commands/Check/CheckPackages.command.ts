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

/** What a plan gives a partition: its turbo tasks, and the workspaces they run for, none for each of the partition's. */
interface PlannedWork {
  readonly tasks: ReadonlyArray<string>
  readonly workspaces: O.Option<ReadonlyArray<string>>
}

/**
 * What the plan in `PLAN` gives a partition: `whole`, every task the partition table gives it, for each of its
 * workspaces where no plan is set or the plan narrows neither. Fails when the plan does not hold the partition or gives
 * it no task.
 *
 * @category programs
 */
export const plannedWork = Effect.fn("Check.plannedWork")(function* (input: {
  readonly part: PartitionId
  readonly whole: ReadonlyArray<string>
}): Effect.fn.Return<PlannedWork, RepoError> {
  const { part, whole } = input
  const plan = yield* publishedPlan.pipe(
    Effect.mapError((cause) => RepoError.make({ path: "PLAN", message: `Could not read PLAN: ${cause.message}` }))
  )
  if (O.isNone(plan)) return { tasks: whole, workspaces: O.none() }
  const alloc = A.findFirst(plan.value.allocated, (entry) => entry.partition === part)
  if (O.isNone(alloc)) {
    return yield* RepoError.make({
      path: part,
      message: `The published plan does not hold partition ${part}`
    })
  }
  const { workspaces } = alloc.value
  if (O.isNone(alloc.value.tasks)) return { tasks: whole, workspaces }
  if (!A.isReadonlyArrayNonEmpty(alloc.value.tasks.value)) {
    return yield* RepoError.make({
      path: part,
      message: `The published plan gives partition ${part} no tasks to run`
    })
  }
  return { tasks: alloc.value.tasks.value, workspaces }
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
  const whole = CheckTier.tierTasks("ci")
  const tasks = yield* O.match(input.part, {
    onNone: () => Effect.succeed(whole),
    onSome: (part) => Effect.map(plannedWork({ part, whole }), (planned) => planned.tasks)
  })
  yield* checkRun(["turbo", "run", ...tasks, ...input.args])
})
