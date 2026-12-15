/**
 * `quality`: the measurements a package's strictness is held to.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { CeilingsFinding, ceilings } from "./Ceilings.check.ts"
import { StrictFinding, strict } from "./Strict.check.ts"

/**
 * `quality ceilings`: the packages' recorded ceilings add up to at most the cap.
 *
 * @category programs
 */
export const ceilingsCommand = Command.make("ceilings", {}, () =>
  Effect.flatMap(ceilings(), emit(CeilingsFinding.ceilingsSentence))
).pipe(
  Command.withDescription("The stage C ceilings of the packages with screens add up to at most the cap"),
  example({ does: "Checks that the screen packages' stage C ceilings add up to at most the cap" })
)

const ceilingFile = Argument.String("ceiling-file").pipe(
  Argument.withDescription("The package's ceiling file, usually strict-ceiling.json"),
  Argument.optional
)
const all = Flag.Boolean("all").pipe(
  Flag.withDescription("List every finding, not the first three of each rule"),
  Flag.withDefault(false)
)

/**
 * `quality strict <ceiling file> [--all]`: the package in the current folder has the root's plugin options and exactly the style findings its ceiling records. `--all` lists every finding instead of three of each rule.
 *
 * @category programs
 */
export const strictCommand = Command.make("strict", { ceilingFile, all }, (flags) =>
  flags.ceilingFile.pipe(strict(flags.all), Effect.flatMap(emit(StrictFinding.strictSentence)))
).pipe(
  Command.withDescription(
    "The package in this folder has the root's plugin options, and exactly the style findings its ceiling records"
  ),
  examples([
    { does: "Checks the package in the current folder against the root's plugin options and its ceiling" },
    { words: "--all", does: "The same, listing every finding instead of three of each rule" }
  ])
)

/**
 * The `quality` group.
 *
 * @category programs
 */
export const qualityCommand = Command.make("quality").pipe(
  Command.withDescription("What a package's strictness is measured against"),
  example({ words: "--help", does: "Lists the quality commands" }),
  Command.withSubcommands([ceilingsCommand, strictCommand])
)
