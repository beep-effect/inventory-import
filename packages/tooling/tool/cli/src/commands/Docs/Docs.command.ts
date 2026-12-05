/**
 * `docs`: the repository's documents, their decisions each a file, a plan's status cells each one word, the three
 * CLIs' help whole, `docs/commands.md` what that help and the `package.json` lines make of it (`docs commands
 * --write` writes it), the map page what the module kinds, the laws and the standards make of it (`docs map --write`
 * writes it), and every document of the four folders of documents has frontmatter that is a YAML mapping, or none,
 * no link to a path where nothing is, holds to Open Knowledge Format 0.3 with a `type` (our own check, no Bash), and
 * decodes with the schema of its type, one of sixteen; `docs graph` reads those folders as one corpus and reports on
 * it, failing nothing; `docs retype` rewrites the `type:` line of the documents of some types to another.
 *
 * **Details**
 *
 * The group is made from the root command it hangs under, read when a command runs, since the page is written from
 * the whole tree and the tree holds this group.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { helpTreeOf } from "@beep/cli-help/Walk"

import { door, example, examples } from "../../Door.data.ts"
import type { Line } from "../../Report.schema.ts"
import { emit, err, out } from "../../Report.schema.ts"
import { choiceSentence, choices } from "../Decisions/Choice.check.ts"
import { decisions, decisionsSentence } from "../Decisions/Decisions.check.ts"
import { ChoiceFinding, DecisionsFinding } from "../Decisions/Decisions.schema.ts"
import { compareDecisions, freezeSentence } from "../Decisions/Freeze.check.ts"
import { briefingEvidence } from "./BriefingEvidence.task.ts"
import { commandsPage, commandsPageSentence } from "./CommandsPage.check.ts"
import { corpusCheck, corpusSentence } from "./Corpus.check.ts"
import { Corpus, CorpusLive } from "./Corpus.service.ts"
import { decisionOutcomes } from "./DecisionOutcomes.task.ts"
import { DocExtractorLive } from "./DocExtract.service.ts"
import { docsLoopCommand } from "./DocLoop.command.ts"
import { docsFixCommand } from "./DocMaintenance.command.ts"
import { docsModel, modelSentence } from "./DocModel.task.ts"
import { docsStaleCommand } from "./DocStale.command.ts"
import { DocumentIdentifier, DocumentTypeName } from "./DocumentType.schema.ts"
import { TypeFinding, typeSentence, typesCheck } from "./DocumentTypes.check.ts"
import { ExamplesRun } from "./Examples.schema.ts"
import { docsExamples, examplesSentence } from "./Examples.task.ts"
import { fieldReport } from "./FieldLinks.check.ts"
import { docsGlossary, migrateGlossary } from "./Glossary.task.ts"
import { docsGraph, graphSentence } from "./Graph.task.ts"
import { helpFindings, helpSentence, helpTargets } from "./Help.check.ts"
import { lawsPageOrder, lawsPageSentence } from "./LawsPage.check.ts"
import { docsMap, mapSentence } from "./Map.check.ts"
import { lawRows } from "./Map.rules.ts"
import type { LawRow } from "./Map.schema.ts"
import { okfCheck, okfSentence } from "./Okf.check.ts"
import { docsMigrateOrigins, inheritedOrigins } from "./Origins.task.ts"
import { docsMigratePacketGoals, docsPacketLinks, packetInverseCheck } from "./PacketGoals.task.ts"
import { planChanges, planChangesSentence } from "./PlanChanges.check.ts"
import { planStatus, planStatusSentence } from "./PlanStatus.check.ts"
import { docsPacket, docsTermLinks, graphQuestions } from "./Questions.task.ts"
import { docsRetype, retypeSentence } from "./Retype.task.ts"
import { docsRework } from "./Rework.task.ts"
import { ruleChecks } from "./RuleChecks.check.ts"
import { ruleChecksSentence } from "./RuleChecks.rules.ts"
import { docsUnits } from "./Units.task.ts"

const write = Flag.Boolean("write").pipe(
  Flag.withDescription(
    "Write docs/commands.md when it differs from what the CLIs' help and the package.json lines make"
  ),
  Flag.withDefault(false)
)

const writeMap = Flag.Boolean("write").pipe(
  Flag.withDescription("Write docs/map.md when it differs from what the kinds and the standards make"),
  Flag.withDefault(false)
)

const writeGlossary = Flag.Boolean("write").pipe(
  Flag.withDescription("Write the generated glossary page or apply the trade term migration"),
  Flag.withDefault(false)
)

/**
 * The laws of `bun run beep laws`, each with what it checks and its reach: the rows of the root's `laws` group.
 *
 * **Details**
 *
 * `root` — `beep`'s root command.
 *
 * Returns the rows, none when the root has no `laws` group.
 */
