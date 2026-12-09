/**
 * `deps`: the dependencies of every package, moved together.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import { emit } from "../../Report.schema.ts"
import { runTool } from "../../Tool.task.ts"
import { tools } from "../../Tools.data.ts"
import { DepsFinding, bun, depsUpdate } from "./Deps.task.ts"
import { LockfileFinding, depsLockfile } from "./DepsLockfile.task.ts"
import { depsLockfileStagedHook } from "./DepsLockfileStaged.task.ts"

const dryRun = Flag.Boolean("dry-run").pipe(
  Flag.withDescription("Say what would move and what is held, and write nothing"),
  Flag.withDefault(false)
)

/**
 * `deps update [--dry-run]`: moves every dependency that is not held to the registry's newest version.
 *
 * @category programs
 */
export const depsUpdateCommand = Command.make("update", { dryRun }, (flags) =>
  Effect.flatMap(depsUpdate(flags.dryRun ? "DryRun" : "Write", bun), emit(DepsFinding.depsSentence))
).pipe(
  Command.withShortDescription(
    "Move every dependency of every package to its newest version, except the ones .syncpackrc.json holds back"
  ),
  Command.withDescription(
    "Move every dependency of every package to its newest version, except the ones `.syncpackrc.json` holds back (each is named with its reason and how to move it), run `version-sync --write`, then `bun install` once, and say what moved from which version to which; a failed install puts every file back. `--dry-run` lists the moves and writes nothing. `deps lint` and `deps outdated` (syncpack) read the same packages and the same held list."
  ),
  examples([
    { words: "--dry-run", does: "Says which dependencies would move and which are held, and writes nothing" },
    { does: "Moves every dependency to its newest version, but the ones held back" }
  ])
)

const staged = Flag.Boolean("staged").pipe(
  Flag.withDescription(
    "The pre-commit hook's run: when a package.json, bun.lock or bunfig.toml is staged, rewrite bun.lock (`bun install --lockfile-only`) and add it to the commit; never fail"
  ),
  Flag.withDefault(false)
)

/**
 * `deps lockfile [--staged]`: bun.lock holds what every package.json asks for, resolved again on a copy and compared;
 * `--staged` brings bun.lock along with a staged package.json for the pre-commit hook.
 *
 * @category programs
 */
export const depsLockfileCommand = Command.make("lockfile", { staged }, (flags) =>
  flags.staged ? depsLockfileStagedHook() : Effect.flatMap(depsLockfile(), emit(LockfileFinding.lockfileSentence))
).pipe(
  Command.withShortDescription(
    "Resolve a copy of every package.json offline and fail when the lockfile bun writes differs from bun.lock; --staged for the pre-commit hook"
  ),
  Command.withDescription(
    "Check that `bun.lock` holds what every package.json asks for: resolve a copy of every package.json offline and fail when the lockfile bun writes differs from `bun.lock`, compared byte for byte. `--staged` is the pre-commit hook's run (`lefthook.yml`): when a package.json, `bun.lock` or `bunfig.toml` is staged it runs `bun install --lockfile-only` and adds a changed `bun.lock` to the commit; a `bun.lock` with unstaged changes of its own and a merge being committed are left alone, and it never fails the commit"
  ),
  examples([
    { does: "Fails when an offline resolve writes a lockfile other than bun.lock" },
    { words: "--staged", does: "Brings bun.lock up to the staged package.json files and adds it to the commit" }
  ])
)

/**
 * `deps lint`: syncpack's lint of every package's dependencies.
 *
 * @category programs
 */
export const depsLintCommand = Command.make("lint", {}, () => runTool(tools.depsLint)).pipe(
  Command.withShortDescription(
    "Every shared dependency's version once, in the root's catalog, and none written as a version (syncpack lint)"
  ),
  Command.withDescription(
    "syncpack's lint: a dependency more than one package uses has its version once, in the root's catalog, and each package.json says `\"catalog:\"`, never a version (`docs/sync-commands.md`)"
  ),
  example({ does: "Checks that every shared dependency's version is written once, in the root's catalog" })
)

/**
 * `deps outdated`: which dependencies have a newer version; nothing is written.
 *
 * @category programs
 */
export const depsOutdatedCommand = Command.make("outdated", {}, () => runTool(tools.depsOutdated)).pipe(
  Command.withShortDescription(
    "Which dependencies have a newer version on the registry (syncpack update --check); nothing is written"
  ),
  Command.withDescription(
    "Which dependencies have a newer version on the registry, read by syncpack (`syncpack update --check`) against the same held list as `deps update`; nothing is written"
  ),
  example({ does: "Lists the dependencies with a newer version on the registry, and writes nothing" })
)

/**
 * The `deps` group.
 *
 * @category programs
 */
export const depsCommand = Command.make("deps").pipe(
  Command.withDescription("The dependencies of every package"),
  example({ words: "--help", does: "Lists the dependency commands" }),
  Command.withSubcommands([depsUpdateCommand, depsLockfileCommand, depsLintCommand, depsOutdatedCommand])
)
