/**
 * `beep scripts`: the root scripts that leave the root `package.json`. `rewrite` makes each mention of one in the files
 * it is given the line that runs its command: the codemod of the sweeps that rename them.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { rewriteSentence } from "./RootScripts.rules.ts"
import { rewriteScripts } from "./RootScripts.task.ts"

const write = Flag.Boolean("write").pipe(
  Flag.withDescription("Write each file whose mentions it rewrote, instead of naming it"),
  Flag.withDefault(false)
)

const files = Argument.String("file").pipe(
  Argument.withDescription("A file to read, from the repository's root"),
  Argument.variadic()
)

/**
 * `scripts rewrite [--write] <file...>`.
 *
 * @category programs
 */
export const scriptsRewriteCommand = Command.make("rewrite", { write, files }, (input) =>
  Effect.flatMap(rewriteScripts({ files: input.files, write: input.write }), emit(rewriteSentence))
).pipe(
  Command.withShortDescription(
    "Make each mention of a root script that goes the line that runs its command, in the files given; --write writes them"
  ),
  Command.withDescription(
    "Make each mention of a root script that goes (`bun run docs:check`) the line that runs its command from the root (`bun run beep docs check`), in the files given, from the repository's root. The 97 names and their commands are `RemovedScripts.data.ts`. A `--` that handed the script its words goes, and one its command hands on to turbo stays; where a text named the command again in brackets beside the mention, the brackets go. Without `--write` it names each file and how many mentions it holds; with it, it writes them. It is the codemod of the sweeps that rename them: a sweep is its output alone (`docs/standards/sweeps.md`)."
  ),
  examples([
    { words: "README.md docs/releasing.md", does: "Names each of the two files with a mention and how many it holds" },
    { words: "--write README.md", does: "Rewrites README.md's mentions" }
  ])
)

/**
 * The root scripts' commands.
 *
 * @category programs
 */
export const scriptsCommand = Command.make("scripts").pipe(
  Command.withDescription("The root scripts that go, and the commands that take their place"),
  example({ words: "--help", does: "Lists the commands for the root scripts that go" }),
  Command.withSubcommands([scriptsRewriteCommand])
)