const lawRowsOf = (root: Command.Command.Any): ReadonlyArray<LawRow> =>
  O.match(
    A.findFirst(
      A.flatMap(root.subcommands, (group) => group.commands),
      (command) => command.name === "laws"
    ),
    {
      onNone: A.empty<LawRow>,
      onSome: lawRows
    }
  )

/**
 * Runs `self` with the corpus, read once for it. The corpus is built in the run's scope, as `Groups.command.ts` builds
 * the group's services; whatever in `self` asks for it shares the one read.
 *
 * **Details**
 *
 * `self` — What needs the corpus.
 *
 * Returns `self`, given the corpus.
 */
const withCorpus = <A, E, R>(self: Effect.Effect<A, E, R | Corpus>) =>
  Effect.flatMap(Layer.build(CorpusLive), (corpus) => Effect.provideContext(self, corpus))

const glossaryCommand = Command.make("glossary", { write: writeGlossary }, ({ write }) =>
  withCorpus(Effect.flatMap(docsGlossary(write), emit(identity)))
).pipe(
  Command.withShortDescription("Check or regenerate the glossary from the term files"),
  Command.withDescription(
    "Check the generated glossary of working and trade words, including each mistake and both directions of broader relations. Use --write to update the page."
  ),
  example({ words: "--write", does: "Regenerate the glossary page" })
)

const migrateGlossaryCommand = Command.make("migrate-glossary", { write: writeGlossary }, ({ write }) =>
  withCorpus(Effect.flatMap(migrateGlossary(write), emit(identity)))
).pipe(
  Command.withShortDescription("Migrate the 48 trade entries to individual term files"),
  Command.withDescription(
    "Preview the trade glossary migration. With --write, create the missing term files and generate the page. An existing term must match the migration exactly."
  ),
  example({ words: "--write", does: "Write the reviewed trade terms and generate the glossary" })
)

/**
 * The page against the three CLIs' help, then whether that help is whole; each CLI is read once.
 *
 * **Details**
 *
 * `root` — `beep`'s root command.
 *
 * Returns the page's findings and the help's, printed.
 */
const pageAndHelp = (root: Command.Command.Any) =>
  Effect.flatMap(helpTargets(root), (targets) =>
    Effect.flatMap(commandsPage({ targets, write: false }), emit(commandsPageSentence)).pipe(
      Effect.andThen(emit(helpSentence)(helpFindings(A.map(targets, (target) => target.tree))))
    )
  )

/**
 * `docs check`: the frozen logs are unchanged and each decision file is whole, its `supersedes:` and the old file's
 * `superseded_by:` agree, a decision main holds as answered is unchanged but for a link's target, a new key,
 * `governs:` and the marks of `decisions supersede`, a new decision says who chose it, a plan's status cells are one word and a plan main holds changes
 * only in them and new rows, `docs/commands.md` is current, every command, flag and
 * argument of the three CLIs has a description and every command an example, `docs/laws.md`'s lists are in name
 * order, every numbered rule of a standard ends with its one `Check:` or `Judged:` line, the map page is current,
 * every document of the corpus has frontmatter that is a YAML mapping, or none, and no body link to a path where
 * nothing is (`corpusCheck`), then every document holds to OKF 0.3 with a `type`, the reserved `index.md` and
 * `log.md` to the format's rule for them, and each folder's root `index.md` declares the version (`okfCheck`), then
 * every document's frontmatter decodes with the schema of its type, one of sixteen, and the goals' and explorations'
 * READMEs name the words those schemas declare (`typesCheck`). The corpus is read once for the last three parts.
 *
 * **Details**
 *
 * `root` — The root command, read when the check runs.
 *
 * Returns the command.
 */
