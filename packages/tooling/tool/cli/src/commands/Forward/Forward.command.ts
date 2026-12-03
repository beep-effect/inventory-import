/**
 * The groups `app` and `ontology` of `beep`, as the tree lists them: `bun run beep --help` names both with what each
 * reaches. A call that starts with either never reaches these commands' parsing: the entry hands its words on first
 * (`Groups.command.ts`), so a flag such as `--help` is the forwarded CLI's, not `beep`'s. Run from the whole tree
 * (`beep docs`), each still forwards what it was given.
 *
 * @packageDocumentation
 */

import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"

import { example, examples } from "../../Door.data.ts"
import { CommandsRow, CommandsRows } from "../Docs/CommandsPage.schema.ts"
import { forwardTargets } from "./Forward.data.ts"
import type { Forwarded } from "./Forward.schema.ts"
import { forward } from "./Forward.task.ts"

/** One forwarding group: its words go to the CLI it names, unread. */
const forwarding = <const Cli extends Forwarded>(cli: Cli) =>
  Command.make(
    cli,
    {
      args: Argument.String("args").pipe(
        Argument.withDescription(`The command and its words, handed to the ${cli}'s CLI as they are`),
        Argument.variadic()
      )
    },
    ({ args }) => forward({ cli, args })
  ).pipe(Command.withDescription(forwardTargets[cli].description))

/**
 * `beep app <group> <command>`: the app's CLI, from `apps/inventory`.
 *
 * @category commands
 */
export const appCommand = forwarding("app").pipe(
  examples([
    { words: "--help", does: "Lists the app's CLI's groups" },
    { words: "db migrate", does: "Hands db migrate to the app's CLI: applies the migrations to the local database" }
  ]),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep app <group> <command>`",
      does: "The app's own CLI from the root, every word after `app` handed to it: `bun run beep app db reset`, `bun run beep app --help` for its groups"
    })
  ])
)

/**
 * `beep ontology <command>`: the ontology's CLI, from `packages/ontology`.
 *
 * @category commands
 */
export const ontologyCommand = forwarding("ontology").pipe(
  example({ words: "--help", does: "Lists the ontology's CLI's commands" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep ontology <command>`",
      does: "The ontology's own CLI from the root, every word after `ontology` handed to it: `bun run beep ontology write`, `bun run beep ontology --help` for its commands"
    })
  ])
)
