/**
 * Git hook directory resolution and hook presence checks across Git 2.54+ configurable hooks and older Git versions.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { FileType } from "@beep/schema/FileType"

import type { RepoError } from "../Cli.errors.ts"
import { Repo } from "../Repo.service.ts"

/**
 * Resolves the clone's active Git hooks directory (`core.hooksPath` or the shared common hooks directory).
 *
 * @category programs
 */
export const gitHooksDir: Effect.Effect<O.Option<string>, RepoError, Repo> = Effect.gen(function* () {
  const repo = yield* Repo
  const answer = yield* repo.run("git", ["rev-parse", "--git-path", "hooks"])
  const dir = Str.trim(answer.stdout)
  return answer.code === 0 && Str.isNonEmpty(dir) ? O.some(repo.resolve(repo.root, dir)) : O.none()
})

/**
 * Whether Git has at least one active hook for `event`, using `git hook list` on Git 2.54+ and falling back to an
 * executable hook file in the resolved hooks directory on older Git.
 *
 * @category programs
 */
export const hasGitHook = Effect.fn("gitHooks.hasGitHook")(function* (
  event: string
): Effect.fn.Return<boolean, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const listed = yield* repo.run("git", ["hook", "list", event])
  if (listed.code === 0) return Str.isNonEmpty(Str.trim(listed.stdout))
  const hooksDir = yield* gitHooksDir
  if (O.isNone(hooksDir)) return false
  const info = yield* Effect.option(fs.stat(repo.join(hooksDir.value, event)))
  return O.isSome(info) && FileType.is.File(info.value.type) && (info.value.mode & 0o111) !== 0
})
