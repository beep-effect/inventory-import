/**
 * `patches`: the repository's patches to its dependencies (docs/patches.md). One file a defect, each with a header
 * and a test that fails without it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"

import { example } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { CommandsRow, CommandsRows } from "../Docs/CommandsPage.schema.ts"
import { patchesBuild, patchesBuildSentence } from "./PatchesBuild.task.ts"
import { patchesCarry, patchesCarrySentence } from "./PatchesCarry.task.ts"
import { patchesCheck, patchesCheckSentence } from "./PatchesCheck.check.ts"
import { patchesInstalled, patchesInstalledSentence } from "./PatchesInstalled.check.ts"
import { patchesProve, patchesProveSentence } from "./PatchesProve.task.ts"

/** `patches check`: every patch has its header and test, is for what is installed, applies, and is installed. */
export const patchesCheckCommand = Command.make("check", {}, () =>
  Effect.flatMap(patchesCheck(), emit(patchesCheckSentence))
).pipe(
  Command.withDescription(
    "Every patch has its header and its test, is for what bun.lock holds, applies, and is what is installed"
  ),
  example({
    does: "Checks every patch's header and test, that it applies to what bun.lock holds, and that it is installed"
  }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`patches:check`",
      does: "Every patch to a dependency with its header and a test of its own, for what is installed (`docs/patches.md`)"
    })
  ])
)

/** `patches build`: writes the file bun reads for each package from the package's patches. */
export const patchesBuildCommand = Command.make("build", {}, () =>
  Effect.flatMap(patchesBuild(), emit(patchesBuildSentence))
).pipe(
  Command.withDescription("Write the file bun reads for each patched package from the package's patches"),
  example({ does: "Writes the file bun reads for each patched package" })
)

/** `patches installed`: what is installed holds what every registered patch writes. Every run of code waits for it. */
export const patchesInstalledCommand = Command.make("installed", {}, () =>
  Effect.flatMap(patchesInstalled(), emit(patchesInstalledSentence))
).pipe(
  Command.withDescription("What is in node_modules holds what every registered patch writes"),
  example({ does: "Checks that node_modules holds what every registered patch writes" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`patches:installed`",
      does: "Every task that runs code waits until what is installed holds the patches (`docs/patches.md`)"
    })
  ])
)

/** `patches prove`: each patch's test fails when it is run with that one patch left out. */
export const patchesProveCommand = Command.make("prove", {}, () =>
  Effect.flatMap(patchesProve(), emit(patchesProveSentence))
).pipe(
  Command.withDescription(
    "Each patch's test fails when it is run beside the package with that one patch left out and the others applied"
  ),
  example({ does: "Checks that each patch's test fails with that one patch left out" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`patches:prove`",
      does: "Every patch needed: its test fails with that one patch left out (`docs/patches.md`)"
    })
  ])
)

/** `patches carry`: after a re-pin's new files, carries each kept package's patches to its new file, or stops. */
export const patchesCarryCommand = Command.make("carry", {}, () =>
  Effect.flatMap(patchesCarry(), emit(patchesCarrySentence))
).pipe(
  Command.withDescription(
    "Carry the patches of a kept package to the file it is now redirected to, or stop on one that does not apply"
  ),
  example({ does: "Carries a kept package's patches to the file it is now redirected to" })
)

/** The `patches` group. */
export const patchesCommand = Command.make("patches").pipe(
  Command.withDescription("The repository's patches to its dependencies"),
  example({ words: "--help", does: "Lists the patches' commands" }),
  Command.withSubcommands([
    patchesBuildCommand,
    patchesCarryCommand,
    patchesCheckCommand,
    patchesInstalledCommand,
    patchesProveCommand
  ])
)
