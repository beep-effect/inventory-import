/**
 * `vendor alchemy`: the Alchemy packages this repository keeps as files (`vendor/alchemy`, its README).
 *
 * **Details**
 *
 * - `vendor alchemy check [--install]`: the pin is consistent (`AlchemyCheck.check.ts`); with `--install`, then an
 *   install of a copy of the tree with an empty cache, refused the library's registry (`AlchemyInstall.task.ts`).
 * - `vendor alchemy repin <commit> [--no-full-check] [--no-local-proof]`: moves the pin to that commit of the
 *   library's `main`, or to a pull request's (`pr:<number>`, `pr:<number>:<commit>`) (`AlchemyRepin.task.ts`).
 * - `vendor alchemy ceiling [--installed]`: whether npm's newest releases hold every block of Alchemy the code imports,
 *   the signal for the way out of the pin (`AlchemyCeiling.task.ts`).
 *
 * The root's `alchemy:check` and `alchemy:repin` lines run them; everything is said on standard error.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import type * as Digest from "effect/crypto/Digest"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { RepoError } from "../../Cli.errors.ts"
import { example, examples } from "../../Door.data.ts"
import type { Repo } from "../../Repo.service.ts"
import { alchemyCeiling } from "./AlchemyCeiling.task.ts"
import { alchemyCheck, readPin } from "./AlchemyCheck.check.ts"
import { installWithoutRegistry } from "./AlchemyInstall.task.ts"
import type { AlchemyRegistry } from "./AlchemyRegistry.service.ts"
import { alchemyRepin } from "./AlchemyRepin.task.ts"
import type { Deflate } from "./Deflate.service.ts"
import type { RefusingProxy } from "./RefusingProxy.service.ts"

const install = Flag.Boolean("install").pipe(
  Flag.withDescription("Then install a copy of the tree with an empty cache, refused the library's registry"),
  Flag.withDefault(false)
)

/**
 * `vendor alchemy check [--install]`.
 *
 * @category programs
 */
export const alchemyCheckCommand = Command.make(
  "check",
  { install },
  Effect.fn("vendor.alchemy.check")(function* (flags: {
    readonly install: boolean
  }): Effect.fn.Return<
    void,
    RepoError,
    Repo | Digest.Digest | FileSystem.FileSystem | ChildProcessSpawner.ChildProcessSpawner | RefusingProxy
  > {
    const pin = yield* readPin
    yield* alchemyCheck(pin)
    if (flags.install) yield* installWithoutRegistry(pin)
  })
).pipe(
  Command.withShortDescription(
    "Check that the Alchemy files kept match sources.json, and the overrides, workspaces, lockfile and README agree"
  ),
  Command.withDescription(
    "Check that the Alchemy packages kept as files match their hashes recorded in sources.json, and that the overrides, workspaces, lockfile and README agree"
  ),
  examples([
    { does: "Checks the kept Alchemy files against sources.json, and that the rest agrees with them" },
    { words: "--install", does: "The same, then installs a copy with an empty cache, refused the library's registry" }
  ])
)

const commit = Argument.String("commit").pipe(
  Argument.withDescription(
    "A commit of the library, at least its first seven characters; main for the head of its main; pr:<number> for the head of one of its pull requests, or pr:<number>:<commit> for that pull request's commit"
  )
)
const noFullCheck = Flag.Boolean("no-full-check").pipe(
  Flag.withDescription("Leave out the last step, bun run check:full -- --force"),
  Flag.withDefault(false)
)

const noLocalProof = Flag.Boolean("no-local-proof").pipe(
  Flag.withDescription(
    "Leave out the patches' proof and the full check, for CI to run on the pull request while local checks are off"
  ),
  Flag.withDefault(false)
)

/**
 * `vendor alchemy repin <commit> [--no-full-check] [--no-local-proof]`.
 *
 * @category programs
 */
export const alchemyRepinCommand = Command.make("repin", { commit, noFullCheck, noLocalProof }, (flags) =>
  alchemyRepin({ commit: flags.commit, fullCheck: !flags.noFullCheck, localProof: !flags.noLocalProof })
).pipe(
  Command.withShortDescription(
    "Move the Alchemy packages kept as files to another commit of the library's main or of one of its pull requests"
  ),
  Command.withDescription(
    "Move the Alchemy packages kept as files in `vendor/alchemy` to another commit of the library's `main`, or of one of its pull requests (`pr:<number>` for its head, `pr:<number>:<commit>`; `sources.json` then names the pull request): the files, the root `overrides`, the lockfile's hashes, the repository's patches to them carried to the new files (it stops on one that no longer applies, or is no longer needed), an install that is refused the library's registry, then `check:full` with nothing replayed from the cache (`vendor/alchemy/README.md`). Benjamin asks for it; it commits nothing. The root runs it as `bun run beep vendor alchemy repin <commit>`; `bun run beep vendor alchemy check` (`beep vendor alchemy check [--install]`) checks the pin as it stands."
  ),
  examples([
    { words: "main", does: "Moves the kept Alchemy packages to the library's current main, then runs check:full" },
    {
      words: "pr:3873 --no-local-proof",
      does: "Moves them to the head of the library's pull request #3873 and leaves the patches' proof and check:full to CI"
    }
  ])
)

const installed = Flag.Boolean("installed").pipe(
  Flag.withDescription(
    "Read the releases installed in the root's node_modules instead of npm's newest, with no network: they must hold every block"
  ),
  Flag.withDefault(false)
)

/**
 * `vendor alchemy ceiling [--installed]`.
 *
 * @category programs
 */
export const alchemyCeilingCommand = Command.make(
  "ceiling",
  { installed },
  Effect.fn("vendor.alchemy.ceiling.command")(function* (flags: {
    readonly installed: boolean
  }): Effect.fn.Return<void, RepoError, Repo | AlchemyRegistry | Deflate | Digest.Digest> {
    yield* alchemyCeiling({ installed: flags.installed })
  })
).pipe(
  Command.withShortDescription(
    "Say whether npm's newest Alchemy releases hold every block the code imports, the day the pin in vendor/alchemy can go; fails while one is not held"
  ),
  Command.withDescription(
    "Say whether npm's newest Alchemy releases hold every block the code imports, the day the pin in vendor/alchemy can go; fails while one is not held. A block is a name the code reads in a module of Alchemy (`Decision` of `Domain.Decision`, `probe` of `import { probe } from \"@alchemy.run/domain/Story\"`), read from each file's syntax tree; a release holds it when its declarations export it, or, for a module imported for nothing more, when its `exports` open it. Each block a release does not hold is named with the file that reads it. With `--installed` it reads the releases in the root's `node_modules` instead, with no network."
  ),
  examples([
    { does: "Checks npm's newest Alchemy releases against every block the code imports" },
    { words: "--installed", does: "The same against the releases installed in node_modules, with no network" }
  ])
)

/**
 * The `vendor alchemy` group.
 *
 * @category programs
 */
export const alchemyCommand = Command.make("alchemy").pipe(
  Command.withDescription("The Alchemy packages kept as files in vendor/alchemy"),
  example({ words: "--help", does: "Lists the commands for the Alchemy packages kept as files" }),
  Command.withSubcommands([alchemyCheckCommand, alchemyRepinCommand, alchemyCeilingCommand])
)