const docsCheckCommand = (root: () => Command.Command.Any) =>
  Command.make("check", {}, () =>
    withCorpus(
      Effect.gen(function* () {
        const corpus = yield* Corpus
        const files = yield* corpus.files
        const graph = yield* corpus.graph
        const decisionFindings = yield* decisions({ members: files, graph })
        const comparison = yield* compareDecisions({ members: files })
        const decisionsResult = yield* Effect.result(
          emit(decisionsSentence)(decisionFindings).pipe(Effect.andThen(emit(freezeSentence)(comparison.frozen)))
        )
        const choiceFindings = yield* choices(comparison)
        const choiceResult = yield* Effect.result(emit(choiceSentence)(choiceFindings))
        const rest = yield* Effect.result(
          decisionsResult.pipe(
            Effect.fromResult,
            Effect.andThen(Effect.fromResult(choiceResult)),
            Effect.andThen(Effect.flatMap(planStatus(), emit(planStatusSentence))),
            Effect.andThen(Effect.flatMap(planChanges(), emit(planChangesSentence))),
            Effect.andThen(pageAndHelp(root())),
            Effect.andThen(Effect.flatMap(docsGlossary(false), emit(identity))),
            Effect.andThen(Effect.flatMap(docsMap({ laws: lawRowsOf(root()), write: false }), emit(mapSentence))),
            Effect.andThen(Effect.flatMap(lawsPageOrder(), emit(lawsPageSentence))),
            Effect.andThen(
              Effect.flatMap(ruleChecks({ tree: helpTreeOf({ root: root(), door }) }), emit(ruleChecksSentence))
            ),
            Effect.andThen(Effect.flatMap(corpusCheck(), emit(corpusSentence))),
            Effect.andThen(Effect.flatMap(okfCheck(), emit(okfSentence)))
          )
        )
        const inherited = yield* inheritedOrigins()
        if (HashSet.size(inherited) > 0)
          yield* emit(out)([
            `docs check  ${HashSet.size(inherited)} inherited origin fields await docs migrate-origins --write`
          ])
        const links = yield* Effect.result(
          fieldReport({
            check: true,
            inherited,
            confirmationsReported: A.flatMap(decisionFindings, (finding) =>
              DecisionsFinding.guards.ConfirmationRefused(finding) || DecisionsFinding.guards.Misplaced(finding)
                ? [finding.file]
                : []
            )
          })
        )
        const inverses = yield* packetInverseCheck()
        const inverseReport = yield* Effect.result(emit(identity<Line>)(inverses.findings))
        const types = yield* typesCheck({ origins: inherited, goalLists: inverses.inherited })
        const questions = yield* Effect.result(graphQuestions(true))
        const unread = [
          ...A.filter(choiceFindings, ChoiceFinding.guards.Unread),
          ...A.map(A.filter(decisionFindings, DecisionsFinding.guards.ConfirmationRefused), ({ file }) => ({
            file,
            key: "confirms"
          }))
        ]
        yield* emit(typeSentence)(
          A.filter(
            types,
            (finding) =>
              !TypeFinding.guards.WrongShape(finding) ||
              !A.some(unread, (one) => one.file === finding.file && one.key === finding.key)
          )
        )
        yield* Effect.fromResult(inverseReport)
        yield* Effect.fromResult(questions)
        yield* Effect.fromResult(links)
        return yield* Effect.fromResult(rest)
      })
    )
  ).pipe(
    Command.withShortDescription(
      "Every document of docs/, goals/, explorations/ and decisions/ has frontmatter that is a YAML mapping, body links that lead somewhere and link fields that name a target of an allowed kind, a type (OKF 0.3, our own check) and the keys the schema of its type declares, the standards' rules end with their check, the CLIs' help is whole, and docs/commands.md and docs/map.md are current"
    ),
    Command.withDescription(
      "Check that a confirmation is a new decision naming delegated choices in `confirms`, that the frozen decision logs are unchanged and each decision file has a unique slug and says its state, that a decision `main` holds as answered changes on a branch only in a link's target, its `governs:`, a key declared by the Decision schema that `main` lacks (except the five who-chose fields and `confirms`) and the marks `bun run beep decisions supersede` writes (a branch of Markdown alone is compared too), that each entry of a decision's `supersedes:` names a decision file, whole or `#<part>`, and is answered by that decision's `superseded_by:` and the other way round, with `state: superseded` exactly where the whole is replaced, and that an open decision supersedes nothing, that a decision `main` does not hold yet says who chose it in `chose`, `asked`, `options`, `recommended` and `answer` (an open one `options` and `recommended` only) and that whatever of those fields any decision carries is in its shape, that a status cell of a `goals/*/PLAN.md` is one word (`todo`, `doing`, `done`, `dropped`) and at most one link, that a plan `main` holds changes on a branch only in its status cells and new rows (a branch of Markdown alone is not compared), that each list of `docs/laws.md` is in the order of its items' names, that every numbered rule of a standard (a heading `XX-N` in `docs/standards/`) ends with one closing line, `Check: \`<command>\`` naming the command that holds it (a script of the root's package.json; after `bun run beep`, a command of its help) or `Judged: <who>` naming who judges it, that every document of `docs/`, `goals/`, `explorations/` and the root `decisions/` that git would commit has frontmatter that is a YAML mapping (or no frontmatter block at all) and no link of its body outside code to a path where git holds nothing, each refusal with the file and the line (goals/documents-graph, step 2), that each of those documents holds to Open Knowledge Format 0.3 by this repository's own check, every folder a bundle: a document has frontmatter naming its `type`, an `index.md` has a section under a heading and frontmatter only at its folder's root (there `okf_version: \"0.3\"`, `title`, `description`, `license` and keys of our own, no key OKF gives a concept), and a `log.md` has no frontmatter and its level-two headings are days written YYYY-MM-DD, newest first, and each of the four folders has a root `index.md` declaring `okf_version: \"0.3\"`, that each of those documents' frontmatter decodes with the schema of its type: the `type` is one of the sixteen (Decision, History, Reference, Research, Plan, Goal, Standard, Brief, Exploration, Capture, Decisions, Index, Guide, Note, Glossary, Term), every key is one the type declares, each key it requires is there and each value has its shape (a goal's `status` active, done or dropped; an exploration's `status` active, parked, graduated or dropped and its `stage` capture, research, shape or graduated; a page's `status` draft, stable or deprecated; `generated` a writer and a time), each refusal listing what is allowed, with the file and the line, and that `goals/README.md` and `explorations/README.md` name the same words for those keys as the schemas, which are the one source of them, that every command, flag and argument of the three CLIs (`bun run beep`, `bun run beep app`, `bun run beep ontology`) has a description and every command an example, that `docs/commands.md` is current: what `bun run beep docs commands --write` writes from that help and the `package.json` lines, with every law's line running a command of a CLI, and that `docs/map.md` is what `bun run beep docs map --write` writes from the module kinds and the standards, with each kind's file to copy there and of its kind, each of its laws a command of `bun run beep laws`, and each law and each standard naming its reach (`kit`, `offered to the kit`, `offered to beep-effect` or `own`). Runs no Bash."
    ),
    examples([
      {
        does: "Checks the documents of the four folders (a YAML mapping with a type, body links that lead somewhere and link fields that name a target of an allowed kind, OKF 0.3, the schema of each type), the decision logs, the plans, the standards' rules, the CLIs' help and that docs/commands.md and docs/map.md are current"
      }
    ])
  )

