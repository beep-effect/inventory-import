/**
 * `mutants patches [--only <keys>] [--list]`: the mutants of the patches that teach the prover something, each one
 * wrong reading run against its patch's test in a copy (`PatchMutants.task.ts`; docs/patches.md). The package's
 * `mutants` line runs it, from `packages/patches`.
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
  Command.withShortDescription(
    "Run the mutants of the patches to the prover (packages/patches), each one wrong reading in a copy of the package"
  ),
  Command.withDescription(
    "Run the mutants of the patches that teach the prover something (`packages/patches`, `docs/patches.md`): each wrong reading in its `mutants.json`, run against its patch's test in a copy of the installed package; `--only <keys>`, `--list`. The package's `mutants` line runs it (`bun run --cwd packages/patches mutants`). Exit 1 when one is not held, 2 when an unchanged copy does not pass"
  ),
  examples([
    { does: "Runs every mutant of the patches to the prover" },
    { words: "--list", does: "Lists those mutants, and runs nothing" }
  ])
)
