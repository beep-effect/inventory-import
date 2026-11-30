/**
 * `bun run beep check packages`: every package task of `bun run check:ci` and no root law, through the same runner.
 * CI's `rest` job runs it while the `laws` job runs `check laws` on a runner of its own (goals/ci-speed, step 12):
 * the two together are `check:ci`, read from the one script that names its tasks.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { RepoError } from "../../Cli.errors.ts"
import { Manifest } from "../../Repo.schema.ts"
import { Repo } from "../../Repo.service.ts"
import { checkRun } from "./CheckRunner.task.ts"
import type { CheckRunFailed } from "./CheckSummary.schema.ts"

/**
 * The task words of a check script: what follows its `turbo run`, without the root laws (`//#`) and without a flag.
 * Empty when the script runs no `turbo run`.
 *
 * @example packageTasksOf("bun x.ts check run -- turbo run check lint //#keys:check") // ["check", "lint"]
 */
export const packageTasksOf = (script: string): ReadonlyArray<string> => {
  const words = A.filter(Str.split(/\s+/)(script), Str.isNonEmpty)
  const run = A.findFirstIndex(
    words,
    (word, index) => word === "turbo" && A.get(words, index + 1).pipe(O.contains("run"))
  )
  return O.match(run, {
    onNone: () => A.empty<string>(),
    onSome: (index) =>
      A.filter(A.drop(words, index + 2), (word) => !Str.startsWith("//#")(word) && !Str.startsWith("-")(word))
  })
}

/** The package tasks of the root's `check:ci` script, read where it is written. */
export const ciPackageTasks = Effect.fn("Check.ciPackageTasks")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const root = yield* repo.json(Manifest)(repo.join(repo.root, "package.json"))
  const script = R.get(root.scripts, "check:ci")
  if (O.isNone(script))
    return yield* RepoError.make({ path: "package.json", message: "The root check:ci script is missing" })
  const tasks = packageTasksOf(script.value)
  if (A.isReadonlyArrayEmpty(tasks))
    return yield* RepoError.make({ path: "package.json", message: "The root check:ci script names no package task" })
  return tasks
})

/** Runs the package tasks of `check:ci` alone; the words after `--` go to turbo. */
export const checkPackages = Effect.fn("Check.packages")(function* (
  args: ReadonlyArray<string>
): Effect.fn.Return<
  void,
  RepoError | CheckRunFailed | PlatformError.PlatformError,
  Repo | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const tasks = yield* ciPackageTasks()
  yield* checkRun(["turbo", "run", ...tasks, ...args])
})
