/**
 * Runs the CI tier's package tasks through the shared runner. Hosted CI can run these tasks on separate
 * runners from the repository laws while using the same package-task definitions as `check run --tier ci`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { RepoError } from "../../Cli.errors.ts"
import type { Repo } from "../../Repo.service.ts"
import type { TurboCache } from "../Cache/TurboCache.service.ts"
import { checkRun } from "./CheckRunner.task.ts"
import type { CheckRunFailed } from "./CheckSummary.schema.ts"
import { CheckTier } from "./CheckTier.schema.ts"
import type { HostBudget } from "./HostBudget.service.ts"

/**
 * Runs the package tasks of `check:ci` alone; the words after `--` go to turbo.
 *
 * @category programs
 */
export const checkPackages = Effect.fn("Check.packages")(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<
  void,
  RepoError | CheckRunFailed | PlatformError.PlatformError,
  Repo | HostBudget | TurboCache | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  yield* checkRun(["turbo", "run", ...CheckTier.tierTasks("ci"), ...args])
})
