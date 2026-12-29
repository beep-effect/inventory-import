/**
 * Selects a merged hook source before any input is consumed. Only the clone's
 * local Git configuration can nominate the checkout that supplies a shared program.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as Str from "effect/String"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { isolatedGit } from "../../internal/isolatedGit.ts"
import { PressureHarness } from "../Check/Pressure.schema.ts"
import type { editHookMain } from "./EditOnce.task.ts"

const sources = "packages/tooling/tool/cli/src"
const sourceRepo = Effect.map(Repo, isolatedGit)

/**
 * Whether a checkout shares the caller's Git directory. Two independent clones of the
 * same remote must still judge their own files.
 *
 * @category programs
 */
export const linkedCheckout = Effect.fn("LatestEdit.linkedCheckout")(function* (
  root: string
): Effect.fn.Return<boolean, RepoError, Repo> {
  const repo = yield* sourceRepo
  const args = ["rev-parse", "--path-format=absolute", "--git-common-dir"]
  const here = yield* repo.run("git", args)
  const there = yield* repo.run("git", args, { cwd: root })
  return here.code === 0 && there.code === 0 && Str.isNonEmpty(here.stdout) && here.stdout === there.stdout
})

const cleanMainSource = Effect.fn("LatestEdit.cleanMainSource")(function* (
  root: string
): Effect.fn.Return<boolean, RepoError, Repo> {
  const repo = yield* sourceRepo
  if (!(yield* linkedCheckout(root))) return false
  const merged = yield* repo.run("git", ["merge-base", "--is-ancestor", "HEAD", "refs/remotes/origin/main"], {
    cwd: root
  })
  if (merged.code !== 0) return false
  const changes = yield* repo.run("git", ["--no-optional-locks", "status", "--porcelain", "--", sources], { cwd: root })
  return changes.code === 0 && Str.isEmpty(changes.stdout)
})

const selectSources = Effect.fn("LatestEdit.selectSources")(function* (
  allowSelf: boolean
): Effect.fn.Return<O.Option<string>, RepoError, Repo | Path.Path> {
  const path = yield* Path.Path
  const repo = yield* sourceRepo
  const configured = yield* repo.run("git", ["config", "--local", "--get", "beep.editHookRoot"])
  const root = Str.trim(configured.stdout)
  if (configured.code !== 0 || !path.isAbsolute(root) || (!allowSelf && root === repo.root)) return O.none()
  const eligible = yield* cleanMainSource(root)
  return eligible ? O.some(repo.join(root, sources)) : O.none()
})

/**
 * The CLI source directory in the clean checkout nominated by this clone, when available.
 *
 * @category programs
 */
export const sharedSources = Effect.fn("LatestEdit.sharedSources")(() => selectSources(false))

/**
 * The same directory for a caller that may itself run from the nominated checkout, as the refresh timer does.
 *
 * @category programs
 */
export const nominatedSources = Effect.fn("LatestEdit.nominatedSources")(() => selectSources(true))

/**
 * Loads the shared edit program only for a named agent. A manual run or a relay stays local.
 * Loading can fall back to the caller. Once the chosen program starts, no failure retries the edit.
 *
 * @category programs
 */
export const latestEdit = Effect.fn("LatestEdit.latestEdit")(function* (): Effect.fn.Return<
  O.Option<typeof editHookMain>,
  RepoError | PlatformError.BadArgument | Config.ConfigError,
  Repo | Path.Path
> {
  const harness = yield* Config.option(Config.String("BEEP_EDIT_HARNESS")).parse(ConfigProvider.fromEnv())
  if (!O.exists(harness, PressureHarness.is)) return O.none()
  // A stable launcher can start this CLI directly. Loading the edit function cannot re-enter the command tree.
  const root = yield* selectSources(true)
  if (O.isNone(root)) return O.none()
  const repo = yield* Repo
  const path = yield* Path.Path
  const dir = repo.join(root.value, "commands/Hook")
  const url = yield* path.toFileUrl(repo.join(dir, "EditOnce.task.ts"))
  // A checkout can report sessions while still losing identifiers during decoding.
  const shared = yield* Effect.promise<{ readonly editHookWithSession?: typeof editHookMain }>(() => import(url.href))
  return O.fromUndefinedOr(shared.editHookWithSession)
})
