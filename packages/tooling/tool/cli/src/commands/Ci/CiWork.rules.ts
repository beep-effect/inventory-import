/**
 * The turbo runs of a partition's work, as the partition table settles them: its tasks and workspaces, how many tasks
 * turbo starts at once, how many workers each test run starts, and the part of the slow tests it takes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { ToolRun } from "../../Tool.schema.ts"
import type { Partition } from "../Check/CiPartition.schema.ts"
import { PartitionWork } from "../Check/CiPartition.schema.ts"
import { packageFilters } from "../Check/CiPlan.rules.ts"

/** Turbo's options for a run of `width` tasks at once. */
const optionsOf = (input: {
  readonly partition: Partition
  readonly width: O.Option<number>
  readonly force: boolean
}): ReadonlyArray<string> => [
  "--summarize",
  ...(input.partition.runner.continueOnFailure ? ["--continue"] : []),
  ...input.width.pipe(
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
    SLOW_SHARD: PartitionWork.guards.Turbo(work)
      ? O.map(work.slowShard, (shard) => `${shard.index}/${shard.count}`)
      : O.none(),
    PROPERTY_RUNS:
      input.shortProperties && runner.propertyRuns === "ShortWhileNoCache" ? O.some("short") : O.none<string>()
  })
}

/**
 * The turbo runs of one partition's work, which start side by side: one, or two where the table starts a workspace
 * ahead of the others, whose run takes one task at a time and leaves the rest of the partition's width to them.
 *
 * **Details**
 *
 * `tasks` are the turbo tasks the plan gives the partition. A package partition reads them from `PLAN` itself, through
 * `check packages --part`. Empty for the laws, the browser journeys and a job of its own: other steps run those.
 *
 * @category getters
 */
export const workRuns = (input: {
  readonly partition: Partition
  readonly tasks: ReadonlyArray<string>
  readonly force: boolean
  readonly shortProperties: boolean
}): ReadonlyArray<ToolRun> => {
  const { partition, tasks, force } = input
  const width = partition.runner.concurrency
  const env = variablesOf(input)
  const turbo = ({ filters, atOnce }: { readonly filters: ReadonlyArray<string>; readonly atOnce: O.Option<number> }) =>
    ToolRun.make({
      tool: "turbo",
      args: ["run", ...tasks, ...filters, ...optionsOf({ partition, width: atOnce, force })],
      folder: ".",
      env
    })
  return PartitionWork.match({
    Packages: ({ selection }): ReadonlyArray<ToolRun> => [
      ToolRun.make({
        tool: "bun",
        args: [
          ...["run", "beep", "check", "packages", "--part", partition.id, "--"],
          ...packageFilters(selection),
          ...optionsOf({ partition, width, force })
        ],
        folder: ".",
        env
      })
    ],
    Turbo: ({ selection, ahead }): ReadonlyArray<ToolRun> =>
      O.match(ahead, {
        onNone: () => [turbo({ filters: packageFilters(selection), atOnce: width })],
        onSome: (workspace) => [
          turbo({ filters: [`--filter=${workspace}`], atOnce: O.some(1) }),
          turbo({
            filters: [...packageFilters(selection), `--filter=!${workspace}`],
            atOnce: O.map(width, (count) => Math.max(1, count - 1))
          })
        ]
      }),
    Laws: () => A.empty<ToolRun>(),
    Journeys: () => A.empty<ToolRun>(),
    Started: () => A.empty<ToolRun>()
  })(partition.work)
}
