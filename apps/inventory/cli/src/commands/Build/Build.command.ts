/**
 * `build`: the checks and reports that run after `vite build`.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

import { example } from "../../Door.data.ts"
import { identityCommand } from "./Identity.command.ts"
import { previewCommand } from "./Preview.command.ts"
import { reportCommand } from "./Report.command.ts"
import { startupCommand } from "./Startup.command.ts"

/**
 * The `build` group.
 *
 * @category commands
 */
export const buildCommand = Command.make("build").pipe(
  Command.withDescription("What runs after the build"),
  example({ words: "--help", does: "Lists what runs after the build" }),
  Command.withSubcommands([identityCommand, previewCommand, reportCommand, startupCommand])
)
