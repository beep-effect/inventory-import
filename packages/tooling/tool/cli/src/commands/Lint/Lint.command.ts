/**
 * `beep lint`: the lint's fixers as one command. `fix` is `bun run lint:fix`.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { lintFix } from "./LintFix.task.ts"

const full = Flag.Boolean("full").pipe(
  Flag.withDescription("Fix every file git knows, not only the files changed since HEAD"),
  Flag.withDefault(false)
)

/** Applies oxlint's fixes, the lint's and the two import laws', then oxfmt, to the changed files. */
export const lintFixCommand = Command.make("fix", { full }, ({ full }) => lintFix(full)).pipe(
  Command.withDescription(
    "oxlint --fix (each package's lint, type-imports, sort-imports), then oxfmt, over the files changed since HEAD and the untracked ones; --full for every file"
  )
)

/** The lint's commands. */
export const lintCommand = Command.make("lint").pipe(
  Command.withDescription("The lint's fixers"),
  Command.withSubcommands([lintFixCommand])
)
