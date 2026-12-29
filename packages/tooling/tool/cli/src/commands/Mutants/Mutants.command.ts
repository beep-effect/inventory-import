/**
 * `mutants <package>`: a domain package's mutants, each one change to its source that its proof or its stories must
 * notice, run in copies of the package (`Mutants.task.ts`; the catalog's mutants note, Mutants of the review's model).
 * `mutants patches` runs the patches' mutants instead (`PatchMutants.command.ts`), and `mutants record` writes what
 * comparing runs saw into the mutants files (`MutantRecord.command.ts`).
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { recordMutantsCommand } from "./MutantRecord.command.ts"
import { JudgeMode } from "./Mutants.schema.ts"
import type { MutantsFinding } from "./Mutants.task.ts"
import { MutantsFinding as MutantsFindingSchema, mutants } from "./Mutants.task.ts"
import { patchMutantsCommand } from "./PatchMutants.command.ts"

const folder = Argument.String("package").pipe(
  Argument.withDescription("The domain package's folder, from where the command is run: packages/catalog/domain, or .")
)
const all = Flag.Boolean("all").pipe(Flag.withDescription("Every mutant"), Flag.withDefault(false))
const sample = Flag.Boolean("sample").pipe(
  Flag.withDescription("The package's sample, named in its mutants file"),
  Flag.withDefault(false)
)
const list = Flag.Boolean("list").pipe(
  Flag.withDescription("The mutants, one a line, and nothing run"),
  Flag.withDefault(false)
)
const only = Flag.String("only").pipe(Flag.withDescription("The mutants named, keys comma-separated"), Flag.optional)
const except = Flag.String("except").pipe(
  Flag.withDescription("Keys to leave out, comma-separated: a slow one, run apart"),
  Flag.withDefault("")
)
const shard = Flag.String("shard").pipe(
  Flag.withDescription(
    "Run one slice of the chosen mutants, as <index>/<total> (e.g. 1/4): every nth, or one dealt by weight when --judge is not every-file"
  ),
  Flag.optional
)
const turn = Flag.String("turn").pipe(
  Flag.withDescription(
    "Run one part of the chosen mutants, the next one each day, as <total>; or <index>/<total> to run one again"
  ),
  Flag.optional
)
const night = Flag.String("night").pipe(
  Flag.withDescription(
    "With --turn <total>: the whole number its part is counted from in place of tonight's, so runs on one day can take different parts; left empty, tonight's own"
  ),
  Flag.optional
)
const judge = Flag.Literals("judge", JudgeMode.literals).pipe(
  Flag.withDescription(
    "What a mutant is judged on: every-file runs its proof and every story file; evidence-first runs the file on record as holding it, and every file only where that no longer does; compare runs both and fails where they differ"
  ),
  Flag.withDefault(JudgeMode.Enum["every-file"])
)
const jobs = Flag.Int("jobs").pipe(
  Flag.withDescription("Copies run at once: the unchanged ones first, then the mutants"),
  Flag.withDefault(2)
)
const keep = Flag.Boolean("keep").pipe(
  Flag.withDescription("Keep each copy, with its result.json and vitest.log, after it is classified"),
  Flag.withDefault(false)
)
const baseline = Flag.Boolean("baseline").pipe(
  Flag.withDescription("Run the unchanged copy first, once a proof (--no-baseline skips it)"),
  Flag.withDefault(true)
)
const nice = Flag.Int("nice").pipe(
  Flag.withDescription("Niceness of each vitest run; 0 for none"),
  Flag.withDefault(10)
)
const timeout = Flag.Int("timeout").pipe(
  Flag.withDescription("Seconds before a mutant's run is stopped"),
  Flag.withDefault(3600),
  Flag.map(Duration.seconds)
)
const proofLimit = Flag.Int("proof-limit").pipe(
  Flag.withDescription(
    "Seconds a proof test may take, set in each copy only; the test file's own limit when not given"
  ),
  Flag.map(Duration.seconds),
  Flag.optional
)

const said = (finding: MutantsFinding) => {
  const line = MutantsFindingSchema.mutantsSentence(finding)
  return line.to === "Out" ? Console.log(line.text) : Console.error(line.text)
}

/**
 * `mutants <package> --all | --sample | --only <keys> | --list`, `mutants patches` for the patches' mutants, and
 * `mutants record` for the records.
 *
 * @category programs
 */
export const mutantsCommand = Command.make(
  "mutants",
  {
    folder,
    all,
    sample,
    list,
    only,
    except,
    shard,
    turn,
    night,
    judge,
    jobs,
    keep,
    baseline,
    nice,
    timeout,
    proofLimit
  },
  (flags) => Effect.flatMap(mutants(flags, said), emit(MutantsFindingSchema.mutantsSentence))
).pipe(
  Command.withShortDescription(
    "Run a domain package's mutants, each one change to its source in a copy, against its proof and the stories"
  ),
  Command.withDescription(
    "Run a domain package's mutants, from its `mutants/mutants.json`, each one change to its source in a copy, against its proof and the stories: `--all`, `--sample`, `--list` (nothing run), `--only <keys>`, `--except <keys>`, `--jobs <n>`, `--keep`, and the flags below. Inside a domain package, its `mutants` and `mutants:sample` scripts run `beep-cli mutants . --all` and `--sample` (`packages/catalog/domain/mutants/README.md` says how a run works)"
  ),
  examples([
    {
      words: "packages/catalog/domain --sample",
      does: "Runs the catalog domain's sample of mutants against its proof and the stories"
    },
    { words: "packages/catalog/domain --list", does: "Lists the catalog domain's mutants, and runs nothing" }
  ]),
  Command.withSubcommands([patchMutantsCommand, recordMutantsCommand])
)
