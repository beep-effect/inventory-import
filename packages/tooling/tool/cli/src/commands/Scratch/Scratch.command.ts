/**
 * `scratch`: the scratchpad's experiments, made, listed, checked and ended.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { runTool } from "../../Tool.task.ts"
import { tools } from "../../Tools.data.ts"
import { CommandsRow, CommandsRows } from "../Docs/CommandsPage.schema.ts"
import {
  bunFiles,
  bunInstall,
  bunTests,
  bunTypes,
  scratchCheck,
  scratchEnd,
  scratchList,
  scratchNew,
  scratchSentence,
  scratchTest
} from "./Scratch.task.ts"
import { Template, templates } from "./ScratchTemplates.data.ts"

const name = Argument.String("name").pipe(
  Argument.withDescription("The experiment's name: small letters, digits and hyphens (stock-count)")
)
const template = Flag.Literals("template", templates).pipe(
  Flag.withDescription(
    "What it starts from: a probe, a service with a test layer, a screen, a Verify model, or a served model (a view, a policy and an outside system behind its Api)"
  ),
  Flag.withDefault(Template.Enum.probe)
)
const question = Flag.String("question").pipe(
  Flag.withDescription("What the experiment is trying to find out, for its NOTE.md"),
  Flag.withDefault("")
)

/** `scratch new <name> [--template probe|service|screen|verify|served]`: an experiment whose test already passes. */
export const scratchNewCommand = Command.make("new", { name, template, question }, (flags) =>
  Effect.flatMap(scratchNew(flags), emit(scratchSentence))
).pipe(
  Command.withDescription("Start an experiment in its own folder of the scratchpad, from a template that runs"),
  example({
    words: 'stock-count --template service --question "Can a count fold into the item?"',
    does: "Starts the stock-count experiment from the service template, with its question in NOTE.md"
  }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run scratch:new <name> --template <probe|service|screen|verify|served>`",
      does: 'Starts an experiment in `scratchpad/experiments/<name>` from a template whose test already passes. `scratch:test [name]` runs the experiments\' tests, or one experiment\'s folder only (Vitest, Node); `scratch:check` holds the scratchpad\'s own rules (no install inside an experiment, a note for each) and runs the type-checker with the Effect diagnostics; `scratch:list` shows what is open with its age; `scratch:serve experiments/<name>` serves a screen on the first free port from 5273; `scratch:graduate <name> --to <path> --learned "<line>"` or `scratch:drop <name> --learned "<line>"` ends one. `bun run check`, the build and CI never read the scratchpad (`docs/scratchpad.md`)'
    })
  ])
)

const testedName = Argument.String("name").pipe(
  Argument.withDescription("One experiment's name; every experiment's tests when none is given"),
  Argument.optional
)

/** `scratch test [name]`: the experiments' tests, or one experiment's only. */
export const scratchTestCommand = Command.make("test", { name: testedName }, (flags) =>
  Effect.flatMap(scratchTest(flags.name, bunTests), emit(scratchSentence))
).pipe(
  Command.withDescription("Run every experiment's tests, or one experiment's only"),
  examples([
    { does: "Runs every experiment's tests" },
    { words: "stock-count", does: "Runs the stock-count experiment's tests only" }
  ])
)

/** `scratch list`: what is open, what is past a limit, and what the ended ones taught. */
export const scratchListCommand = Command.make("list", {}, () =>
  Effect.flatMap(scratchList(), emit(scratchSentence))
).pipe(
  Command.withDescription("The open experiments with their age and size, and the log of the ended ones"),
  example({ does: "Lists the open experiments with their age and size, and the log of the ended ones" })
)

/** `scratch check`: the scratchpad's own rules, then the type-checker with the Effect diagnostics. */
export const scratchCheckCommand = Command.make("check", {}, () =>
  Effect.flatMap(scratchCheck(bunTypes, bunFiles), emit(scratchSentence))
).pipe(
  Command.withDescription(
    "No install inside an experiment, a note for each, and the type-checker with the Effect diagnostics over all of them"
  ),
  example({ does: "Checks the scratchpad's rules, then type-checks every experiment" })
)

const learned = Flag.String("learned").pipe(Flag.withDescription("What was learned, in one line: all that stays"))
const to = Flag.String("to").pipe(
  Flag.withDescription("Where the experiment's code now is: a file or folder of the repository, outside the scratchpad")
)

/** `scratch graduate <name> --to <path> --learned <line>`: the code has moved into a package; the folder goes. */
export const scratchGraduateCommand = Command.make("graduate", { name, to, learned }, (flags) =>
  Effect.flatMap(
    scratchEnd({ name: flags.name, to: O.some(flags.to), learned: flags.learned }, bunInstall),
    emit(scratchSentence)
  )
).pipe(
  Command.withDescription("End an experiment whose code moved into a package: delete its folder and log it"),
  example({
    words: 'stock-count --to packages/catalog/domain --learned "Counts fold into the item"',
    does: "Deletes the stock-count folder and logs where its code went and what it taught"
  })
)

/** `scratch drop <name> --learned <line>`: the idea is not pursued; the folder goes. */
export const scratchDropCommand = Command.make("drop", { name, learned }, (flags) =>
  Effect.flatMap(
    scratchEnd({ name: flags.name, to: O.none(), learned: flags.learned }, bunInstall),
    emit(scratchSentence)
  )
).pipe(
  Command.withDescription("End an experiment that is not pursued: delete its folder and log what it taught"),
  example({
    words: 'stock-count --learned "A count is not its own record"',
    does: "Deletes the stock-count folder and logs what it taught"
  })
)

/** `scratch serve`: the scratchpad's own Vite server, for an experiment with a page. */
export const scratchServeCommand = Command.make("serve", {}, () => runTool(tools.scratchServe)).pipe(
  Command.withDescription("Serve the scratchpad's pages with its own Vite server (scratchpad/vite.config.ts)"),
  example({ does: "Serves the scratchpad's pages with its own Vite server" }),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep scratch serve`",
      does: "The scratchpad's own Vite server, for an experiment with a page; the scratchpad is no workspace and no check reads it"
    })
  ])
)

/** The `scratch` group. */
export const scratchCommand = Command.make("scratch").pipe(
  Command.withDescription(
    "The scratchpad: experiments tried against the repository's packages, apart from every check"
  ),
  example({ words: "--help", does: "Lists the scratchpad's commands" }),
  Command.withSubcommands([
    scratchCheckCommand,
    scratchDropCommand,
    scratchGraduateCommand,
    scratchListCommand,
    scratchNewCommand,
    scratchServeCommand,
    scratchTestCommand
  ])
)
