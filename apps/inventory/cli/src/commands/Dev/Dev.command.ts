/**
 * `dev`: the dev server, started in a way `bun run dev` does not.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

import { example } from "../../Door.data.ts"
import { httpsCommand } from "./Https.command.ts"
import { localCommand } from "./Local.command.ts"
import { stackCommand } from "./Stack.command.ts"

/**
 * The `dev` group.
 *
 * @category commands
 */
export const devCommand = Command.make("dev").pipe(
  Command.withDescription("The dev server"),
  example({ words: "--help", does: "Lists the dev server's commands" }),
  Command.withSubcommands([httpsCommand, localCommand, stackCommand])
)
