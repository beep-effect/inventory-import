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
import { everyTaskOf, rootTaskOf } from "../../Turbo.schema.ts"
import { TurboFile } from "../ConfigSync/ConfigSync.task.ts"
import { checkRun } from "./CheckRunner.task.ts"
import type { CheckRunFailed } from "./CheckSummary.schema.ts"
import type { CheckTier } from "./CheckTier.schema.ts"
import { tierTasks } from "./CheckTier.schema.ts"

/** The package whose `turbo.json` declares the laws that left the root (goals/root-scripts). */
export const lawPackage = "@beep/repo-cli"

/** That package's folder, from the root. */
export const lawPackageDir = "packages/tooling/tool/cli"

/**
 * Every law of the check, each as turbo runs it: a root task of `turbo.json` (`//#name`), and a task the tooling
 * package's own `turbo.json` declares that no package shares (`@beep/repo-cli#name`; its `test` and `test:slow` extend
 * the root's and are not laws). The one list of laws, read where it is written, which every tier of the check runs
 * (goals/merge-conflicts, step 5; goals/root-scripts, step 1).
 */
export const rootLaws = Effect.fn("Check.rootLaws")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const read = Effect.fnUntraced(function* (file: string): Effect.fn.Return<TurboFile, RepoError> {
    const text = yield* repo.text(repo.join(repo.root, file))
    return yield* decodeJsonc(TurboFile)(file, text)
  })
  const root = yield* read("turbo.json")
  const ownFile = `${lawPackageDir}/turbo.json`
  // A repository built by a test may have no such file: it then has no law of the package.
  const ownThere = yield* repo.exists(repo.join(repo.root, ownFile))
  const ownTasks = ownThere ? R.keys((yield* read(ownFile)).tasks) : A.empty<string>()
  const shared = A.flatMap(R.keys(root.tasks), (key) => O.toArray(everyTaskOf(key)))
  const atRoot = A.filter(R.keys(root.tasks), (key) => O.isSome(rootTaskOf(key)))
  const inPackage = A.map(
    A.filter(
      A.flatMap(ownTasks, (key) => O.toArray(everyTaskOf(key))),
      (task) => !A.contains(shared, task)
    ),
    (task) => `${lawPackage}#${task}`
  )
  return A.appendAll(atRoot, inPackage)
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
