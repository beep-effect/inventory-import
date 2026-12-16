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
import {
  ScratchFinding,
  bunFiles,
  bunInstall,
  bunTests,
  bunTypes,
  scratchCheck,
  scratchDependencies,
  scratchEnd,
  scratchList,
  scratchNew,
  scratchTest
} from "./Scratch.task.ts"
import { Template } from "./ScratchTemplates.data.ts"
import { bunFrozenInstall } from "./ScratchTools.task.ts"

const prepare = scratchDependencies(bunFrozenInstall)

const name = Argument.String("name").pipe(
  Argument.withDescription("The experiment's name: small letters, digits and hyphens (stock-count)")
)
const template = Flag.Literals("template", Template.literals).pipe(
  Flag.withDescription(
    "What it starts from: a probe, a service with a test layer, a screen, a Verify model, or a served model (a view, a policy and an outside system behind its Api)"
  ),
  Flag.withDefault(Template.Enum.probe)
)
const question = Flag.String("question").pipe(
  Flag.withDescription("What the experiment is trying to find out, for its NOTE.md"),
  Flag.withDefault("")
)

/**
 * `scratch new <name> [--template probe|service|screen|verify|served] [--question <text>]`: an experiment whose test already passes.
 *
 * @category programs
 */
export const scratchNewCommand = Command.make("new", { name, template, question }, (flags) =>
  Effect.flatMap(scratchNew(flags), emit(ScratchFinding.scratchSentence))
).pipe(
  Command.withShortDescription("Start an experiment in its own folder of the scratchpad, from a template that runs"),
  Command.withDescription(
    'Start an experiment in its own folder of the scratchpad, `scratchpad/experiments/<name>`, from a template whose test already passes. `bun run beep scratch test [name]` runs the experiments\' tests, or one experiment\'s folder only (Vitest, Node); `bun run beep scratch check` holds the scratchpad\'s own rules (no install inside an experiment, a note for each) and runs the type-checker with the Effect diagnostics; `bun run beep scratch list` shows what is open with its age; `bun run beep scratch serve experiments/<name>` serves a screen on the first free port from 5273; `bun run beep scratch graduate <name> --to <path> --learned "<line>"` or `bun run beep scratch drop <name> --learned "<line>"` ends one. `bun run check` and CI apply the repository formatter, the shared Effect diagnostics and the source laws to experiments (`docs/scratchpad.md`)'
  ),
  example({
    words: 'stock-count --template service --question "Can a count fold into the item?"',
    does: "Starts the stock-count experiment from the service template, with its question in NOTE.md"
  })
)

const testedName = Argument.String("name").pipe(
  Argument.withDescription("One experiment's name; every experiment's tests when none is given"),
  Argument.optional
)

/**
 * `scratch test [name]`: the experiments' tests, or one experiment's only.
 *
 * @category programs
 */
export const scratchTestCommand = Command.make("test", { name: testedName }, (flags) =>
  prepare.pipe(
    Effect.andThen(flags.name.pipe(scratchTest(bunTests))),
    Effect.flatMap(emit(ScratchFinding.scratchSentence))
  )
).pipe(
  Command.withDescription("Run every experiment's tests, or one experiment's only"),
  examples([
    { does: "Runs every experiment's tests" },
    { words: "stock-count", does: "Runs the stock-count experiment's tests only" }
  ])
)

/**
 * Lint all experiments and their tests with the shared browser and atom rules.
 *
 * @category programs
 */
export const scratchLintCommand = Command.make("lint", {}, () => runTool(tools.scratchLint)).pipe(
  Command.withDescription("Lint the scratchpad with the repository's browser and atom rules"),
  example({ does: "Checks every experiment and its tests with Oxlint" })
)

/**
 * `scratch list`: what is open, what is past a limit, and what the ended ones taught.
 *
 * @category programs
 */
export const scratchListCommand = Command.make("list", {}, () =>
  Effect.flatMap(scratchList(), emit(ScratchFinding.scratchSentence))
).pipe(
  Command.withDescription("The open experiments with their age and size, and the log of the ended ones"),
  example({ does: "Lists the open experiments with their age and size, and the log of the ended ones" })
)

/**
 * `scratch check`: the scratchpad's own rules, then the type-checker with the Effect diagnostics.
 *
 * @category programs
 */
export const scratchCheckCommand = Command.make("check", {}, () =>
  prepare.pipe(
    Effect.andThen(bunTypes.pipe(scratchCheck(bunFiles))),
    Effect.flatMap(emit(ScratchFinding.scratchSentence))
  )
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

/**
 * `scratch graduate <name> --to <path> --learned <line>`: the code has moved into a package; the folder goes.
 *
 * @category programs
 */
export const scratchGraduateCommand = Command.make("graduate", { name, to, learned }, (flags) =>
  Effect.flatMap(
    scratchEnd({ name: flags.name, to: O.some(flags.to), learned: flags.learned }, bunInstall),
    emit(ScratchFinding.scratchSentence)
  )
).pipe(
  Command.withDescription("End an experiment whose code moved into a package: delete its folder and log it"),
  example({
    words: 'stock-count --to packages/catalog/domain --learned "Counts fold into the item"',
    does: "Deletes the stock-count folder and logs where its code went and what it taught"
  })
)

/**
 * `scratch drop <name> --learned <line>`: the idea is not pursued; the folder goes.
 *
 * @category programs
 */
export const scratchDropCommand = Command.make("drop", { name, learned }, (flags) =>
  Effect.flatMap(
    scratchEnd({ name: flags.name, to: O.none(), learned: flags.learned }, bunInstall),
    emit(ScratchFinding.scratchSentence)
  )
).pipe(
  Command.withDescription("End an experiment that is not pursued: delete its folder and log what it taught"),
  example({
    words: 'stock-count --learned "A count is not its own record"',
    does: "Deletes the stock-count folder and logs what it taught"
  })
)

/**
 * `scratch serve`: the scratchpad's own Vite server, for an experiment with a page.
 *
 * @category programs
 */
export const scratchServeCommand = Command.make("serve", {}, () =>
  prepare.pipe(Effect.andThen(runTool(tools.scratchServe)))
).pipe(
  Command.withShortDescription("Serve the scratchpad's pages with its own Vite server (scratchpad/vite.config.ts)"),
  Command.withDescription(
    "Serve the scratchpad's pages with its own Vite server (scratchpad/vite.config.ts), for an experiment with a page"
  ),
  example({ does: "Serves the scratchpad's pages with its own Vite server" })
)

/**
 * The `scratch` group.
 *
 * @category programs
 */
export const scratchCommand = Command.make("scratch").pipe(
  Command.withDescription(
    "The scratchpad: experiments tried against the repository's packages, apart from every check"
  ),
  example({ words: "--help", does: "Lists the scratchpad's commands" }),
  Command.withSubcommands([
    scratchCheckCommand,
    scratchDropCommand,
    scratchGraduateCommand,
    scratchLintCommand,
    scratchListCommand,
    scratchNewCommand,
    scratchServeCommand,
    scratchTestCommand
  ])
)
