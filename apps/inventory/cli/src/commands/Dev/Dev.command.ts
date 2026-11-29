/**
 * `dev`: the dev server, started in a way `bun run dev` does not.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

import { httpsCommand } from "./Https.command.ts"

/**
 * The `dev` group.
 *
 * @category commands
 */
export const devCommand = Command.make("dev").pipe(
  Command.withDescription("The dev server"),
  Command.withSubcommands([httpsCommand])
)
