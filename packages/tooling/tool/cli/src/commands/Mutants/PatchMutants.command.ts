/**
 * `mutants patches [--only <keys>] [--list]`: run each registered dependency patch mutation against
 * its regression tests in a copy (`PatchMutants.task.ts`; the guide "Patching a dependency"). The package's
 * `mutants` line runs it, from `@inventory/patches`.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { patchMutantsLine } from "./PatchMutants.rules.ts"
import type { PatchMutantsFinding } from "./PatchMutants.schema.ts"
import { patchMutants } from "./PatchMutants.task.ts"

const only = Flag.String("only").pipe(Flag.withDescription("The mutants named, keys comma-separated"), Flag.optional)
const list = Flag.Boolean("list").pipe(
  Flag.withDescription("The mutants, one a line, and nothing run"),
  Flag.withDefault(false)
)

/** Every line goes to standard output, as the script printed it. */
const said = (finding: PatchMutantsFinding) => Console.log(patchMutantsLine(finding))

/**
 * `mutants patches`.
 *
 * @category programs
 */
export const patchMutantsCommand = Command.make("patches", { only, list }, (flags) => patchMutants(flags, said)).pipe(
  Command.withShortDescription("Check that dependency patch tests detect changes to the patched behavior"),
  Command.withDescription(
    "Run each mutation registered in a dependency patch's `mutants.json` against that patch's tests in a copy of the installed package. Use `--list` to see the available keys or `--only <keys>` to select mutations. Exit 1 means a mutation passed the tests. Exit 2 means the unchanged copy failed. See `docs/patches.md`."
  ),
  examples([
    { does: "Runs all registered dependency patch mutations" },
    { words: "--list", does: "Lists those mutants, and runs nothing" }
  ])
)
