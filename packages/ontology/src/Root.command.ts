/**
 * The root command of the ontology's CLI: the two things the package runs, the projector and gate 9.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

import { helpTreeCommand } from "@beep/cli-help/Mount"

import { door, example } from "./Door.data.ts"
import { reasonCommand } from "./commands/Reason.command.ts"
import { writeCommand } from "./commands/Write.command.ts"

/**
 * `ontology <command>`.
 *
 * @category commands
 */
export const rootCommand = Command.make("ontology").pipe(
  Command.withDescription("The ontology's own commands: write its generated files, and run the reasoner on them"),
  example({ words: "--help", does: "Lists the ontology's commands" }),
  Command.withSubcommands([
    writeCommand,
    reasonCommand,
    helpTreeCommand({ root: (): Command.Command.Any => rootCommand, door })
  ])
)
