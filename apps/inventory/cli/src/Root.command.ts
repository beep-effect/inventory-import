/**
 * The root command of the app's CLI: one group for each thing the app's tooling is about, its database, sign-in's
 * schema, the dev server over HTTPS, the telemetry stack, the build, the readers' snapshots and Lighthouse.
 *
 * @packageDocumentation
 */
import * as Command from "effect/cli/Command"

import { authCommand } from "./commands/Auth/Auth.command.ts"
import { buildCommand } from "./commands/Build/Build.command.ts"
import { dbCommand } from "./commands/Db/Db.command.ts"

/**
 * `inventory <group> <command>`.
 *
 * @category commands
 */
export const rootCommand = Command.make("inventory").pipe(
  Command.withDescription("The app's own commands: its database, its dev server, its build and its checks"),
  Command.withSubcommands([dbCommand, authCommand, buildCommand])
)
