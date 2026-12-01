/**
 * `conflicts census [--at <rev>] [--after <rev>] [--limit <n>]`: every merge replayed, its conflicted files counted by
 * kind (goals/merge-conflicts, step 7), and with `--after`, the goal's count of the merges after a commit.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import type { Line } from "../../Report.schema.ts"
import { emit } from "../../Report.schema.ts"
import { CommandsRow, CommandsRows } from "../Docs/CommandsPage.schema.ts"
import { census } from "./Conflicts.task.ts"

/** `conflicts census`. */
export const conflictsCensusCommand = Command.make(
  "census",
  {
    at: Flag.String("at").pipe(
      Flag.withDescription("The commit whose merges are counted: every merge it reaches"),
      Flag.withDefault("origin/main")
    ),
    after: Flag.String("after").pipe(
      Flag.withDescription(
        "Count only the merges after this commit, oldest first, and fail on each that conflicted in bookkeeping only"
      ),
      Flag.optional
    ),
    limit: Flag.Int("limit").pipe(
      Flag.withDescription("With --after, how many merges are counted"),
      Flag.withDefault(50)
    )
  },
  (flags) => Effect.flatMap(census(flags), emit<Line>(identity))
).pipe(
  Command.withDescription(
    "Replay every merge with git merge-tree and count its conflicted files by kind: logs, status documents, generated files, root registries, source"
  ),
  Command.annotate(CommandsRows, [
    CommandsRow.make({
      table: "root",
      command: "`bun run beep conflicts census`",
      does: "Every merge reachable from `origin/main` (`--at <rev>`) replayed with `git merge-tree`, its conflicted files counted by kind: logs, status documents, generated files, root registries, source (goals/merge-conflicts, step 7). `--after <rev> [--limit 50]` is the goal's count: it fails on each of the first 50 merges after that commit that conflicted in bookkeeping only. Writes nothing"
    })
  ])
)

/** The `conflicts` group. */
export const conflictsCommand = Command.make("conflicts").pipe(
  Command.withDescription("Where merges conflict, measured from git"),
  Command.withSubcommands(A.make(conflictsCensusCommand))
)
