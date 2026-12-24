/**
 * `ci work`: the one step of `ci.yml` that runs the package checks, the tests and the model's checks a runner holds.
 *
 * @packageDocumentation
 */

import * as Argument from "effect/cli/Argument"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"

import { examples } from "../../Door.data.ts"
import { PartitionId } from "../Check/CiPartition.schema.ts"
import { ciWorkStep } from "./CiWork.task.ts"

/**
 * `ci work [--force] [--short-properties] <partition>...`.
 *
 * @category programs
 */
export const ciWorkCommand = Command.make(
  "work",
  {
    partitions: Argument.Literals("partition", PartitionId.literals).pipe(
      Argument.withDescription("A partition the runner holds; name each one, in the order they run"),
      Argument.atLeast(1)
    ),
    force: Flag.Boolean("force").pipe(
      Flag.withDescription("Run every task again instead of replaying turbo's cache"),
      Flag.withDefault(false)
    ),
    shortProperties: Flag.Boolean("short-properties").pipe(
      Flag.withDescription("Shorten the longest properties of the partitions whose settings allow it"),
      Flag.withDefault(false)
    )
  },
  ({ partitions, force, shortProperties }) => ciWorkStep({ partitions, force, shortProperties })
).pipe(
  Command.withShortDescription(
    "The package checks, tests and model checks of each partition a runner holds, as the partition table gives them"
  ),
  Command.withDescription(
    "`ci.yml`, jobs `parts` and `model`: runs the turbo work of each partition named, one after another and after another's failure too, then names the ones that failed and exits 1. The partition table gives each its workspaces, how many tasks turbo starts at once, the workers of each test run (VITEST_MAX_WORKERS), its part of the app's slow tests (SLOW_SHARD), and the workspace whose tasks start ahead in a turbo run beside the others. The plan in PLAN gives the tasks; without one, every task of the partition runs. A partition of browser journeys is passed over, since each journey is a step of the workflow. A partition of laws is refused: `check laws --part` runs it."
  ),
  examples([
    { words: "rest-app", does: "Checks, tests and builds the app and the workspaces that share its runner" },
    {
      words: "--force slow-others web",
      does: "Runs both partitions' tasks again, the second after a failure of the first too"
    }
  ])
)
