/**
 * Measures the history's changes: the class of each path a commit changed, beside the type and scope its header
 * declares (explorations/change-taxonomy).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { example, examples } from "../../Door.data.ts"
import type { Line } from "../../Report.schema.ts"
import { emit } from "../../Report.schema.ts"
import { census } from "./Changes.task.ts"

/**
 * `changes census`.
 *
 * @category programs
 */
export const changesCensusCommand = Command.make(
  "census",
  {
    at: Flag.String("at").pipe(
      Flag.withDescription("The commit whose history is counted: every commit it reaches, merges left out"),
      Flag.withDefault("origin/main")
    ),
    limit: Flag.Int("limit").pipe(Flag.withDescription("Count only this many commits, the newest"), Flag.optional)
  },
  (flags) => Effect.flatMap(census(flags), emit<Line>(identity))
).pipe(
  Command.withShortDescription(
    "Count the classes of the paths each commit changed, beside the type and scope its header declares"
  ),
  Command.withDescription(
    "Read every commit reachable from `origin/main` (or `--at <rev>`, at most `--limit` of the newest), merges left out, with the paths it changed, and count: each path class (decision, packet, agent guidance, generated, docs, scratchpad, CI, dependency, configuration, migration, test, screen, schema, tooling, source, other) by the commits that touch it and those that touch it alone; how many classes a commit touches; the class sets each declared type comes with; the `docs` commits that touch code; and how often a declared scope names a workspace or packet the commit touched (explorations/change-taxonomy, research 04). Writes nothing."
  ),
  examples([
    { does: "Counts the path classes of every commit origin/main reaches" },
    { words: "--limit 500", does: "Counts the path classes of the newest 500 commits" }
  ])
)

/**
 * The `changes` group.
 *
 * @category programs
 */
export const changesCommand = Command.make("changes").pipe(
  Command.withDescription("What kinds of change the history holds, measured from git"),
  example({ words: "--help", does: "Lists the commands that measure the history's changes" }),
  Command.withSubcommands(A.make(changesCensusCommand))
)
