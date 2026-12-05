/**
 * `config-sync`: the lists and paths that repeat what the workspaces say, written from them.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { SyncFinding } from "../../Sync.schema.ts"
import { bunInstall } from "../Scratch/Scratch.task.ts"
import { configSync } from "./ConfigSync.task.ts"

const check = Flag.Boolean("check").pipe(
  Flag.withDescription("Name what differs and fail, and write nothing"),
  Flag.withDefault(false)
)
const dryRun = Flag.Boolean("dry-run").pipe(
  Flag.withDescription("Say what would be written, and write nothing"),
  Flag.withDefault(false)
)

/**
 * `config-sync [--check | --dry-run]`: writes the derived configuration, or only compares it.
 *
 * @category programs
 */
export const configSyncCommand = Command.make("config-sync", { check, dryRun }, (flags) =>
  Effect.flatMap(
    configSync(flags.dryRun ? "DryRun" : flags.check ? "Check" : "Write", bunInstall),
    emit(SyncFinding.syncSentence)
  )
).pipe(
  Command.withShortDescription(
    "Write the configuration that follows from the workspaces: syncpack's sources, tsconfig references, each package's scripts, the paths that depend on a package's depth"
  ),
  Command.withDescription(
    "Write the configuration that follows from the workspaces: syncpack's sources and its list of the catalog's names, tsconfig references, each package's scripts, the paths that depend on a package's depth; say when a root task of `turbo.json` has no script, when an entry of the catalog that `.syncpackrc.json` pins exact is written as a range, and when `drizzle-kit` is not at `drizzle-orm`'s version or `@better-auth/drizzle-adapter` or `@better-auth/core` not at `better-auth`'s; and install when it wrote a package.json. `config-sync:check` (`--check`) only compares, `-- --dry-run` lists what would be written."
  ),
  examples([
    { does: "Writes the configuration that follows from the workspaces" },
    { words: "--check", does: "Names what differs and fails, and writes nothing" }
  ])
)
