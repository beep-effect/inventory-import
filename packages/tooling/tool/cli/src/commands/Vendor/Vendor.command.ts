/**
 * `vendor`: the kit packages copied from beep-effect, and the proof that they still are what was copied; and
 * `vendor alchemy`, whether the installed Alchemy release holds every block the code imports
 * (`../Alchemy/Alchemy.command.ts`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { alchemyCommand } from "../Alchemy/Alchemy.command.ts"
import { VendorCheckFinding, vendorCheck } from "./VendorCheck.check.ts"
import { VendorSyncFinding, vendorSync } from "./VendorSync.task.ts"

const source = Flag.Directory("source").pipe(
  Flag.withDescription("A beep-effect checkout: every recorded source hash is also compared with it"),
  Flag.optional
)

/**
 * `vendor check`: every vendored file still matches its recorded hash.
 *
 * @category programs
 */
export const vendorCheckCommand = Command.make("check", { source }, (flags) =>
  flags.source.pipe(vendorCheck, Effect.flatMap(emit(VendorCheckFinding.vendorCheckSentence)))
).pipe(
  Command.withDescription("Every vendored kit file still matches the hash recorded when it was copied"),
  examples([
    { does: "Checks every vendored kit file against the hash recorded when it was copied" },
    { words: "--source ../beep-effect", does: "Also compares every recorded source hash with that checkout" }
  ])
)

const from = Flag.Directory("from").pipe(Flag.withDescription("The beep-effect checkout to copy from"))
const commit = Flag.String("commit").pipe(
  Flag.withDescription("The commit to copy at; the checkout's HEAD when not given"),
  Flag.optional
)

/**
 * `vendor sync --from <checkout> [--commit <sha>]`: copies the used subset of the kit and records its hashes.
 *
 * @category programs
 */
export const vendorSyncCommand = Command.make("sync", { from, commit }, (flags) =>
  Effect.flatMap(vendorSync(flags.from, flags.commit), emit(VendorSyncFinding.vendorSyncSentence))
).pipe(
  Command.withDescription("Copy the used subset of beep-effect's kit packages from one commit, and record it"),
  example({
    words: "--from ../beep-effect",
    does: "Copies the kit's used subset from that checkout's HEAD, and records it"
  })
)

/**
 * The `vendor` group.
 *
 * @category programs
 */
export const vendorCommand = Command.make("vendor").pipe(
  Command.withDescription(
    "The kit packages vendored from beep-effect, and whether the installed Alchemy release holds every block the code imports"
  ),
  example({ words: "--help", does: "Lists the vendored packages' commands" }),
  Command.withSubcommands([vendorCheckCommand, vendorSyncCommand, alchemyCommand])
)
