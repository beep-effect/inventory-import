/**
 * Select a hook command before it reads standard input or writes to a worktree.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"

import type { RepoError } from "../../Cli.errors.ts"
import type { run } from "../../Groups.command.ts"
import { Repo } from "../../Repo.service.ts"
import { HookOrigin, hereRepo, within } from "./Hook.task.ts"
import { sharedSources } from "./LatestEdit.task.ts"

const loadRunner = Effect.fn("LatestHook.loadRunner")(function* (): Effect.fn.Return<
  O.Option<typeof run>,
  RepoError | PlatformError.BadArgument,
  Repo | Path.Path
> {
  const dir = yield* sharedSources()
  if (O.isNone(dir)) return O.none()
  const repo = yield* Repo
  // Older shared copies know only about edits and cannot bind the caller's origin.
  if (!(yield* repo.exists(repo.join(dir.value, "commands/Hook/LatestHook.task.ts")))) return O.none()
  const path = yield* Path.Path
  const url = yield* path.toFileUrl(repo.join(dir.value, "Groups.command.ts"))
  const shared = yield* Effect.promise<{ readonly run: typeof run }>(() => import(url.href))
  return O.fromUndefinedOr(shared.run)
})

/**
 * Use the selected command tree with the invoking checkout's hook origin. Only selection
 * may fall back. A refusal, interruption or error from the command itself ends the call.
 *
 * @category programs
 */
export const latestHook = loadRunner().pipe(
  within(hereRepo),
  Effect.catchCause((cause) =>
    Effect.logDebug("The shared hook program is unavailable. Using this checkout", cause).pipe(
      Effect.andThen(Effect.succeedNone)
    )
  ),
  Effect.map(
    O.map(
      (start: typeof run): typeof run =>
        (call) =>
          start(call).pipe(Effect.provideService(HookOrigin, import.meta.url))
    )
  )
)
