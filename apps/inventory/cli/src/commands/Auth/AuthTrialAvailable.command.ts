/**
 * Check the stage listing before reserving an authentication trial for this run.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { CommandFailed } from "../../Cli.errors.ts"
import { example } from "../../Door.data.ts"

/**
 * Require a recognizable Inventory stage listing that leaves the trial name free.
 *
 * @category commands
 */
export const authTrialAvailableCommand = Command.make(
  "trial-available",
  { file: Flag.String("file").pipe(Flag.withDescription("Stage listing from alchemy state list inventory")) },
  Effect.fnUntraced(function* ({ file }): Effect.fn.Return<void, CommandFailed, FileSystem.FileSystem> {
    const fs = yield* FileSystem.FileSystem
    const listing = yield* fs
      .readFileString(file)
      .pipe(Effect.mapError(() => CommandFailed.make({ message: "Could not read the Alchemy stage listing." })))
    const stages = Str.split(listing, "\n")
    if (!A.some(stages, (line) => /^inventory\/[^/]+\/$/.test(line))) {
      return yield* CommandFailed.make({ message: "The listing contains no recognized Inventory stage." })
    }
    if (A.contains(stages, "inventory/auth-integration/")) {
      return yield* CommandFailed.make({
        message: "The auth-integration stage already exists. This run cannot adopt it."
      })
    }
  })
).pipe(
  Command.withDescription("Verify that the authentication trial can reserve its own Alchemy stage"),
  example({ words: "--file stages.txt", does: "Checks the Inventory stage listing before the trial starts" })
)
