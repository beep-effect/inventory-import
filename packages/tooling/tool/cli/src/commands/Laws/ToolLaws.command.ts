/**
 * The laws that are a tool's run and nothing more: the format, the order of imports' names, type-only imports and the
 * root's configuration files (goals/root-scripts, step 4). Each was a root `package.json` line that ran its tool with
 * no command; each runs the same tool, from the root, its output the terminal's (`Tool.task.ts`).
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { runTool, runTools } from "../../Tool.task.ts"
import { tools } from "../../Tools.data.ts"
import { CommandsRow, CommandsRows } from "../Docs/CommandsPage.schema.ts"

/** `--fix`: write the repair instead of reporting. */
const fix = Flag.Boolean("fix").pipe(
  Flag.withDescription("Repair what the rule finds, then format the files, instead of reporting it"),
  Flag.withDefault(false)
)

/**
 * `laws configs`: the root's own configuration files type-check.
 *
 * @category commands
 */
export const configsCommand = Command.make("configs", {}, () => runTool(tools.configsCheck)).pipe(
  Command.withDescription("The root's own configuration files type-check (tsrs -p tsconfig.config.json)"),
  example({ does: "Type-checks the root's own configuration files" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`configs:check`",
      does: "The root's own configuration files type-check"
    })
  ])
)

/**
 * `laws format`: every file as oxfmt writes it; nothing is written.
 *
 * @category commands
 */
export const formatCommand = Command.make("format", {}, () => runTool(tools.formatCheck)).pipe(
  Command.withDescription("Every file is as oxfmt writes it (oxfmt --check); nothing is written"),
  example({ does: "Checks that every file is as oxfmt writes it, and writes nothing" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({ table: "check", command: "`format:check`", does: "The format check (oxfmt `--check`)" })
  ])
)

/**
 * `laws sort-imports`: the names in an import's braces in order; `--fix` sorts them and formats.
 *
 * @category commands
 */
export const sortImportsCommand = Command.make("sort-imports", { fix }, ({ fix }) =>
  fix ? runTools([tools.sortImportsFix, tools.format]) : runTool(tools.sortImportsCheck)
).pipe(
  Command.withDescription("The names in an import's braces are sorted, case first; --fix sorts them and formats"),
  examples([
    { does: "Checks that the names in every import's braces are sorted" },
    { words: "--fix", does: "Sorts the names in every import's braces, then formats" }
  ]),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`sort-imports:check`",
      does: "The names in an import's braces sorted, case first (`bun run beep laws sort-imports --fix` repairs code)"
    })
  ])
)

/**
 * `laws type-imports`: every type-only import its own `import type`; `--fix` rewrites them and formats.
 *
 * @category commands
 */
export const typeImportsCommand = Command.make("type-imports", { fix }, ({ fix }) =>
  fix ? runTools([tools.typeImportsFix, tools.format]) : runTool(tools.typeImportsCheck)
).pipe(
  Command.withDescription(
    "Every type-only import is its own import type statement, never import { type A }; --fix rewrites them and formats"
  ),
  examples([
    { does: "Checks that every type-only import is its own import type statement" },
    { words: "--fix", does: "Rewrites every type-only import as its own import type statement, then formats" }
  ]),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`type-imports:check`",
      does: "Every type-only import its own `import type` statement, never `import { type A }` (`bun run beep laws type-imports --fix` repairs code)"
    })
  ])
)
