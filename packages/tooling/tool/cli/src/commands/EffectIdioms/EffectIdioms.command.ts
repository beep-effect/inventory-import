/**
 * `beep effect-idioms` command group: `index` regenerates or checks the
 * committed Effect module index, and `lookup` prints the slice of one need.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"

import type { RepoError } from "../../Cli.errors.ts"
import { example, examples } from "../../Door.data.ts"
import { Repo } from "../../Repo.service.ts"
import { CommandsRow, CommandsRows } from "../Docs/CommandsPage.schema.ts"
import { idiomIndexFlags, idiomIndexHandler } from "../IdiomIndex/IdiomIndex.command.ts"
import { EffectNeed } from "./EffectIdioms.schema.ts"
import {
  diffEffectModuleIndexFiles,
  generateEffectModuleIndexFiles,
  readEffectModuleIndexSlice,
  writeEffectModuleIndexFiles
} from "./EffectIdioms.task.ts"
import { EFFECT_MODULE_INDEX_DIRECTORY } from "./EffectIdiomsRender.rules.ts"

const printLines = (lines: ReadonlyArray<string>) =>
  Effect.forEach(lines, (line) => Console.log(line), { concurrency: 1, discard: true })

const effectModuleIndexOptions = {
  command: "effect-idioms",
  directory: EFFECT_MODULE_INDEX_DIRECTORY,
  entryNoun: "modules",
  committedIndex: "module index",
  source: "installed Effect packages",
  generate: (root: string) =>
    generateEffectModuleIndexFiles(root).pipe(
      Effect.tapErrorTag("EffectIdiomsError", (error) => Console.error(error.message))
    ),
  diff: diffEffectModuleIndexFiles,
  write: writeEffectModuleIndexFiles
}

const effectIdiomsIndexCommand = Command.make(
  "index",
  idiomIndexFlags(effectModuleIndexOptions),
  idiomIndexHandler(effectModuleIndexOptions)
).pipe(
  Command.withDescription(
    "Summarise, regenerate (--write) or check (--check) the generated Effect module index under the effect-first skill"
  ),
  examples([
    { does: "Summarises the generated Effect module index" },
    { words: "--check", does: "Fails when the committed index differs from its source" },
    { words: "--write", does: "Regenerates the index" }
  ])
)

const effectIdiomsLookupCommand = Command.make(
  "lookup",
  {
    need: Argument.Literals("need", EffectNeed.literals).pipe(
      Argument.withDescription(`The need whose modules to print: ${A.join(EffectNeed.literals, ", ")}`)
    )
  },
  Effect.fn("EffectIdioms.lookupCommand")(function* ({
    need
  }: {
    readonly need: EffectNeed
  }): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem | Path.Path> {
    const repoRoot = (yield* Repo).root
    const slice = yield* readEffectModuleIndexSlice(repoRoot, need)
    yield* Console.log(slice)
  })
).pipe(
  Command.withDescription("Print the Effect module index slice for one need"),
  example({ words: "time", does: "Prints the Effect modules for working with time" })
)

/**
 * `beep effect-idioms` command group.
 *
 * @category cli-commands
 */
export const effectIdiomsCommand = Command.make("effect-idioms", {}, () =>
  printLines([
    "Effect module index commands:",
    "- bun run beep effect-idioms index [--write | --check]",
    `- bun run beep effect-idioms lookup <${A.join(EffectNeed.literals, "|")}>`
  ])
).pipe(
  Command.withDescription("The generated index of installed Effect modules grouped by need (index, lookup)"),
  example({ does: "Lists the Effect module index commands" }),
  Command.withSubcommands([effectIdiomsIndexCommand, effectIdiomsLookupCommand]),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep effect-idioms`",
      does: "`index` summarizes installed Effect modules by need, `index --write` regenerates the index, and `index --check` checks for drift. `lookup <need>` prints one slice, and an unknown need lists the 22 choices"
    })
  ])
)