/**
 * `docs commands [--write]`: `docs/commands.md` against what the commands' own words make of it, written with
 * `--write`.
 *
 * **Details**
 *
 * `root` — The root command, read when the command runs.
 *
 * Returns the command.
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
      "docs/commands.md is what the CLIs' help and the package.json lines make of it; --write writes it. The page has a section for each CLI (its root's commands, then a table for each group, every command with its `--help` description), a table of the laws of `bun run check` (each with what the command its line runs holds), and a table for the scripts of the root, `apps/inventory` and `apps/model` (each line with what the command it runs does). A command's words change beside the command, the page's own words in `CommandsPage.data.ts`. Without `--write` it says whether the page is current, and `bun run beep docs check` refuses a page that is not, and a law whose line runs no command of a CLI (explorations/merge-conflicts/decisions/2026-12-01-commands-page-generated.md, explorations/ideal-architecture/decisions/2026-12-03-help-is-the-source-of-the-commands-documentation.md). Never edit the page by hand."
    ),
    examples([
      { does: "Checks that docs/commands.md is what the CLIs' help makes of it" },
      { words: "--write", does: "Writes docs/commands.md when it differs" }
    ])
  )

/**
 * `docs map [--write]`: the map page against what the module kinds and the standards make of it, written with
 * `--write`.
 *
 * **Details**
 *
 * `root` — The root command, read when the command runs, for the names of the laws.
 *
 * Returns the command.
 */
