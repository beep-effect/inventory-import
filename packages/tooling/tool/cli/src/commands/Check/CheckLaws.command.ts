/**
 * `bun run beep check laws`: every root law of `bun run check` and no package task, through the same runner. It is
 * what a change to documents only runs (goals/change-classification: "every root law, no package task"). And
 * `bun run beep check run --tier <tier>`, the three tiers of the check, each a tier's package tasks and every root law.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { decodeJsonc } from "../../Text.schema.ts"
import { rootTaskOf } from "../../Turbo.schema.ts"
import { TurboFile } from "../ConfigSync/ConfigSync.task.ts"
import { checkRun } from "./CheckRunner.task.ts"
import type { CheckRunFailed } from "./CheckSummary.schema.ts"
import type { CheckTier } from "./CheckTier.schema.ts"
import { tierTasks } from "./CheckTier.schema.ts"

/**
 * The root tasks `turbo.json` defines, each as turbo runs it (`//#name`): the one list of root laws, read where it is
 * written, which every tier of the check runs (goals/merge-conflicts, step 5).
 */
export const rootLaws = Effect.fn("Check.rootLaws")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const file = repo.join(repo.root, "turbo.json")
  const text = yield* repo.text(file)
  const turbo = yield* decodeJsonc(TurboFile)("turbo.json", text)
  return A.filter(R.keys(turbo.tasks), (key) => O.isSome(rootTaskOf(key)))
})

/** Runs the root laws alone; the words after `--` go to turbo. */
export const checkLaws = Effect.fn("Check.laws")(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<
  void,
  RepoError | CheckRunFailed | PlatformError.PlatformError,
  Repo | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const laws = yield* rootLaws()
  yield* checkRun(["turbo", "run", ...laws, ...args])
})

/**
 * Runs one tier of the check: its package tasks (`tierTasks`) and every root law, through the same runner; the words
 * after `--` go to turbo (`bun run check:ci -- --filter=…`).
 */
export const checkTier = Effect.fn("Check.tier")(function* (input: {
  readonly tier: CheckTier
  readonly args: ReadonlyArray<string>
}): Effect.fn.Return<
  void,
  RepoError | CheckRunFailed | PlatformError.PlatformError,
  Repo | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const laws = yield* rootLaws()
  yield* checkRun(["turbo", "run", ...tierTasks(input.tier), ...laws, ...input.args])
})
