/**
 * `vendor`: the kit packages copied from beep-effect, and the proof that they still are what was copied; and
 * `vendor alchemy`, the Alchemy packages kept as files (`../Alchemy/Alchemy.command.ts`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { alchemyCommand } from "../Alchemy/Alchemy.command.ts"
import { CommandsRow, CommandsRows } from "../Docs/CommandsPage.schema.ts"
import { vendorCheck, vendorCheckSentence } from "./VendorCheck.check.ts"
import { vendorSync, vendorSyncSentence } from "./VendorSync.task.ts"

const source = Flag.Directory("source").pipe(
  Flag.withDescription("A beep-effect checkout: every recorded source hash is also compared with it"),
  Flag.optional
)

/** `vendor check`: every vendored file still matches its recorded hash. */
export const vendorCheckCommand = Command.make("check", { source }, (flags) =>
  Effect.flatMap(vendorCheck(flags.source), emit(vendorCheckSentence))
).pipe(
  Command.withDescription("Every vendored kit file still matches the hash recorded when it was copied"),
  examples([
    { does: "Checks every vendored kit file against the hash recorded when it was copied" },
    { words: "--source ../beep-effect", does: "Also compares every recorded source hash with that checkout" }
  ]),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`vendor:check`",
      does: "The vendored-kit hash check"
    })
  ])
)

const from = Flag.Directory("from").pipe(Flag.withDescription("The beep-effect checkout to copy from"))
const commit = Flag.String("commit").pipe(
  Flag.withDescription("The commit to copy at; the checkout's HEAD when not given"),
  Flag.optional
)

/** `vendor sync --from <checkout> [--commit <sha>]`: copies the used subset of the kit and records its hashes. */
export const vendorSyncCommand = Command.make("sync", { from, commit }, (flags) =>
  Effect.flatMap(vendorSync(flags.from, flags.commit), emit(vendorSyncSentence))
).pipe(
  Command.withDescription("Copy the used subset of beep-effect's kit packages from one commit, and record it"),
  example({
    words: "--from ../beep-effect",
    does: "Copies the kit's used subset from that checkout's HEAD, and records it"
  })
)

/** The `vendor` group. */
export const vendorCommand = Command.make("vendor").pipe(
  Command.withDescription("The kit packages vendored from beep-effect, and the Alchemy packages kept as files"),
  example({ words: "--help", does: "Lists the vendored packages' commands" }),
  Command.withSubcommands([vendorCheckCommand, vendorSyncCommand, alchemyCommand])
)