const docsMapCommand = (root: () => Command.Command.Any) =>
  Command.make("map", { write: writeMap }, (flags) =>
    Effect.flatMap(docsMap({ laws: lawRowsOf(root()), write: flags.write }), emit(mapSentence))
  ).pipe(
    Command.withShortDescription(
      "docs/map.md is what the module kinds, the laws and the standards make of it; --write writes it"
    ),
    Command.withDescription(
      "docs/map.md is what the module kinds' registry, each kind's guide, the laws with their reach, and the standards' frontmatter and numbered rules make of it; --write writes it. The page has a row for each module kind (its ending, what a file of it declares, the layers that hold it, the one file to copy and the laws that hold it), a row for each law of `bun run beep laws` with what it checks and its reach (the `LawReach` annotation its command carries), a row for each standard of `docs/standards/` with its numbered rules counted by how each ends (Check: or Judged:) and its reach (the `reach:` of its frontmatter), and a link to the goals' and the explorations' own indexes, which list them. A kind's file to copy must be there and of its kind, and each of its laws a command of `bun run beep laws` (`Laws/KindGuides.data.ts`); a law or a standard with no reach is refused (explorations/ideal-architecture/decisions/2026-12-03-each-law-and-standard-names-its-reach-on-itself.md). Without `--write` it says whether the page is current, and `bun run beep docs check` refuses a page that is not (explorations/ideal-architecture/decisions/2026-12-03-the-map-is-a-generated-docs-map-md.md). Never edit the page by hand."
    ),
    examples([
      { does: "Checks that docs/map.md is what the kinds and the standards make of it" },
      { words: "--write", does: "Writes docs/map.md when it differs" }
    ])
  )

/**
 * `docs graph`: the documents of `docs/`, `goals/`, `explorations/` and the root `decisions/` read as one corpus,
 * counted, with each frontmatter block that is no YAML mapping and each link whose target is not there. It fails
 * nothing (goals/documents-graph, step 1); `docs check` refuses the two lists.
 */
const docsGraphCommand = Command.make("graph", {}, () =>
  withCorpus(
    Effect.flatMap(docsGraph(), emit(graphSentence)).pipe(
      Effect.andThen(fieldReport({ check: false })),
      Effect.andThen(graphQuestions(false))
    )
  )
).pipe(
  Command.withShortDescription(
    "The documents of docs/, goals/, explorations/ and decisions/ read as one graph: counts, unparsed frontmatter and missing link targets and typed field counts; fails nothing"
  ),
  Command.withDescription(
    "Read every Markdown file git would commit under `docs/`, `goals/`, `explorations/` and the root `decisions/` as one corpus: the frontmatter parsed as YAML, every link of the body outside code (a fence, an indented block, a code span, a comment, in a quote or not) resolved against its file, the whole a graph of documents and links (goals/documents-graph, step 1). Print the count of documents, of each `type` and of links (to a file that is there, to a path where nothing is, outside the repository), then each document that could not be read, each frontmatter block that is no YAML mapping and each link to a path where nothing is, with the file and the line. For each link field print its value count, resolved count and each unresolved identifier with the kinds it takes. Fails nothing: it exits 0 whatever it finds in the documents."
  ),
  example({ does: "Counts the documents, their types and their links, and lists what does not parse or resolve" })
)

/** List the incoming links defined for an exploration or glossary term. */
const docsLinksCommand = Command.make(
  "links",
  {
    identifier: Argument.String("identifier").pipe(Argument.withDescription("An exploration or term identifier"))
  },
  ({ identifier }) => {
    const key = S.decodeOption(DocumentIdentifier)(identifier)
    if (O.exists(key, DocumentIdentifier.guards.Term)) return withCorpus(docsTermLinks(identifier))
    if (O.exists(key, DocumentIdentifier.guards.Exploration))
      return withCorpus(Effect.flatMap(docsPacketLinks(identifier), emit(identity)))
    return emit(identity<Line>)([err("docs links: expected explorations/<slug> or terms/<slug>")])
  }
).pipe(
  Command.withShortDescription("List an exploration’s goals or the documents that point at a glossary term"),
  Command.withDescription(
    "Print goal paths and their current status for an exploration, or unique incoming document uses and narrower terms for a glossary term, in path order."
  ),
  examples([
    { words: "explorations/ideal-architecture", does: "Lists the goals opened from the architecture exploration" },
    { words: "terms/goal", does: "Lists documents using Goal and terms that name it as broader" }
  ])
)

