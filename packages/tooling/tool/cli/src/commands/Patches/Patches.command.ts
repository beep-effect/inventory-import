/**
 * `patches`: the repository's patches to its dependencies (Patching a dependency). One file a defect, each with a header
 * and a test that fails without it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"

import { example } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { PatchesBuildFinding, patchesBuild } from "./PatchesBuild.task.ts"
import { PatchesCarryFinding, patchesCarry } from "./PatchesCarry.task.ts"
import { PatchesCheckFinding, patchesCheck } from "./PatchesCheck.check.ts"
import { PatchesInstalledFinding, patchesInstalled } from "./PatchesInstalled.check.ts"
import { PatchesProveFinding, patchesProve } from "./PatchesProve.task.ts"

/**
 * `patches check`: every patch has its header and test, is for what is installed, applies, and is installed.
 *
 * @category programs
 */
export const patchesCheckCommand = Command.make("check", {}, () =>
  Effect.flatMap(patchesCheck(), emit(PatchesCheckFinding.patchesCheckSentence))
).pipe(
  Command.withShortDescription(
    "Every patch has its header and its test, is for what bun.lock holds, applies, and is what is installed"
  ),
  Command.withDescription(
    "Every patch to a dependency has its header and a test of its own, is for what bun.lock holds, applies, and is what is installed (`docs/patches.md`)"
  ),
  example({
    does: "Checks every patch's header and test, that it applies to what bun.lock holds, and that it is installed"
  })
)

/**
 * `patches build`: writes the file bun reads for each package from the package's patches.
 *
 * @category programs
 */
export const patchesBuildCommand = Command.make("build", {}, () =>
  Effect.flatMap(patchesBuild(), emit(PatchesBuildFinding.patchesBuildSentence))
).pipe(
  Command.withDescription("Write the file bun reads for each patched package from the package's patches"),
  example({ does: "Writes the file bun reads for each patched package" })
)

/**
 * `patches installed`: what is installed holds what every registered patch writes. Every run of code waits for it.
 *
 * @category programs
 */
export const patchesInstalledCommand = Command.make("installed", {}, () =>
  Effect.flatMap(patchesInstalled(), emit(PatchesInstalledFinding.patchesInstalledSentence))
).pipe(
  Command.withShortDescription("What is in node_modules holds what every registered patch writes"),
  Command.withDescription(
    "What is in node_modules holds what every registered patch writes; every task that runs code waits until it does (`docs/patches.md`)"
  ),
  example({ does: "Checks that node_modules holds what every registered patch writes" })
)

/**
 * `patches prove`: each patch's test fails when it is run with that one patch left out.
 *
 * @category programs
 */
export const patchesProveCommand = Command.make("prove", {}, () =>
  Effect.flatMap(patchesProve(), emit(PatchesProveFinding.patchesProveSentence))
).pipe(
  Command.withShortDescription(
    "Each patch's test fails when it is run beside the package with that one patch left out and the others applied"
  ),
  Command.withDescription(
    "Every patch is needed: each patch's test fails when it is run beside the package with that one patch left out and the others applied (`docs/patches.md`)"
  ),
  example({ does: "Checks that each patch's test fails with that one patch left out" })
)

/**
 * `patches carry`: after a re-pin's new files, carries each kept package's patches to its new file, or stops.
 *
 * @category programs
 */
export const patchesCarryCommand = Command.make("carry", {}, () =>
  Effect.flatMap(patchesCarry(), emit(PatchesCarryFinding.patchesCarrySentence))
).pipe(
  Command.withDescription(
    "Carry the patches of a kept package to the file it is now redirected to, or stop on one that does not apply"
  ),
  example({ does: "Carries a kept package's patches to the file it is now redirected to" })
)

/**
 * The `patches` group.
 *
 * @category programs
 */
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
