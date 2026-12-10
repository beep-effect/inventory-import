/**
 * `vendor alchemy`: whether the Alchemy release installed in `node_modules` holds every block the code imports.
 *
 * **Details**
 *
 * `vendor alchemy ceiling` reads that release from disk, with no network (`AlchemyCeiling.task.ts`). The packages
 * come from npm by the version each workspace asks for.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"

import type { RepoError } from "../../Cli.errors.ts"
import { example, examples } from "../../Door.data.ts"
import type { Repo } from "../../Repo.service.ts"
import { alchemyCeiling } from "./AlchemyCeiling.task.ts"

/**
 * `vendor alchemy ceiling`.
 *
 * @category programs
 */
export const alchemyCeilingCommand = Command.make(
  "ceiling",
  {},
  Effect.fn("vendor.alchemy.ceiling.command")(function* (): Effect.fn.Return<void, RepoError, Repo> {
    yield* alchemyCeiling()
  })
).pipe(
  Command.withShortDescription(
    "Say whether the installed Alchemy release holds every block the code imports; fails while one is not held"
  ),
  Command.withDescription(
    "Say whether the Alchemy release installed in the root's node_modules holds every block the code imports; fails while one is not held. A block is a name the code reads in a module of Alchemy (`Decision` of `Domain.Decision`, `probe` of `import { probe } from \"@alchemy.run/domain/Story\"`), read from each file's syntax tree; the release holds it when its declarations export it, or, for a module imported for nothing more, when its `exports` open it. Each block the release does not hold is named with the file that reads it. The command reads the installed packages, with no network."
  ),
  examples([{ does: "Checks the installed Alchemy release against every block the code imports" }])
)

/**
 * The `vendor alchemy` group.
 *
 * @category programs
 */
export const alchemyCommand = Command.make("alchemy").pipe(
  Command.withDescription("The installed Alchemy release, and whether it holds every block the code imports"),
  example({ words: "--help", does: "Lists the command for the installed Alchemy release" }),
  Command.withSubcommands([alchemyCeilingCommand])
)