const migratePacketGoalsCommand = Command.make(
  "migrate-packet-goals",
  {
    write: Flag.Boolean("write").pipe(
      Flag.withDescription("Move the opening records and replace the packet lists"),
      Flag.withDefault(false)
    )
  },
  ({ write }) => withCorpus(Effect.flatMap(docsMigratePacketGoals(write), emit(identity)))
).pipe(
  Command.withShortDescription("Move exploration goal lists and opening records"),
  Command.withDescription(
    "Preview the packet and goal changes. With --write, move the opening facts onto their owning goals before replacing the inverse lists."
  ),
  examples([
    { does: "Preview the packet and specification edits" },
    { words: "--write", does: "Write the checked migration" }
  ])
)

const enrolledRepositoryArgs = {
  repository: Argument.String("repository").pipe(Argument.withDescription("An enrolled GitHub owner/name")),
  enrollment: Flag.String("enrollment").pipe(Flag.withDescription("The machine's local enrollment JSON file"))
}

const decisionOutcomesCommand = Command.make("decision-outcomes", enrolledRepositoryArgs, (input) =>
  decisionOutcomes(input).pipe(Effect.flatMap((rows) => emit(identity<Line>)(A.map(rows, out))))
).pipe(
  Command.withDescription(
    "Read one JSON decision outcome per file from enrolled main, using the recorded decision agreement"
  ),
  example({
    words: "octocat/example --enrollment ~/record/enrollment.json",
    does: "Prints a decision outcome for every decision file in locally swept main"
  })
)

const briefingEvidenceCommand = Command.make(
  "briefing-evidence",
  {
    ...enrolledRepositoryArgs,
    through: Flag.String("through").pipe(Flag.withDescription("The pinned first-parent main commit"))
  },
  (input) => briefingEvidence(input).pipe(Effect.flatMap((row) => emit(identity<Line>)([out(row)])))
).pipe(
  Command.withDescription("Read package and skill inventory and stated outcome references from enrolled main."),
  example({
    words: "octocat/example --enrollment enrollment.json --through <commit>",
    does: "Prints the subject inventory and its decision and revert references at that commit"
  })
)

const docsReworkCommand = Command.make(
  "rework",
  {
    ...enrolledRepositoryArgs,
    merge: Flag.String("merge").pipe(Flag.withDescription("Full SHA of the first-parent commit to examine"))
  },
  (input) => docsRework(input).pipe(Effect.flatMap((json) => emit(identity<Line>)([out(json)])))
).pipe(
  Command.withShortDescription("Trace the next thirty days of an enrolled commit's added lines"),
  Command.withDescription(
    "Print rework observations with the rewriting commits and line counts. Exclude later numbered steps of the same goal. A window still open at the locally swept tip is unknown unless rework has already been observed."
  ),
  example({
    words: "octocat/example --enrollment ./record/enrollment.json --merge 0123456789abcdef0123456789abcdef01234567",
    does: "Reads the committed evidence for one merge"
  })
)

/** Read the units and packet changes at one enrolled commit. */
const docsUnitsCommand = Command.make(
  "units",
  {
    ...enrolledRepositoryArgs,
    merge: Flag.String("merge").pipe(
      Flag.withDescription("First-parent commit SHA, defaulting to the locally swept origin/main tip"),
      Flag.optional
    )
  },
  (input) => docsUnits(input).pipe(Effect.flatMap((json) => emit(identity<Line>)([out(json)])))
).pipe(
  Command.withShortDescription("Read an enrolled merge's packet units and the units it touched"),
  Command.withDescription(
    "Print JSON with units at the commit and the identifiers touched since its first parent. The clone and its locally swept origin/main come from the machine enrollment. Each packet path identifies its packet; only a changed numbered plan row identifies a step."
  ),
  example({
    words: "octocat/example --enrollment ~/record/enrollment.json",
    does: "Prints units for the latest locally swept main commit"
  })
)

