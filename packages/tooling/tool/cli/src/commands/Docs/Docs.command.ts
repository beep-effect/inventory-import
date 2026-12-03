/**
 * `docs`: the repository's documents as Open Knowledge Format bundles, their decisions each a file, a plan's status
 * cells each one word, and `docs/commands.md` what the commands' own words make of it (`docs commands --write`
 * writes it), and every document of the four folders of documents has frontmatter that is a YAML mapping, or none,
 * and no link to a path where nothing is; `docs graph` reads those folders as one corpus and reports on it, failing
 * nothing.
 *
 * The group is made from the root command it hangs under, read when a command runs, since the page is written from
 * the whole tree and the tree holds this group.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { decisions, decisionsSentence } from "../Decisions/Decisions.check.ts"
import { commandsPage, commandsPageSentence } from "./CommandsPage.check.ts"
import { CommandsRow, CommandsRows } from "./CommandsPage.schema.ts"
import { corpusCheck, corpusSentence } from "./Corpus.check.ts"
import type { Corpus } from "./Corpus.service.ts"
import { CorpusLive } from "./Corpus.service.ts"
import { docsGraph, graphSentence } from "./Graph.task.ts"
import { help, helpSentence } from "./Help.check.ts"
import { lawsPageOrder, lawsPageSentence } from "./LawsPage.check.ts"
import { okf, okfSentence } from "./Okf.check.ts"
import { planChanges, planChangesSentence } from "./PlanChanges.check.ts"
import { planStatus, planStatusSentence } from "./PlanStatus.check.ts"

const verbose = Flag.Boolean("verbose").pipe(
  Flag.withDescription("Print the validator's full report for every bundle"),
  Flag.withDefault(false)
)

const write = Flag.Boolean("write").pipe(
  Flag.withDescription("Write docs/commands.md when it differs from what the commands' own words make"),
  Flag.withDefault(false)
)

/**
 * Runs `self` with the corpus, read once for it. The corpus is built in the run's scope, as `Groups.command.ts` builds
 * the group's services; whatever in `self` asks for it shares the one read.
 *
 * @param self - What needs the corpus.
 * @returns `self`, given the corpus.
 */
const withCorpus = <A, E>(self: Effect.Effect<A, E, Corpus>) =>
  Effect.flatMap(Layer.build(CorpusLive), (corpus) => Effect.provideContext(self, corpus))

/**
 * `docs check`: the frozen logs are unchanged and each decision file is whole, a plan's status cells are one word
 * and a plan main holds changes only in them and new rows, `docs/commands.md` is current, every command, flag and
 * argument of the three CLIs has a description and every command an example, `docs/laws.md`'s lists are in name
 * order, every document of the corpus has frontmatter that is a YAML mapping, or none, and no body link to a path where
 * nothing is (`Corpus.check.ts`), then `docs/`, `explorations/` and `goals/` are each a conformant OKF bundle.
 *
 * @param root - The root command, read when the check runs.
 * @returns The command.
 */
