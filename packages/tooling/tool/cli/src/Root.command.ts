/**
 * The root command, `beep`: one group per kind of rule, the three commands that keep what is derived in step,
 * `lint fix` (`bun run lint:fix`), `leftovers` (what the commands left on the host), `patches`, `decisions` (the list
 * of them, and a frozen log's added entries moved to files), `changes census` (the classes of the paths commits
 * changed), `commits check` (a range's messages against what each commit changed), `conflicts census` (where merges
 * conflicted, by kind of file), `goals done` (whether a goal is complete on main), `pr` (pull request provenance),
 * `hook` (the checks Claude Code runs around a tool call), `ci` (the workflows' steps), `release`, `mutants`, and
 * `infra` (the owner's setup before a first deploy); and `app` and `ontology`, which hand their words to those CLIs.
 *
 * @packageDocumentation
 */

import * as Command from "effect/cli/Command"

import { examples } from "./Door.data.ts"
import { cacheCommand } from "./commands/Cache/Cache.command.ts"
import { changesCommand } from "./commands/Changes/Changes.command.ts"
import { checkCommand } from "./commands/Check/Check.command.ts"
import { ciCommand } from "./commands/Ci/Ci.command.ts"
import { commitsCommand } from "./commands/Commits/Commits.command.ts"
import { configSyncCommand } from "./commands/ConfigSync/ConfigSync.command.ts"
import { conflictsCommand } from "./commands/Conflicts/Conflicts.command.ts"
import { createPackageCommand } from "./commands/CreatePackage/CreatePackage.command.ts"
import { decisionsCommand } from "./commands/Decisions/Decisions.command.ts"
import { depsCommand } from "./commands/Deps/Deps.command.ts"
import { docsCommand } from "./commands/Docs/Docs.command.ts"
import { effectIdiomsCommand } from "./commands/EffectIdioms/EffectIdioms.command.ts"
import {
  agentsCommand,
  appCommand,
  knowledgeCommand,
  mapCommand,
  ontologyCommand
} from "./commands/Forward/Forward.command.ts"
import { goalsCommand } from "./commands/Goals/Goals.command.ts"
import { guardCommand } from "./commands/Guard/Guard.command.ts"
import { hookCommand } from "./commands/Hook/Hook.command.ts"
import { i18nCommand } from "./commands/I18n/I18n.command.ts"
import { infraCommand } from "./commands/Infra/Infra.command.ts"
import { lawsCommand } from "./commands/Laws/Laws.command.ts"
import { leftoversCommand } from "./commands/Leftovers/Leftovers.command.ts"
import { lintCommand } from "./commands/Lint/Lint.command.ts"
import { manifestsCommand } from "./commands/Manifests/Manifests.command.ts"
import { mutantsCommand } from "./commands/Mutants/Mutants.command.ts"
import { orchestratorCommand } from "./commands/Orchestrator/Orchestrator.command.ts"
import { patchesCommand } from "./commands/Patches/Patches.command.ts"
import { prCommand } from "./commands/Pr/Pr.command.ts"
import { pushCommand } from "./commands/Pr/Push.command.ts"
import { purgeCommand } from "./commands/Purge/Purge.command.ts"
import { qualityCommand } from "./commands/Quality/Quality.command.ts"
import { quickBooksOnlineCommand } from "./commands/QuickBooksOnline/QuickBooksOnline.command.ts"
import { releaseCommand } from "./commands/Release/Release.command.ts"
import { scriptsCommand } from "./commands/RootScripts/RootScripts.command.ts"
import { schemaIdiomsCommand } from "./commands/SchemaIdioms/SchemaIdioms.command.ts"
import { scratchCommand } from "./commands/Scratch/Scratch.command.ts"
import { secretsCommand } from "./commands/Secrets/Secrets.command.ts"
import { vendorCommand } from "./commands/Vendor/Vendor.command.ts"
import { versionSyncCommand } from "./commands/VersionSync/VersionSync.command.ts"

/**
 * `beep <group> <command>`.
 *
 * @category programs
 */
export const rootCommand = Command.make("beep").pipe(
  Command.withShortDescription("The repository's own rules, as commands"),
  Command.withDescription(
    "The repository's own rules, as commands, each run by hand: `bun run beep laws boundaries`, `bun run beep quality ceilings`, `bun run beep vendor check`; `--help` on any of them lists its flags. `bun run check` runs them all under their root script names (`boundaries:check`, `vendor:check` and the rest)."
  ),
  examples([
    { words: "--help", does: "Lists every group, the app's and the ontology's among them" },
    { words: "laws boundaries", does: "Runs one law by hand" }
  ]),
  Command.withSubcommands([
    agentsCommand,
    appCommand,
    cacheCommand,
    changesCommand,
    checkCommand,
    ciCommand,
    commitsCommand,
    configSyncCommand,
    conflictsCommand,
    createPackageCommand,
    decisionsCommand,
    depsCommand,
    docsCommand(() => tree),
    goalsCommand,
    guardCommand,
    hookCommand,
    i18nCommand,
    infraCommand,
    knowledgeCommand,
    lawsCommand,
    leftoversCommand,
    lintCommand,
    manifestsCommand,
    mutantsCommand,
    mapCommand,
    ontologyCommand,
    orchestratorCommand,
    patchesCommand,
    prCommand,
    purgeCommand,
    pushCommand,
    qualityCommand,
    quickBooksOnlineCommand,
    releaseCommand,
    schemaIdiomsCommand,
    effectIdiomsCommand,
    scratchCommand,
    secretsCommand,
    scriptsCommand,
    vendorCommand,
    versionSyncCommand
  ])
)

/** The tree as the `docs` group reads it when one of its commands runs: the page is written from every command. */
const tree: Command.Command.Any = rootCommand
