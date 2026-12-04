/**
 * `db reset`: deletes the local database (`.wrangler/state`, with the local imports and records in it), then runs
 * `db migrate` on an empty one.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Command from "effect/cli/Command"
import type * as SecureRandom from "effect/crypto/SecureRandom"

import { App } from "../../App.service.ts"
import type { ToolExited, ToolUnstarted } from "../../Cli.errors.ts"
import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"
import { migrate } from "./Migrate.command.ts"

/**
 * The local database removed, then migrated again. A database that is not there is not an error.
 *
 * @category commands
 */
export const reset = Effect.fn("db.reset")(function* (): Effect.fn.Return<
  void,
  CommandFailed | ToolExited | ToolUnstarted,
  App | FileSystem.FileSystem | SecureRandom.SecureRandom
> {
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const state = app.file(".wrangler", "state")
  yield* fs
    .remove(state, { recursive: true, force: true })
    .pipe(
      Effect.mapError((cause) =>
        CommandFailed.make({ file: state, message: `${state} could not be removed: ${cause.message}` })
      )
    )
  return yield* migrate()
})

/**
 * `db reset`.
 *
 * @category commands
 */
export const resetCommand = Command.make("reset", {}, () => reset()).pipe(
  Command.withDescription("Delete the local database and migrate an empty one"),
  example({ does: "Deletes the local database and migrates an empty one" })
)
