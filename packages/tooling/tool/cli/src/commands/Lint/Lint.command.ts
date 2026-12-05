/**
 * `beep lint`: the lint's fixers as one command. `fix` is `bun run lint:fix`.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { lintFix } from "./LintFix.task.ts"

const full = Flag.Boolean("full").pipe(
  Flag.withDescription("Fix every file git knows, not only the files changed since HEAD"),
  Flag.withDefault(false)
)

/**
 * Applies oxlint's fixes, the lint's and the two import laws', then oxfmt, to the changed files.
 *
 * @category programs
 */
export const lintFixCommand = Command.make("fix", { full }, ({ full }) => lintFix(full)).pipe(
  Command.withShortDescription(
    "Effect pipe suggestions, oxlint --fix (each package's lint, type-imports, sort-imports), then oxfmt, over the files changed since HEAD and the untracked ones; --full for every file"
  ),
  Command.withDescription(
    "Apply missedPipeableOpportunity suggestions until overlapping fixes settle, then lint and format, over the files changed since `HEAD` (staged or not) and the untracked ones: oxlint `--fix` with each package's own config, then the `type-imports` and `sort-imports` configs, then oxfmt. With nothing changed it says so and does nothing; `--full` (`bun run lint:fix -- --full`) takes every file git knows. Every step runs even when one fails; what it cannot fix is printed and it exits 1. It is beep-effect's `lint:fix` (`biome check --write` on the changed files) for oxlint and oxfmt"
  ),
  examples([
    { does: "Fixes and formats the files changed since HEAD and the untracked ones" },
    { words: "--full", does: "Fixes and formats every file git knows" }
  ])
)

/**
 * The lint's commands.
 *
 * @category programs
 */
export const lintCommand = Command.make("lint").pipe(
  Command.withDescription("The lint's fixers"),
  example({ words: "--help", does: "Lists the lint's fixers" }),
  Command.withSubcommands([lintFixCommand])
)
