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
import { syncSentence } from "../../Sync.schema.ts"
import { CommandsRow, CommandsRows } from "../Docs/CommandsPage.schema.ts"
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

/** `config-sync [--check | --dry-run]`: writes the derived configuration, or only compares it. */
export const configSyncCommand = Command.make("config-sync", { check, dryRun }, (flags) =>
  Effect.flatMap(configSync(flags.dryRun ? "dry-run" : flags.check ? "check" : "write", bunInstall), emit(syncSentence))
).pipe(
  Command.withDescription(
    "Write the configuration that follows from the workspaces: syncpack's sources, tsconfig references, each package's scripts, the paths that depend on a package's depth"
  ),
  examples([
    { does: "Writes the configuration that follows from the workspaces" },
    { words: "--check", does: "Names what differs and fails, and writes nothing" }
  ]),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run config-sync`",
      does: "Writes what follows from the workspaces: syncpack's sources and its list of the catalog's names, tsconfig references, each package's scripts, the paths that depend on a package's depth, and says when a root task of `turbo.json` has no script, when an entry of the catalog that `.syncpackrc.json` pins exact is written as a range, and when `drizzle-kit` is not at `drizzle-orm`'s version or `@better-auth/drizzle-adapter` not at `better-auth`'s; installs when it wrote a package.json. `config-sync:check` only compares, `-- --dry-run` lists what would be written"
    }),
    CommandsRow.make({
      table: "check",
      command: "`config-sync:check`",
      does: "The configuration that follows from the workspaces, and the exact pins of the root's catalog"
    })
  ])
)
