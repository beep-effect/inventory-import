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
import { forwardTargets } from "./Forward.data.ts"
import type { Forwarded } from "./Forward.schema.ts"
import { forward } from "./Forward.task.ts"

/**
 * One forwarding group: its words go to the CLI it names, unread. Its parent's `--help` lists the group's line in
 * `forwardTargets`; its own `--help` says its `description`.
 */
const forwarding = <const Cli extends Forwarded>({
  cli,
  description
}: {
  readonly cli: Cli
  readonly description: string
}) =>
  Command.make(
    cli,
    {
      args: Argument.String("args").pipe(
        Argument.withDescription(`The command and its words, handed to the ${cli}'s CLI as they are`),
        Argument.variadic()
      )
    },
    ({ args }) => forward({ cli, args })
  ).pipe(Command.withShortDescription(forwardTargets[cli].description), Command.withDescription(description))

/**
 * `beep agents <command>`: the coding-agent record's CLI.
 *
 * @category programs
 */
export const agentsCommand = forwarding({
  cli: "agents",
  description:
    "The coding-agent record's own CLI (packages/tooling/tool/agent-record) from the root: capture of the enrolled repositories' Claude Code sessions into a local outbox, with a receipt for each source; every word after `agents` is handed to it: `bun run beep agents capture`, `bun run beep agents --help` for its commands."
}).pipe(example({ words: "--help", does: "Lists the agent record's commands" }))

/**
 * `beep app <group> <command>`: forwards the group, command and remaining arguments to the inventory app CLI.
 *
 * @category programs
 */
export const appCommand = forwarding({
  cli: "app",
  description:
    "The app's own CLI (apps/inventory/cli) from the root: its database, dev server, build, telemetry and journeys; every word after `app` is handed to it: `bun run beep app db reset`, `bun run beep app --help` for its groups."
}).pipe(
  examples([
    { words: "--help", does: "Lists the app's CLI's groups" },
    { words: "db migrate", does: "Hands db migrate to the app's CLI: applies the migrations to the local database" }
  ])
)

/**
 * `beep knowledge <command>`: forwards the command and remaining arguments to the knowledge CLI.
 *
 * @category programs
 */
export const knowledgeCommand = forwarding({
  cli: "knowledge",
  description:
    'The knowledge CLI (packages/knowledge/host) from the root: propose that a goal step is Blocked or Cleared, read what is published about a step, and list your own proposals, through the site\'s knowledge routes at KNOWLEDGE_SITE, with a grant Benjamin approves for the run (--sign-in) or the one in KNOWLEDGE_TOKEN; it writes nothing on this machine, and a call that cannot reach the site says "Not sent: no connection."; every word after `knowledge` is handed to it: `bun run beep knowledge list-my-proposals`, `bun run beep knowledge --help` for its commands.'
}).pipe(example({ words: "--help", does: "Lists the knowledge CLI's commands" }))

/**
 * `beep ontology <command>`: forwards the command and remaining arguments to the ontology CLI.
 *
 * @category programs
 */
export const ontologyCommand = forwarding({
  cli: "ontology",
  description:
    "The ontology's own CLI (packages/ontology) from the root: writing and reasoning over the vocabulary; every word after `ontology` is handed to it: `bun run beep ontology write`, `bun run beep ontology --help` for its commands."
}).pipe(example({ words: "--help", does: "Lists the ontology's CLI's commands" }))

/**
 * Forward the capture tools to the app-map CLI.
 *
 * @category programs
 */
export const mapCommand = forwarding({
  cli: "map",
  description: "Run the app mapping tools with a target file."
}).pipe(example({ words: "--help", does: "Lists the mapping commands" }))
