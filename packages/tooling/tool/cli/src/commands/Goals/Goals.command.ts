/**
 * `goals done <slug>`: the one evidence that a goal is complete. A goal is complete when `main` holds its SPEC at
 * `status: done` with every Acceptance box checked, its plan's every step `done` or `dropped`, and no pull request of
 * the goal is still open.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"

import { example, examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { goalDoneSentence } from "./GoalDone.rules.ts"
import { GoalSlug } from "./GoalDone.schema.ts"
import { goalsDone } from "./GoalDone.task.ts"
import { evidenceReport } from "./GoalEvidence.task.ts"

const goal = Argument.String("goal").pipe(
  Argument.withSchema(GoalSlug),
  Argument.withDescription("The goal's folder name under goals/, as forms or goals/forms")
)

const evidence = Command.make("evidence", { goal }, (args) =>
  Effect.flatMap(evidenceReport(args.goal), Console.log)
).pipe(
  Command.withShortDescription("Show the CI result and current validity of each enrolled acceptance item"),
  Command.withDescription(
    "Read verification/criteria.json on fetched main. Print JSON receipts from the latest completed CI push, or [] for a goal without enrollment. An empty problems array means the named test passed on matching inputs. Missing records or inaccessible sources are errors. The report never edits the goal."
  ),
  example({ words: "workflow-table", does: "Shows the checked tree, journal test and its hosted result" })
)

/**
 * Reports whether one goal is complete on origin/main, printing each thing left before the verdict and exiting 1 when it is not complete.
 *
 * @category programs
 */
export const goalsDoneCommand = Command.make("done", { goal }, (args) =>
  Effect.flatMap(goalsDone(args.goal), emit(goalDoneSentence(args.goal)))
).pipe(
  Command.withShortDescription(
    "Whether a goal is complete on main: status done, every acceptance box checked, every step settled, no pull request open"
  ),
  Command.withDescription(
    "Whether a goal is complete as main holds it, never the working tree: fetches origin main, then reads goals/<slug>/SPEC.md and PLAN.md from origin/main. Complete means the SPEC's status is done (active is not, and dropped is said as dropped), no box of its Acceptance section is unchecked (a box in a code fence is not read), every status of the plan's step table (goals/README.md) is done or dropped, each enrolled acceptance item has current passing evidence (goals evidence), and GitHub shows no open pull request of the goal: one whose branch starts with <slug>/ or goals/<slug>, or whose title or body names goals/<slug> followed by a character no slug holds. Prints `goals/<slug>: complete` and exits 0, or each thing left on its own line, then `goals/<slug>: not complete`, and exits 1. A fetch that fails, or a GitHub it cannot ask, is not complete. An agent's harness marks a /goal run complete only on this command's word."
  ),
  examples([
    { words: "forms", does: "Says whether goals/forms is complete on main" },
    { words: "goals/ci-cache", does: "The same, with the goal named by its folder" }
  ])
)

/**
 * Groups the commands that read goals as main holds them: the completion check and the acceptance evidence commands.
 *
 * @category programs
 */
export const goalsCommand = Command.make("goals").pipe(
  Command.withDescription("Goals as main holds them: whether one is complete"),
  example({ words: "--help", does: "Lists the goals commands" }),
  Command.withSubcommands(A.make(goalsDoneCommand, evidence))
)
