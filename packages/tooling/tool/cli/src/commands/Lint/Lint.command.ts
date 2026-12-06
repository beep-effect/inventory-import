/**
 * `beep lint`: the lint's fixers as one command. `fix` is `bun run lint:fix`.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { SafeFixes } from "../Fix/SafeFixes.service.ts"
import { lintFix, lintFixStaged, stagedStopped } from "./LintFix.task.ts"

const full = Flag.Boolean("full").pipe(
  Flag.withDescription("Fix every file git knows, not only the files changed since HEAD"),
  Flag.withDefault(false)
)

const staged = Flag.Boolean("staged").pipe(
  Flag.withDescription(
    "The pre-commit hook's run: fix the wholly staged files, add the fixes to the commit, never fail (--full is ignored)"
  ),
  Flag.withDefault(false)
)

/**
 * Applies the laws' safe fixes to the changed files, repairs their Effect and path imports, applies oxlint's fixes, the
 * lint's and the two import laws', then oxfmt; `--staged` does it to the staged files for the pre-commit hook and adds the fixes to the commit.
 *
 * @category programs
 */
export const lintFixCommand = Command.make("fix", { full, staged }, (flags) =>
  flags.staged
    ? lintFixStaged(SafeFixes.layer).pipe(Effect.catchTag("RepoError", stagedStopped))
    : lintFix({ full: flags.full, safeFixes: SafeFixes.layer })
).pipe(
  Command.withShortDescription(
    "the laws' safe fixes, laws imports --write, Effect pipe suggestions, oxlint --fix (each package's lint, type-imports, sort-imports), then oxfmt, over the files changed since HEAD and the untracked ones; --full for every file, --staged for the pre-commit hook"
  ),
  Command.withDescription(
    "Repair what the lint and the import laws can repair, then format, over the files changed since `HEAD` (staged or not) and the untracked ones: the laws' safe fixes (each code file a law with a safe fix reads, fixed to its fixed point and written once; a law's fix leaves a file that law's ledger holds places for, for a person or a sweep, while the file's other laws fix it, and a file a fix could not finish is named and left as it was), then the imports law's repair (`laws imports --write`: each Effect import from its own path under its one name, and the paths of `docs/standards/imports.md`), then missedPipeableOpportunity suggestions until overlapping fixes settle, then oxlint `--fix` with each package's own config, then the `type-imports` and `sort-imports` configs, then oxfmt. With nothing changed it says so and does nothing; `--full` (`bun run lint:fix -- --full`) takes every file git knows. Every step runs even when one fails; what it cannot fix is printed and it exits 1. `--staged` is the pre-commit hook's run (`lefthook.yml`): the same fixes over the staged files whose working copy is the staged one, added to the commit; a partially staged file is named and left alone, a merge being committed is left alone, and it never fails the commit. It is beep-effect's `lint:fix` (`biome check --write` on the changed files) for oxlint and oxfmt"
  ),
  examples([
    { does: "Fixes and formats the files changed since HEAD and the untracked ones" },
    { words: "--full", does: "Fixes and formats every file git knows" },
    { words: "--staged", does: "Fixes and formats the wholly staged files and adds the fixes to the commit" }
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
