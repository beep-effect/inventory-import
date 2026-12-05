/**
 * `bun run beep check packages`: every package task of `bun run beep check run --tier ci` and no root law, through the same runner.
 * CI's `rest` job runs it while the `laws` job runs `check laws` on a runner of its own (goals/ci-speed, step 12):
 * the two together are `check:ci`. The package tasks are the `ci` tier's in the CLI's table (`CheckTier.schema.ts`),
 * which `check run --tier ci` runs too (goals/merge-conflicts, step 5).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { RepoError } from "../../Cli.errors.ts"
import type { Repo } from "../../Repo.service.ts"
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
  Repo | HostBudget | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  yield* checkRun(["turbo", "run", ...CheckTier.tierTasks("ci"), ...args])
})
