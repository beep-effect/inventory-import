/**
 * `deps`: the dependencies of every package, moved together.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { emit } from "../../Report.schema.ts"
import { runTool } from "../../Tool.task.ts"
import { tools } from "../../Tools.data.ts"
import { CommandsRow, CommandsRows } from "../Docs/CommandsPage.schema.ts"
import { bun, depsSentence, depsUpdate } from "./Deps.task.ts"
import { depsLockfile, lockfileSentence } from "./DepsLockfile.task.ts"

const dryRun = Flag.Boolean("dry-run").pipe(
  Flag.withDescription("Say what would move and what is held, and write nothing"),
  Flag.withDefault(false)
)

/** `deps update [--dry-run]`: moves every dependency that is not held to the registry's newest version. */
export const depsUpdateCommand = Command.make("update", { dryRun }, (flags) =>
  Effect.flatMap(depsUpdate(flags.dryRun ? "dry-run" : "write", bun), emit(depsSentence))
).pipe(
  Command.withDescription(
    "Move every dependency of every package to its newest version, except the ones .syncpackrc.json holds back"
  ),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run deps:update`",
      does: "Moves every dependency of every package to its newest version, except the ones `.syncpackrc.json` holds back (each is named with its reason and how to move it), runs `version-sync -- --write`, then `bun install` once, and says what moved from which version to which; a failed install puts every file back. `-- --dry-run` lists the moves and writes nothing. `deps:lint` and `deps:outdated` (syncpack) read the same packages and the same held list"
    })
  ])
)

/** `deps lockfile`: bun.lock holds what every package.json asks for, resolved again on a copy and compared. */
export const depsLockfileCommand = Command.make("lockfile", {}, () =>
  Effect.flatMap(depsLockfile(), emit(lockfileSentence))
).pipe(
  Command.withDescription(
    "Resolve a copy of every package.json offline and fail when the lockfile bun writes differs from bun.lock"
  ),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "check",
      command: "`lockfile:check`",
      does: "`bun.lock` holding what every package.json asks for, a copy resolved again and compared byte for byte"
    })
  ])
)

/** `deps lint`: syncpack's lint of every package's dependencies. */
export const depsLintCommand = Command.make("lint", {}, () => runTool(tools.depsLint)).pipe(
  Command.withDescription(
    "Every shared dependency's version once, in the root's catalog, and none written as a version (syncpack lint)"
  ),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep deps lint`",
      does: "syncpack's lint: a dependency more than one package uses has its version once, in the root's catalog, and each package.json says `\"catalog:\"` (`docs/sync-commands.md`)"
    })
  ])
)

/** `deps outdated`: which dependencies have a newer version; nothing is written. */
export const depsOutdatedCommand = Command.make("outdated", {}, () => runTool(tools.depsOutdated)).pipe(
  Command.withDescription(
    "Which dependencies have a newer version on the registry (syncpack update --check); nothing is written"
  ),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep deps outdated`",
      does: "Which dependencies have a newer version on the registry, read by syncpack against the same held list as `deps update`; nothing is written"
    })
  ])
)

/** The `deps` group. */
export const depsCommand = Command.make("deps").pipe(
  Command.withDescription("The dependencies of every package"),
  Command.withSubcommands([depsUpdateCommand, depsLockfileCommand, depsLintCommand, depsOutdatedCommand])
)
