/**
 * `bun run beep check laws`: every root law of `bun run check` and no package task, through the same runner. It is
 * what a change to documents only runs (goals/change-classification: "every root law, no package task").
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

/** The `//#` words of the root's `check` script: the one list of root laws, read where it is written. */
export const rootLaws = Effect.fn("Check.rootLaws")(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const root = yield* repo.json(Manifest)(repo.join(repo.root, "package.json"))
  const check = R.get(root.scripts, "check")
  if (O.isNone(check))
    return yield* RepoError.make({ path: "package.json", message: "The root check script is missing" })
  return A.filter(Str.split(/\s+/)(check.value), Str.startsWith("//#"))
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
