/**
 * `decisions list [packet...]`, `decisions move` and `decisions supersede [file...]`: a decision is one file,
 * `decisions/<date>-<slug>.md`, and the logs that came before are frozen (goals/merge-conflicts, step 1); a decision is
 * frozen once answered, and a new one that supersedes it is answered on the old file by the command. `docs check`
 * holds all of it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { RepoError } from "../../Cli.errors.ts"
import { example, examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { PacketFolder } from "./Decisions.schema.ts"
import { listAgainst, listDecisions, listUnconfirmed, moveDecisions, moveSentence } from "./Decisions.task.ts"
import { supersedeDecisions, supersedeSentence } from "./Supersede.task.ts"

/**
 * `decisions list`.
 *
 * @category programs
 */
export const decisionsListCommand = Command.make(
  "list",
  {
    packets: Argument.String("packet").pipe(
      Argument.withSchema(PacketFolder),
      Argument.withDescription(
        "A packet's folder, as explorations/merge-conflicts or goals/forms, or with --against or --unconfirmed, decisions for the root's own; every packet when none is named"
      ),
      Argument.variadic()
    ),
    unconfirmed: Flag.Boolean("unconfirmed").pipe(
      Flag.withDescription(
        "Print delegated choices and their confirming decisions, then older decisions that report delegation in their body"
      ),
      Flag.withDefault(false)
    ),
    against: Flag.Boolean("against").pipe(
      Flag.withDescription(
        "Print the answered decisions taken against the recommendation, with what was recommended, what was answered and who chose; then those it cannot tell (no who-chose fields), each file; then those that agree"
      ),
      Flag.withDefault(false)
    )
  },
  (args) =>
    (args.against && args.unconfirmed
      ? Effect.fail(
          RepoError.make({
            path: "decisions list",
            message: "Use beep decisions list --against [packet...] or beep decisions list --unconfirmed [packet...]."
          })
        )
      : args.unconfirmed
        ? listUnconfirmed(args.packets)
        : args.against
          ? listAgainst(args.packets)
          : listDecisions(args.packets)
    ).pipe(
      Effect.flatMap((lines) => Effect.forEach(lines, (line) => Console.log(line), { concurrency: 1, discard: true }))
    )
).pipe(
  Command.withShortDescription("Each decision file's date, state and title, a folder at a time. Writes nothing"),
  Command.withDescription(
    "Each decision file's date, state and title, a folder at a time. Writes nothing. With `--against`, the answered decisions of the packets named (every decisions folder when none is) by whether the answer is the recommendation, computed from the fields `chose`, `asked`, `options`, `recommended` and `answer` (explorations/knowledge-format/decisions/2026-12-03-the-who-chose-fields.md): first those taken against it, each with its file, title, recommendation, answer (said when it is outside the options) and who chose; then how many it cannot tell, a decision without the fields, each file listed; then how many agree. An open decision has no answer yet and is only counted. With `--unconfirmed`, list delegated choices awaiting confirmation, then confirmed choices with the files confirming them, then older decisions whose body reports delegation."
  ),
  examples([
    { does: "Prints every packet's decisions, each with its date, state and title" },
    { words: "explorations/merge-conflicts", does: "Prints one packet's decisions" },
    {
      words: "--unconfirmed explorations/ideal-architecture",
      does: "Lists delegated choices in this packet and the decisions confirming them across all packets"
    },
    { words: "--against decisions", does: "Lists root product decisions by agreement" },
    {
      words: "--against explorations/knowledge-format",
      does: "Prints the packet's decisions taken against the recommendation, then those it cannot tell, then how many agree"
    }
  ])
)

/**
 * `decisions move`.
 *
 * @category programs
 */
export const decisionsMoveCommand = Command.make(
  "move",
  {
    base: Flag.String("base").pipe(
      Flag.withDescription("The commit whose logs are the frozen ones"),
      Flag.withDefault("origin/main")
    )
  },
  (args) => Effect.flatMap(moveDecisions(args.base), emit(moveSentence))
).pipe(
  Command.withDescription(
    "Move the entries this branch added to a frozen DECISIONS.md or VERDICTS.md into files, and put the log back"
  ),
  example({ does: "Moves the entries this branch added to a frozen log into decision files, and puts the log back" })
)

/**
 * `decisions supersede`.
 *
 * @category programs
 */
export const decisionsSupersedeCommand = Command.make(
  "supersede",
  {
    files: Argument.String("file").pipe(
      Argument.withDescription(
        "A new decision whose supersedes: names the decisions it replaces, as a path from the root, with or without .md; every decision when none is named"
      ),
      Argument.variadic()
    )
  },
  (args) => Effect.flatMap(supersedeDecisions(args.files), emit(supersedeSentence))
).pipe(
  Command.withShortDescription(
    "Mark each decision a new decision's supersedes: names: superseded_by: names the new one, and state: superseded when the whole is replaced"
  ),
  Command.withDescription(
    "Writes the other end of a new decision's `supersedes:` (goals/decisions-frozen, step 1): for each decision it names, whole (`<path without .md>`) or one part (`<path without .md>#<the part, in your words>`), adds `superseded_by:` with the new decision and the part to the old file, and sets the old file's `state: superseded` only when the whole of it is replaced; one replaced in part stays `answered` (explorations/knowledge-format/decisions/2026-12-03-a-superseded-decisions-state.md). Every other byte of the old file is kept, so the freeze lets the mark through. With no file named it marks every decision a `supersedes:` names; run again it writes nothing. An entry that names no decision file is said and nothing is written. Never write `superseded_by:` by hand: `bun run beep docs check` holds the pair equal both ways."
  ),
  examples([
    {
      words: "explorations/merge-conflicts/decisions/2026-12-04-a-new-answer.md",
      does: "Marks each decision this new one supersedes, whole or a part"
    },
    { does: "Marks every decision any decision's supersedes: names and that is not marked yet" }
  ])
)

/**
 * The `decisions` group.
 *
 * @category programs
 */
export const decisionsCommand = Command.make("decisions").pipe(
  Command.withDescription("Decisions as one file each, and the logs frozen before them"),
  example({ words: "--help", does: "Lists the decisions commands" }),
  Command.withSubcommands(A.make(decisionsListCommand, decisionsMoveCommand, decisionsSupersedeCommand))
)