/** Print one goal packet by its checked identifier. */
const docsPacketCommand = Command.make(
  "packet",
  {
    goal: Argument.String("goal").pipe(Argument.withDescription("The goal identifier, such as goals/forms"))
  },
  ({ goal }) => withCorpus(docsPacket(goal))
).pipe(
  Command.withShortDescription(
    "Print the goal's documents, decisions that decide it or one of its steps, and cited frozen logs"
  ),
  Command.withDescription(
    "Print each path once, in order. Include documents in the goal folder, decisions whose decides field names the goal or one of its numbered steps, and frozen logs cited by the goal specification or plan. A cited log is included whole."
  ),
  example({ words: "goals/forms", does: "Prints the forms goal's packet" })
)

/** Preview or apply the frontmatter origin migration. */
const migrateOriginsCommand = Command.make(
  "migrate-origins",
  {
    write: Flag.Boolean("write").pipe(
      Flag.withDescription("Apply the listed origin changes to the Markdown files"),
      Flag.withDefault(false)
    )
  },
  ({ write }) =>
    withCorpus(
      Effect.flatMap(
        docsMigrateOrigins(write),
        emit((line) => line)
      )
    )
).pipe(
  Command.withShortDescription(
    "Split goal predecessors, rename reference and note subjects, and remove redundant origins"
  ),
  Command.withDescription(
    "List every origin change in the corpus. With --write, validate all targets before replacing the files; running it again leaves migrated files alone."
  ),
  examples([
    { does: "Previews the changes without writing" },
    { words: "--write", does: "Applies the changes to the Markdown files" }
  ])
)

/**
 * `docs retype --from <type>... --to <type>`: the `type:` line of every document whose type is one of `--from`
 * rewritten to `--to`, one of the sixteen; each change printed, and nothing changed when nothing names one.
 */
const docsRetypeCommand = Command.make(
  "retype",
  {
    from: Flag.String("from").pipe(
      Flag.withDescription("A type to rewrite, as documents write it; give the flag once for each type"),
      Flag.atLeast(1)
    ),
    to: Flag.Literals("to", DocumentTypeName.literals).pipe(
      Flag.withDescription("The type they become: one of the sixteen a schema declares")
    )
  },
  (flags) => withCorpus(Effect.flatMap(docsRetype({ from: flags.from, to: flags.to }), emit(retypeSentence)))
).pipe(
  Command.withShortDescription(
    "Rewrite the YAML type value in every document matching --from to the declared type --to and print each change"
  ),
  Command.withDescription(
    "Rewrite the YAML type value of every document of `docs/`, `goals/`, `explorations/` and the root `decisions/` whose `type` is one of the `--from` names to `--to`, which must be one of the sixteen types a schema declares. It replaces the YAML type value, prints each file and line it changed with the type before and after, and when no document needs retyping, says so and changes nothing, so a second run changes nothing. It selects every matching document. Reversing a fold for only the recorded paths needs a path-scoped change."
  ),
  examples([
    {
      words: '--from "Tooling Guide" --from Playbook --to Guide',
      does: "Rewrites every document of type Tooling Guide or Playbook to type Guide, printing each"
    },
    { words: "--from note --to Note", does: "Rewrites a second spelling of Note to Note" }
  ])
)

/**
 * `docs model [--package <folder or name>] [--force]`: the documentation model of every package, or of one, read from
 * the sources' syntax trees and written to `.data/docs/`. It fails only when a package cannot be read; each link that
 * resolves to no record is listed, not refused.
 */
