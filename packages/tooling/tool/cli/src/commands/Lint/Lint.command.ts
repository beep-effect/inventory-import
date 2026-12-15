/**
 * `beep lint`: the lint's fixers as one command. `fix` is `bun run lint:fix`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { safeFixSpecs } from "../Fix/SafeFixes.data.ts"
import { SafeFixes } from "../Fix/SafeFixes.service.ts"
import { SweepFinding, ledgersLowered } from "../Laws/Sweep.check.ts"
import { BoundaryOverrideSyncOutcome, BoundaryRefreshResult } from "./BoundaryOverrides.schema.ts"
import {
  runOxlintWithBoundaryRefresh,
  syncCatalogDomainBoundaryOverrides,
  watchBoundaryManifests
} from "./BoundaryOverrides.task.ts"
import { lintFix, lintFixStaged } from "./LintFix.task.ts"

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
  flags.staged ? lintFixStaged(SafeFixes.layer) : lintFix({ full: flags.full, safeFixes: SafeFixes.layer })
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
 * A sweep of the laws' safe fixes: every file fixed with no ledger guarded, then each of those laws' ledgers lowered
 * to what the tree holds.
 *
 * @category programs
 */
export const lintSweepCommand = Command.make("sweep", {}, () =>
  lintFix({ full: true, safeFixes: SafeFixes.layerSweep }).pipe(
    Effect.andThen(ledgersLowered(safeFixSpecs)),
    Effect.flatMap(emit(SweepFinding.sweepSentence))
  )
).pipe(
  Command.withShortDescription(
    "lint fix --full with the laws' safe fixes applied to the files their ledgers hold too, then those ledgers lowered"
  ),
  Command.withDescription(
    "A sweep: run `lint fix --full` with each law's safe fix applied to the files that law's ledger holds places for too, which `lint fix` and the edit hook leave alone, then lower the ledger of each law with a safe fix to what the tree now holds, never raising one. Its output, committed alone on fresh `main`, is a sweep's pull request (`docs/standards/sweeps.md`)"
  ),
  example({ does: "Fixes every file past the ledgers and lowers the ledgers of the laws with a safe fix" })
)

const traceRefreshResult = BoundaryRefreshResult.match({
  IgnoredPath: () => Effect.void,
  ManifestUnchanged: () => Effect.void,
  ConfigUnchanged: () => Effect.void,
  ConfigUpdated: ({ outcome }) => Console.log(BoundaryOverrideSyncOutcome.syncSentence(outcome).text),
  SkippedUnreadable: ({ path, reason }) => Console.error(`lint boundaries watch WARN  ${path}: ${reason}`)
})

/**
 * Generates or refreshes `packages/catalog/domain/.oxlintrc.json` from the active workspace boundary table.
 *
 * @category programs
 */
export const lintBoundariesSyncCommand = Command.make("sync", {}, () =>
  syncCatalogDomainBoundaryOverrides().pipe(
    Effect.flatMap((outcome) => emit(BoundaryOverrideSyncOutcome.syncSentence)(A.of(outcome))),
    Effect.asVoid
  )
).pipe(
  Command.withShortDescription("write packages/catalog/domain/.oxlintrc.json when its denied-import list changes"),
  Command.withDescription(
    "Generates or updates `packages/catalog/domain/.oxlintrc.json` from the shared workspace boundary helpers (`deniedWorkspaceNamesFor`). Repeated runs compare bytes first and leave file bytes and mtime untouched when nothing changed."
  ),
  example({ does: "Synchronizes the generated catalog-domain Oxlint boundary override" })
)

/**
 * Watches workspace manifests and refreshes `packages/catalog/domain/.oxlintrc.json` when boundary inputs change.
 *
 * @category programs
 */
export const lintBoundariesWatchCommand = Command.make("watch", {}, () =>
  watchBoundaryManifests({ onTrace: traceRefreshResult })
).pipe(
  Command.withShortDescription("watch root and workspace manifests to keep boundary overrides updated"),
  Command.withDescription(
    "Syncs `packages/catalog/domain/.oxlintrc.json` and continuously watches `package.json`, `apps/`, and `packages/` for manifest or workspace-set changes, rewriting the override only when its bytes change."
  ),
  example({ does: "Watches workspace manifests and updates catalog-domain boundary overrides" })
)

/**
 * Starts the wrapped Oxlint language server with live boundary-override synchronization.
 *
 * @category programs
 */
export const lintBoundariesLspCommand = Command.make("lsp", {}, () => runOxlintWithBoundaryRefresh(["--lsp"])).pipe(
  Command.withShortDescription("run oxlint --lsp with live manifest watching and config-change notifications"),
  Command.withDescription(
    "Runs the repository's `oxlint --lsp` wrapper directly on standard input/output while watching workspace manifests and notifying the running language server only when generated override bytes actually change."
  ),
  example({ does: "Starts the wrapped Oxlint LSP server for editor boundary diagnostics" })
)

/**
 * Subcommands managing package-local generated Oxlint boundary overrides.
 *
 * @category programs
 */
export const lintBoundariesCommand = Command.make("boundaries").pipe(
  Command.withShortDescription("sync, watch, or serve package-local Oxlint boundary overrides"),
  Command.withDescription(
    "Synchronizes, watches, and serves package-local Oxlint boundary overrides generated from `laws boundaries`."
  ),
  example({ words: "--help", does: "Lists the boundary override commands" }),
  Command.withSubcommands([lintBoundariesSyncCommand, lintBoundariesWatchCommand, lintBoundariesLspCommand])
)

/**
 * The lint's commands.
 *
 * @category programs
 */
export const lintCommand = Command.make("lint").pipe(
  Command.withDescription("The lint's fixers and generated boundary overrides"),
  example({ words: "--help", does: "Lists the lint's commands" }),
  Command.withSubcommands([lintFixCommand, lintSweepCommand, lintBoundariesCommand])
)
