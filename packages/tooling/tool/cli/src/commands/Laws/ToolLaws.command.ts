/**
 * The laws that run the repository's tools for formatting, import order, type-only imports and compiler
 * configuration. Each was a root `package.json` line that ran its tool with no command; each runs the same tool, from the root, its output the terminal's (`Tool.task.ts`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { runTool, runTools } from "../../Tool.task.ts"
import { tools } from "../../Tools.data.ts"
import { checkEffectProjects } from "./EffectProjects.check.ts"

/** `--fix`: write the repair instead of reporting. */
const fix = Flag.Boolean("fix").pipe(
  Flag.withDescription("Repair what the rule finds, then format the files, instead of reporting it"),
  Flag.withDefault(false)
)

/**
 * `laws configs`: type-check the repository configuration, verify Effect diagnostics cover its TypeScript files and
 * refuse a Worker's project that loads the browser's DOM library without declaring it.
 * The Effect pass runs even when the configuration's type-check fails, so one compiler error never hides the rest.
 *
 * @category programs
 */
export const configsCommand = Command.make("configs", {}, () =>
  runTool(tools.configsCheck).pipe(
    Effect.exit,
    Effect.flatMap((configs) => checkEffectProjects().pipe(Effect.andThen(configs)))
  )
).pipe(
  Command.withShortDescription(
    "Type-check the root configuration files, verify Effect diagnostics across the repository and keep the DOM library out of the Workers"
  ),
  Command.withDescription(
    "Type-check the root configuration files and verify Effect diagnostics across the repository. It also lists what each project compiles and refuses a Worker's project (one that reads `@cloudflare/workers-types`) that loads the browser's DOM library without declaring it, naming the file that brings it in: `document` would pass its type-check and fail when the Worker runs. `tsconfig.config.json`, the configuration files Node runs, is the one exemption."
  ),
  example({
    does: "Type-checks the root configuration files, verifies Effect diagnostics across the repository and names any file that gives a Worker's project the DOM library"
  })
)

/**
 * Reject a runtime import path that leads back to its starting module.
 *
 * @category programs
 */
export const cyclesCommand = Command.make("cycles", {}, () => runTool(tools.cyclesCheck)).pipe(
  Command.withDescription("Check for circular imports with Oxlint"),
  example({ does: "Reports circular imports across the workspace" })
)

/**
 * `laws format`: every file as oxfmt writes it; nothing is written.
 *
 * @category programs
 */
export const formatCommand = Command.make("format", {}, () => runTool(tools.formatCheck)).pipe(
  Command.withDescription("Every file is as oxfmt writes it (oxfmt --check); nothing is written"),
  example({ does: "Checks that every file is as oxfmt writes it, and writes nothing" })
)

/**
 * `laws sort-imports`: the names in an import's braces in order; `--fix` sorts them and formats.
 *
 * @category programs
 */
export const sortImportsCommand = Command.make("sort-imports", { fix }, ({ fix }) =>
  fix ? runTools([tools.sortImportsFix, tools.format]) : runTool(tools.sortImportsCheck)
).pipe(
  Command.withDescription("The names in an import's braces are sorted, case first; --fix sorts them and formats"),
  examples([
    { does: "Checks that the names in every import's braces are sorted" },
    { words: "--fix", does: "Sorts the names in every import's braces, then formats" }
  ])
)

/**
 * `laws type-imports`: every type-only import its own `import type`; `--fix` rewrites them and formats.
 *
 * @category programs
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
  ])
)
