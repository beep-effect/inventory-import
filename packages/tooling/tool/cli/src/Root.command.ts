/**
 * The root command, `beep`: one group per kind of rule, the three commands that keep what is derived in step,
<<<<<<< HEAD
 * `lint fix` (`bun run lint:fix`), `patches`, `decisions` (the list of them, and a frozen log's added entries moved
 * to files), `pr` (a pull request with its provenance footer), `hook` (the guard Claude Code's hook on Bash runs),
 * `release`, `mutants`, a domain package's mutants, and `infra`, the owner's setup before a first deploy.
=======
 * `patches`, `decisions` (the list of them, and a frozen log's added entries moved to files), `pr` (a pull request with
 * its provenance footer), `hook` (the checks Claude Code's hooks run around a tool call), `release`, `mutants`, a domain package's
 * mutants, and
 * `infra`, the owner's setup before a first deploy.
>>>>>>> origin/main
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

import { checkCommand } from "./commands/Check/Check.command.ts"
import { configSyncCommand } from "./commands/ConfigSync/ConfigSync.command.ts"
import { createPackageCommand } from "./commands/CreatePackage/CreatePackage.command.ts"
import { decisionsCommand } from "./commands/Decisions/Decisions.command.ts"
import { depsCommand } from "./commands/Deps/Deps.command.ts"
import { docsCommand } from "./commands/Docs/Docs.command.ts"
import { effectIdiomsCommand } from "./commands/EffectIdioms/EffectIdioms.command.ts"
import { hookCommand } from "./commands/Hook/Hook.command.ts"
import { infraCommand } from "./commands/Infra/Infra.command.ts"
import { lawsCommand } from "./commands/Laws/Laws.command.ts"
import { lintCommand } from "./commands/Lint/Lint.command.ts"
import { mutantsCommand } from "./commands/Mutants/Mutants.command.ts"
import { patchesCommand } from "./commands/Patches/Patches.command.ts"
import { prCommand } from "./commands/Pr/Pr.command.ts"
import { qualityCommand } from "./commands/Quality/Quality.command.ts"
import { releaseCommand } from "./commands/Release/Release.command.ts"
import { schemaIdiomsCommand } from "./commands/SchemaIdioms/SchemaIdioms.command.ts"
import { scratchCommand } from "./commands/Scratch/Scratch.command.ts"
import { vendorCommand } from "./commands/Vendor/Vendor.command.ts"
import { versionSyncCommand } from "./commands/VersionSync/VersionSync.command.ts"

/**
 * `beep <group> <command>`.
 *
 * @category commands
 */
export const rootCommand = Command.make("beep").pipe(
  Command.withDescription("The repository's own rules, as commands"),
  Command.withSubcommands([
    checkCommand,
    configSyncCommand,
    createPackageCommand,
    decisionsCommand,
    depsCommand,
    docsCommand,
    hookCommand,
    infraCommand,
    lawsCommand,
    lintCommand,
    mutantsCommand,
    patchesCommand,
    prCommand,
    qualityCommand,
    releaseCommand,
    schemaIdiomsCommand,
    effectIdiomsCommand,
    scratchCommand,
    vendorCommand,
    versionSyncCommand
  ])
)