const docsCheckCommand = (root: () => Command.Command.Any) =>
  Command.make("check", { verbose }, (flags) =>
    Effect.flatMap(decisions(), emit(decisionsSentence)).pipe(
      Effect.andThen(Effect.flatMap(planStatus(), emit(planStatusSentence))),
      Effect.andThen(Effect.flatMap(planChanges(), emit(planChangesSentence))),
      Effect.andThen(Effect.flatMap(commandsPage({ root: root(), write: false }), emit(commandsPageSentence))),
      Effect.andThen(Effect.flatMap(help(root()), emit(helpSentence))),
      Effect.andThen(Effect.flatMap(lawsPageOrder(), emit(lawsPageSentence))),
      Effect.andThen(withCorpus(Effect.flatMap(corpusCheck(), emit(corpusSentence)))),
      Effect.andThen(Effect.flatMap(okf(flags.verbose), emit(okfSentence)))
    )
  ).pipe(
    Command.withDescription(
      "docs/, explorations/ and goals/ are each a conformant OKF v0.2 bundle, each document's frontmatter is a YAML mapping and its links lead somewhere, and docs/commands.md is current"
    ),
    examples([
      { does: "Checks the three document bundles, and that docs/commands.md is current" },
      { words: "--verbose", does: "The same, with the validator's full report for every bundle" }
    ]),
    Command.annotate(CommandsRows, [
      CommandsRow.make({
        table: "root",
        command: "`bun run docs:check`",
        does: "Checks that `docs/`, `explorations/` and `goals/` are Open Knowledge Format bundles (the OKF skill's validator), that the frozen decision logs are unchanged and each decision file is named and says its state, and that a status cell of a `goals/*/PLAN.md` is one word (`todo`, `doing`, `done`, `dropped`) and at most one link, that a plan `main` holds changes on a branch only in its status cells and new rows (a branch of Markdown alone is not compared), that each list of `docs/laws.md` is in the order of its items' names, that every document of `docs/`, `goals/`, `explorations/` and the root `decisions/` has frontmatter that is a YAML mapping (or no frontmatter block at all) and no link of its body outside code to a path where nothing is, each refusal with the file and the line (goals/documents-graph, step 2), and that this page is what `bun run beep docs commands --write` writes from the commands' own words. Needs bash"
      }),
      CommandsRow.make({
        table: "check",
        command: "`docs:check`",
        does: "The documents, as the row of `bun run docs:check` says"
      })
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
    Effect.flatMap(commandsPage({ root: root(), write: flags.write }), emit(commandsPageSentence))
  ).pipe(
    Command.withDescription("docs/commands.md is what the commands' own words make of it; --write writes it"),
    examples([
      { does: "Checks that docs/commands.md is what the commands' own words make" },
      { words: "--write", does: "Writes docs/commands.md when it differs" }
    ]),
    Command.annotate(CommandsRows, [
      CommandsRow.make({
        table: "root",
        command: "`bun run beep docs commands --write`",
        does: "Writes this page, `docs/commands.md`, from the commands' own words: each row is kept beside its command, an annotation of it (`CommandsRows` in `packages/tooling/tool/cli/src/commands/Docs/CommandsPage.schema.ts`), and a `package.json` line that runs a tool and no command of this CLI has its row in `CommandsPage.data.ts` beside it. Each table is sorted by its first cell. Without `--write` it says whether the page is current; `bun run docs:check` refuses a page that is not, and a root task of `turbo.json` with no row in the table of root tasks (explorations/merge-conflicts/decisions/2026-12-01-commands-page-generated.md). Never edit the page by hand"
      })
    ])
  )

/**
 * `docs graph`: the documents of `docs/`, `goals/`, `explorations/` and the root `decisions/` read as one corpus,
 * counted, with each frontmatter block that is no YAML mapping and each link whose target is not there. It fails
 * nothing (goals/documents-graph, step 1); `docs check` refuses the two lists.
 */
const docsGraphCommand = Command.make("graph", {}, () =>
  withCorpus(Effect.flatMap(docsGraph(), emit(graphSentence)))
).pipe(
  Command.withDescription(
    "The documents of docs/, goals/, explorations/ and decisions/ read as one graph: counts, unparsed frontmatter and missing link targets; fails nothing"
  ),
  example({ does: "Counts the documents, their types and their links, and lists what does not parse or resolve" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep docs graph`",
      does: "Reads every Markdown file git would commit under `docs/`, `goals/`, `explorations/` and the root `decisions/` as one corpus: the frontmatter parsed as YAML, every link of the body outside code (a fence, an indented block, a code span, a comment, in a quote or not) resolved against its file, the whole a graph of documents and links (goals/documents-graph, step 1). Prints the count of documents, of each `type` and of links (to a file that is there, to a path where nothing is, outside the repository), then each document that could not be read, each frontmatter block that is no YAML mapping and each link to a path where nothing is, with the file and the line. Fails nothing: it exits 0 whatever it finds in the documents"
    })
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
    Command.withSubcommands([docsCheckCommand(root), docsCommandsCommand(root), docsGraphCommand])
  )
