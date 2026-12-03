/**
 * `version-sync`: every version and date written in more than one place, held equal to its one source.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { modeOf, syncSentence } from "../../Sync.schema.ts"
import { CommandsRow, CommandsRows } from "../Docs/CommandsPage.schema.ts"
import { versionSync } from "./VersionSync.task.ts"

const write = Flag.Boolean("write").pipe(
  Flag.withDescription("Rewrite every place that differs from its source"),
  Flag.withDefault(false)
)
const dryRun = Flag.Boolean("dry-run").pipe(
  Flag.withDescription("Say what --write would rewrite, and write nothing"),
  Flag.withDefault(false)
)

/** `version-sync [--write | --dry-run]`: names every place that differs from its source, or rewrites it. */
export const versionSyncCommand = Command.make("version-sync", { write, dryRun }, (flags) =>
  Effect.flatMap(versionSync(modeOf(flags)), emit(syncSentence))
).pipe(
  Command.withDescription(
    "Every version and date written in more than one place equals its one source: bun, Node, Effect, the tools, Alchemy, the compatibility date"
  ),
  examples([
    { does: "Checks that every version and date written twice equals its one source" },
    { words: "--write", does: "Rewrites every place that differs from its source" }
  ]),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run version-sync`",
      does: "Names every place where a version or a date differs from its one source (`.bun-version`, `engines.node`, the `effect` the packages state, the app's `wrangler.jsonc` and the rest) and fails. `-- --write` rewrites them, `-- --dry-run` lists what would be written. `docs/sync-commands.md` has every source and what is left alone"
    }),
    CommandsRow.make({
      table: "check",
      command: "`version-sync`",
      does: "Every version written in more than one place equal to its one source"
    })
  ])
)
