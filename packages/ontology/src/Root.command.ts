/**
 * The root command of the ontology's CLI: the two things the package runs, the projector and gate 9.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

import { reasonCommand } from "./commands/Reason.command.ts"
import { writeCommand } from "./commands/Write.command.ts"

/**
 * `ontology <command>`.
 *
 * @category commands
 */
export const rootCommand = Command.make("ontology").pipe(
  Command.withDescription("The ontology's own commands: write its generated files, and run the reasoner on them"),
  Command.withSubcommands([writeCommand, reasonCommand])
)
