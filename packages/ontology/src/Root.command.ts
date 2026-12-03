/**
 * The root command of the ontology's CLI: the projector, gate 9 and the glossary's vocabulary lookup.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

import { helpTreeCommand } from "@beep/cli-help/Mount"

import { door, example } from "./Door.data.ts"
import { browserIndexCommand } from "./commands/BrowserIndex.command.ts"
import { definitionsCommand } from "./commands/Definitions.command.ts"
import { reasonCommand } from "./commands/Reason.command.ts"
import { writeCommand } from "./commands/Write.command.ts"

/**
 * `ontology <command>`.
 *
 * @category commands
 */
export const rootCommand = Command.make("ontology").pipe(
  Command.withDescription(
    "The ontology's own commands: write its generated files, run the reasoner and print vocabulary definitions"
  ),
  example({ words: "--help", does: "Lists the ontology's commands" }),
  Command.withSubcommands([
    writeCommand,
    reasonCommand,
    definitionsCommand,
    browserIndexCommand,
    helpTreeCommand({ root: (): Command.Command.Any => rootCommand, door })
  ])
)