const docsModelCommand = Command.make(
  "model",
  {
    package: Flag.String("package").pipe(
      Flag.withDescription(
        "One package to read, by its folder (packages/catalog/domain) or its name; every package when left out"
      ),
      Flag.optional
    ),
    inputsOnly: Flag.Boolean("inputs-only").pipe(
      Flag.withDescription("Write the compiler input hash beside the model for the package cache"),
      Flag.withDefault(false)
    ),
    workspaceInputsOnly: Flag.Boolean("workspace-inputs-only").pipe(
      Flag.withDescription("Write the fingerprint shared by every package's documentation task"),
      Flag.withDefault(false)
    ),
    usePreparedInputs: Flag.Boolean("use-prepared-inputs").pipe(
      Flag.withDescription(
        "Use the prerequisite fingerprint in a Turbo package task; direct package runs compute fresh inputs"
      ),
      Flag.withDefault(false)
    ),
    force: Flag.Boolean("force").pipe(
      Flag.withDescription("Write the model even when its sources are unchanged since it was last written"),
      Flag.withDefault(false)
    )
  },
  (flags) =>
    Config.option(Config.String("TURBO_HASH")).pipe(
      Effect.flatMap((taskHash) =>
        docsModel({ ...flags, usePreparedInputs: flags.usePreparedInputs && O.isSome(taskHash) })
      ),
      (model) => Effect.flatMap(Layer.build(DocExtractorLive), (extractor) => Effect.provideContext(model, extractor)),
      Effect.flatMap(emit(modelSentence))
    )
).pipe(
  Command.withShortDescription(
    "The documentation model of every package, or of one: a record for each module and export, each link resolved; written to .data/docs/"
  ),
  Command.withDescription(
    "Read every package under `packages/` and `apps/` (or the one `--package` names, by folder or name) from its syntax trees with ts-morph, never importing a module, and write the documentation model to `.data/docs/model.json` (one package: `.data/docs/<folder with - for />.json`; `.data/` is git-ignored): a record for each module and for each export, namespace and member, its block split into lead, When to use, Details and Gotchas, its `**Example** (Title)` fences, its tags and its links resolved to a record. A model whose sources are unchanged is not written again unless `--force`; each link that resolves to no record is printed with its file and line. What in a block breaks the layout is kept in its record's diagnostics, an example heading with the title inside the bold among it. Fails only when a package cannot be read."
  ),
  examples([
    { does: "Writes .data/docs/model.json, the model of every package, when its sources changed" },
    {
      words: "--package packages/catalog/domain",
      does: "Writes the model of one package, .data/docs/packages-catalog-domain.json"
    },
    { words: "--force", does: "Writes the model of every package even when its sources are unchanged" },
    { words: "--package . --inputs-only", does: "Writes the current package's compiler input hash" },
    { words: "--workspace-inputs-only", does: "Writes the input fingerprint shared by the package tasks" }
  ])
)

const docsExamplesCommand = Command.make(
  "examples",
  {
    write: Flag.Boolean("write").pipe(
      Flag.withDescription(
        "Write each package's generated examples that are missing or stale, and remove one not needed"
      ),
      Flag.withDefault(false)
    ),
    folder: Flag.String("package").pipe(
      Flag.withDescription(
        "Only the package in this folder, from where the command is run: packages/kernel, or . (its turbo task)"
      ),
      Flag.optional
    )
  },
  (flags) =>
    Effect.flatMap(docsExamples(ExamplesRun.make({ write: flags.write, only: flags.folder })), emit(examplesSentence))
).pipe(
  Command.withShortDescription("Every ts fence of a doc block is written out as a test of its package"),
  Command.withDescription(
    "Every `ts` fence of a doc block in a package's `src` is written out under its `test/doc-examples/`, git-ignored, so the package's type-check checks it and its tests run it, each `// =>` line an assertion on the value of the expression it trails; a fence opened `ts check` is type-checked only, one opened `ts broken` is left out while it fails (`docs/laws.md`). `--write` writes every package's; each package's turbo task `examples:write` runs `--write --package .` before its own type-check, tests and build. Fails on a `// =>` line that trails nothing it can assert"
  ),
  examples([
    { does: "Says which package's generated examples are missing or stale" },
    { words: "--write --package packages/kernel", does: "Writes the kernel package's examples as tests" }
  ])
)

/**
 * The `docs` group, under the root command it is given.
 *
 * **Details**
 *
 * `root` — The root command, read when a command of the group runs.
 *
 * Returns the group.
 *
 * @category programs
 */
export const docsCommand = (root: () => Command.Command.Any) =>
  Command.make("docs").pipe(
    Command.withDescription("The repository's documents"),
    example({ words: "--help", does: "Lists the documents' commands" }),
    Command.withSubcommands([
      docsCheckCommand(root),
      docsCommandsCommand(root),
      docsExamplesCommand,
      docsFixCommand,
      docsLoopCommand,
      docsGraphCommand,
      glossaryCommand,
      migrateGlossaryCommand,
      docsMapCommand(root),
      migrateOriginsCommand,
      migratePacketGoalsCommand,
      docsModelCommand,
      docsPacketCommand,
      docsLinksCommand,
      docsRetypeCommand,
      docsStaleCommand,
      docsUnitsCommand,
      docsReworkCommand,
      decisionOutcomesCommand,
      briefingEvidenceCommand
    ])
  )
