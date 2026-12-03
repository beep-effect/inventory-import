/**
 * `decisions list [packet...]` and `decisions move`: a decision is one file, `decisions/<date>-<slug>.md`, and the
 * logs that came before are frozen (goals/merge-conflicts, step 1). `docs check` holds both.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { PacketFolder } from "./Decisions.schema.ts"
import { listDecisions, moveDecisions, moveSentence } from "./Decisions.task.ts"

/** `decisions list`. */
export const decisionsListCommand = Command.make(
  "list",
  {
    packets: Argument.String("packet").pipe(
      Argument.withSchema(PacketFolder),
      Argument.withDescription("A packet's folder, as explorations/merge-conflicts; every packet when none is named"),
      Argument.variadic()
    )
  },
  (args) =>
    listDecisions(args.packets).pipe(
      Effect.flatMap((lines) => Effect.forEach(lines, (line) => Console.log(line), { concurrency: 1, discard: true }))
    )
).pipe(
  Command.withDescription("Each decision file's date, state and title, a folder at a time. Writes nothing"),
  examples([
    { does: "Prints every packet's decisions, each with its date, state and title" },
    { words: "explorations/merge-conflicts", does: "Prints one packet's decisions" }
  ])
)

/** `decisions move`. */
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

/** The `decisions` group. */
export const decisionsCommand = Command.make("decisions").pipe(
  Command.withDescription("Decisions as one file each, and the logs frozen before them"),
  example({ words: "--help", does: "Lists the decisions commands" }),
  Command.withSubcommands(A.make(decisionsListCommand, decisionsMoveCommand))
)
