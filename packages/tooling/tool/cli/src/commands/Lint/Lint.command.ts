/**
 * `beep lint`: the lint's fixers as one command. `fix` is `bun run lint:fix`.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { CommandsRow, CommandsRows } from "../Docs/CommandsPage.schema.ts"
import { lintFix } from "./LintFix.task.ts"

const full = Flag.Boolean("full").pipe(
  Flag.withDescription("Fix every file git knows, not only the files changed since HEAD"),
  Flag.withDefault(false)
)

/** Applies oxlint's fixes, the lint's and the two import laws', then oxfmt, to the changed files. */
export const lintFixCommand = Command.make("fix", { full }, ({ full }) => lintFix(full)).pipe(
  Command.withDescription(
    "oxlint --fix (each package's lint, type-imports, sort-imports), then oxfmt, over the files changed since HEAD and the untracked ones; --full for every file"
  ),
  examples([
    { does: "Fixes and formats the files changed since HEAD and the untracked ones" },
    { words: "--full", does: "Fixes and formats every file git knows" }
  ]),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run lint:fix`",
      does: "Repairs what the lint and the import laws can repair, then formats, over the files changed since `HEAD` (staged or not) and the untracked ones: oxlint `--fix` with each package's own config, then the `type-imports` and `sort-imports` configs, then oxfmt. With nothing changed it says so and does nothing; `-- --full` takes every file git knows. Every step runs even when one fails; what it cannot fix is printed and it exits 1. It is beep-effect's `lint:fix` (`biome check --write` on the changed files) for oxlint and oxfmt"
    })
  ])
)

/** The lint's commands. */
export const lintCommand = Command.make("lint").pipe(
  Command.withDescription("The lint's fixers"),
  example({ words: "--help", does: "Lists the lint's fixers" }),
  Command.withSubcommands([lintFixCommand])
)
