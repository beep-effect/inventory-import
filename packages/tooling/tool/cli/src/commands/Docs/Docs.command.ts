/**
 * `docs`: the repository's documents as Open Knowledge Format bundles, their decisions each a file, a plan's status
 * cells each one word, the three CLIs' help whole, and `docs/commands.md` what that help and the `package.json`
 * lines make of it (`docs commands --write` writes it).
 *
 * The group is made from the root command it hangs under, read when a command runs, since the page is written from
 * the whole tree and the tree holds this group.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { decisions, decisionsSentence } from "../Decisions/Decisions.check.ts"
import { commandsPage, commandsPageSentence } from "./CommandsPage.check.ts"
import { helpFindings, helpSentence, helpTargets } from "./Help.check.ts"
import { lawsPageOrder, lawsPageSentence } from "./LawsPage.check.ts"
import { okf, okfSentence } from "./Okf.check.ts"
import { planChanges, planChangesSentence } from "./PlanChanges.check.ts"
import { planStatus, planStatusSentence } from "./PlanStatus.check.ts"

const verbose = Flag.Boolean("verbose").pipe(
  Flag.withDescription("Print the validator's full report for every bundle"),
  Flag.withDefault(false)
)

const write = Flag.Boolean("write").pipe(
  Flag.withDescription(
    "Write docs/commands.md when it differs from what the CLIs' help and the package.json lines make"
  ),
  Flag.withDefault(false)
)

/**
 * The page against the three CLIs' help, then whether that help is whole; each CLI is read once.
 *
 * @param root - `beep`'s root command.
 * @returns The page's findings and the help's, printed.
 */
const pageAndHelp = (root: Command.Command.Any) =>
  Effect.flatMap(helpTargets(root), (targets) =>
    Effect.flatMap(commandsPage({ targets, write: false }), emit(commandsPageSentence)).pipe(
      Effect.andThen(emit(helpSentence)(helpFindings(A.map(targets, (target) => target.tree))))
    )
  )

/**
 * `docs check`: the frozen logs are unchanged and each decision file is whole, a plan's status cells are one word
 * and a plan main holds changes only in them and new rows, `docs/commands.md` is current, every command, flag and
 * argument of the three CLIs has a description and every command an example, `docs/laws.md`'s lists are in name
 * order, then `docs/`, `explorations/` and `goals/` are each a conformant OKF bundle.
 *
 * @param root - The root command, read when the check runs.
 * @returns The command.
 */
const docsCheckCommand = (root: () => Command.Command.Any) =>
  Command.make("check", { verbose }, (flags) =>
    Effect.flatMap(decisions(), emit(decisionsSentence)).pipe(
      Effect.andThen(Effect.flatMap(planStatus(), emit(planStatusSentence))),
      Effect.andThen(Effect.flatMap(planChanges(), emit(planChangesSentence))),
      Effect.andThen(pageAndHelp(root())),
      Effect.andThen(Effect.flatMap(lawsPageOrder(), emit(lawsPageSentence))),
      Effect.andThen(Effect.flatMap(okf(flags.verbose), emit(okfSentence)))
    )
  ).pipe(
    Command.withShortDescription(
      "docs/, explorations/ and goals/ are each a conformant OKF v0.2 bundle, the CLIs' help is whole, and docs/commands.md is current"
    ),
    Command.withDescription(
      "Check that `docs/`, `explorations/` and `goals/` are each a conformant Open Knowledge Format v0.2 bundle (the OKF skill's validator), that the frozen decision logs are unchanged and each decision file is named and says its state, that a status cell of a `goals/*/PLAN.md` is one word (`todo`, `doing`, `done`, `dropped`) and at most one link, that a plan `main` holds changes on a branch only in its status cells and new rows (a branch of Markdown alone is not compared), that each list of `docs/laws.md` is in the order of its items' names, that every command, flag and argument of the three CLIs (`bun run beep`, `bun run beep app`, `bun run beep ontology`) has a description and every command an example, and that `docs/commands.md` is current: what `bun run beep docs commands --write` writes from that help and the `package.json` lines, with every law's line running a command of a CLI. Needs bash."
    ),
    examples([
      { does: "Checks the three document bundles, and that docs/commands.md is current" },
      { words: "--verbose", does: "The same, with the validator's full report for every bundle" }
    ])
  )

/**
 * `docs commands [--write]`: `docs/commands.md` against what the commands' own words make of it, written with
 * `--write`.
 *
 * @param root - The root command, read when the command runs.
 * @returns The command.
 */
const docsCommandsCommand = (root: () => Command.Command.Any) =>
  Command.make("commands", { write }, (flags) =>
    Effect.flatMap(
      Effect.flatMap(helpTargets(root()), (targets) => commandsPage({ targets, write: flags.write })),
      emit(commandsPageSentence)
    )
  ).pipe(
    Command.withShortDescription("docs/commands.md is what the CLIs' help makes of it; --write writes it"),
    Command.withDescription(
      "docs/commands.md is what the CLIs' help and the package.json lines make of it; --write writes it. The page has a section for each CLI (its root's commands, then a table for each group, every command with its `--help` description), a table of the laws of `bun run check` (each with what the command its line runs holds), and a table for the scripts of the root, `apps/inventory` and `apps/model` (each line with what the command it runs does). A command's words change beside the command, the page's own words in `CommandsPage.data.ts`. Without `--write` it says whether the page is current, and `bun run docs:check` refuses a page that is not, and a law whose line runs no command of a CLI (explorations/merge-conflicts/decisions/2026-12-01-commands-page-generated.md, explorations/ideal-architecture/decisions/2026-12-03-help-is-the-source-of-the-commands-documentation.md). Never edit the page by hand."
    ),
    examples([
      { does: "Checks that docs/commands.md is what the CLIs' help makes of it" },
      { words: "--write", does: "Writes docs/commands.md when it differs" }
    ])
  )

/**
 * The `docs` group, under the root command it is given.
 *
 * @param root - The root command, read when a command of the group runs.
 * @returns The group.
 */
export const docsCommand = (root: () => Command.Command.Any) =>
  Command.make("docs").pipe(
    Command.withDescription("The repository's documents"),
    example({ words: "--help", does: "Lists the documents' commands" }),
    Command.withSubcommands([docsCheckCommand(root), docsCommandsCommand(root)])
  )
