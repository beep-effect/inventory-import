/**
 * `mutants record --from <folder>`: writes what comparing runs saw into the packages' mutants files
 * (`MutantRecord.task.ts`).
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import type { Line } from "../../Report.schema.ts"
import { emit } from "../../Report.schema.ts"
import { recordMutants } from "./MutantRecord.task.ts"

const from = Flag.String("from").pipe(
  Flag.withDescription(
    "The folder holding the runs' observed.json files, at any depth: .scratch, or downloaded results"
  )
)
const raise = Flag.Boolean("raise").pipe(
  Flag.withDescription("Also record as held by a rule each mutant a story held, where a rule was violated too"),
  Flag.withDefault(false)
)

/**
 * `mutants record`.
 *
 * @category programs
 */
export const recordMutantsCommand = Command.make("record", { from, raise }, (flags) =>
  Effect.flatMap(recordMutants(flags), emit(identity<Line>))
).pipe(
  Command.withShortDescription("Write what comparing runs saw into the packages' mutants files"),
  Command.withDescription(
    "Write what runs with `--judge compare` saw into each package's `mutants/mutants.json`: the stories that failed for a mutant a story holds, each after its file's name, and the seconds its recorded evidence took, by which a night's parts are dealt. A mutant no run saw keeps its record. The files need formatting before a commit."
  ),
  examples([
    { words: "--from .scratch", does: "Records what the comparing runs in this checkout saw" },
    { words: "--from .scratch/observed --raise", does: "Records downloaded results, and raises the improved mutants" }
  ])
)
