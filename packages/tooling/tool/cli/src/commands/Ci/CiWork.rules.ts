/**
 * The turbo run of a partition's work, as the partition table settles it: its tasks and workspaces, how many tasks
 * turbo starts at once, how many workers each test run starts, and the set of the slow tests it takes.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as R from "effect/Record"

import { ToolRun } from "../../Tool.schema.ts"
import type { Partition } from "../Check/CiPartition.schema.ts"
import { PartitionWork } from "../Check/CiPartition.schema.ts"
import { packageFilters } from "../Check/CiPlan.rules.ts"

/** Turbo's options for a partition's run, its width among them. */
const optionsOf = (input: { readonly partition: Partition; readonly force: boolean }): ReadonlyArray<string> => [
  "--summarize",
  ...(input.partition.runner.continueOnFailure ? ["--continue"] : []),
  ...input.partition.runner.concurrency.pipe(
    O.map((count) => `--concurrency=${count}`),
    O.toArray
  ),
  ...(input.force ? ["--force"] : [])
]

/** The variables a partition's tasks read, each absent where the table settles none. */
const variablesOf = (input: { readonly partition: Partition; readonly shortProperties: boolean }) => {
  const { runner, work } = input.partition
  return R.getSomes({
    VITEST_MAX_WORKERS: O.map(runner.vitestWorkers, (count) => `${count}`),
    SLOW_SET: PartitionWork.guards.Turbo(work) ? O.map(work.slowSet, (slowSet) => slowSet.set) : O.none(),
    PROPERTY_RUNS:
      input.shortProperties && runner.propertyRuns === "ShortWhileNoCache" ? O.some("short") : O.none<string>()
  })
}

/**
 * The turbo run of one partition's work.
 *
 * **Details**
 *
 * `tasks` are the turbo tasks the plan gives the partition. A package partition reads them from `PLAN` itself, through
 * `check packages --part`. None for the laws, the browser journeys and a job of its own: other steps run those.
 *
 * @category getters
 */
export const workRun = (input: {
  readonly partition: Partition
  readonly tasks: ReadonlyArray<string>
  readonly force: boolean
  readonly shortProperties: boolean
}): O.Option<ToolRun> => {
  const { partition, tasks, force } = input
  const options = optionsOf({ partition, force })
  const env = variablesOf(input)
  return PartitionWork.match({
    Packages: ({ selection }) =>
      O.some(
        ToolRun.make({
          tool: "bun",
          args: [
            ...["run", "beep", "check", "packages", "--part", partition.id, "--"],
            ...packageFilters(selection),
            ...options
          ],
          folder: ".",
          env
        })
      ),
    Turbo: ({ selection }) =>
      O.some(
        ToolRun.make({
          tool: "turbo",
          args: ["run", ...tasks, ...packageFilters(selection), ...options],
          folder: ".",
          env
        })
      ),
    Laws: () => O.none<ToolRun>(),
    Journeys: () => O.none<ToolRun>(),
    Started: () => O.none<ToolRun>()
  })(partition.work)
}
