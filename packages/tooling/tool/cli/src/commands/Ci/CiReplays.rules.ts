/**
 * Which partitions of the merge queue's push to `main` only fetch stored results: the partitions worth asking about,
 * the turbo run that is asked, and how its answer is read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import { ToolRun } from "../../Tool.schema.ts"
import type { CiPlan, Partition, PartitionId } from "../Check/CiPartition.schema.ts"
import { PartitionWork } from "../Check/CiPartition.schema.ts"
import { replayedWork } from "../Check/CiPartitions.data.ts"
import { packageFilters, partitionOf, partitionTasks, selectionOf, workspaceFilters } from "../Check/CiPlan.rules.ts"
import type { DryRun } from "./CiReplays.schema.ts"

/**
 * What the plan asks turbo about one partition.
 *
 * @category models
 */
export interface ReplayQuestion {
  readonly partition: PartitionId
  /** The run `ci work` would make of the partition, asked for with `--dry=json`, which runs nothing. */
  readonly run: ToolRun
}

/** The tasks, the workspaces and the set of slow tests are the run's own, so turbo gives each task the same hash. */
const questionOf = (input: {
  readonly partition: Partition
  readonly tasks: ReadonlyArray<string>
  readonly workspaces: O.Option<ReadonlyArray<string>>
}): O.Option<ReplayQuestion> =>
  O.map(selectionOf(input.partition), (selection) => ({
    partition: input.partition.id,
    run: ToolRun.make({
      tool: "turbo",
      args: [
        "run",
        ...input.tasks,
        ...O.match(input.workspaces, { onNone: () => packageFilters(selection), onSome: workspaceFilters }),
        "--dry=json"
      ],
      folder: ".",
      env: R.getSomes({
        SLOW_SET: PartitionWork.guards.Turbo(input.partition.work)
          ? O.map(input.partition.work.slowSet, (slowSet) => slowSet.set)
          : O.none<string>()
      })
    })
  }))

/**
 * The questions of a run: one for each partition it allocates that weighs little once its results are stored.
 *
 * **Details**
 *
 * None unless the merge queue pushed the commit. The queue's own run wrote the results of that commit, and no other run
 * can expect to find its own. Nor is a partition asked about that the plan keeps for its extra steps alone, with no
 * turbo run.
 *
 * @category getters
 */
export const replayQuestions = (input: {
  readonly plan: CiPlan
  readonly table: ReadonlyArray<Partition>
  readonly queuePush: boolean
}): ReadonlyArray<ReplayQuestion> => {
  const { plan, table, queuePush } = input
  if (!queuePush || plan.event !== "push") return []
  const asked = A.filter(plan.allocated, ({ workspaces }) => !O.exists(workspaces, A.isReadonlyArrayEmpty))
  return A.flatMap(asked, (entry) =>
    partitionOf({ table, partition: entry.partition }).pipe(
      O.filter((partition) => O.isSome(partition.replay)),
      O.flatMap((partition) =>
        questionOf({
          partition,
          tasks: O.getOrElse(entry.tasks, () => partitionTasks(partition)),
          workspaces: entry.workspaces
        })
      ),
      O.toArray
    )
  )
}

/** Some task ids as a person reads them, the first three named. */
const named = (tasks: DryRun["tasks"]): string => {
  const more = tasks.length - 3
  const first = A.join(
    A.map(A.take(tasks, 3), (task) => task.taskId),
    ", "
  )
  return more > 0 ? `${first} and ${more} more` : first
}

/**
 * Whether a partition only fetches stored results, as turbo answered: a success where it does, else why not.
 *
 * **Details**
 *
 * Every task the partition plans, and every task those wait for, must have its result in the shared cache. A task its
 * package has no script for has none to store. A task turbo never stores runs on any runner: the ones whose time the
 * partition table counts pass, and any other keeps the partition from sharing.
 *
 * @category getters
 */
export const fetchesAll = (run: DryRun): Result.Result<void, string> => {
  const scripts = A.filter(run.tasks, (task) => task.command !== "<NONEXISTENT>")
  const stored = A.filter(scripts, (task) => task.resolvedTaskDefinition.cache)
  const missing = A.filter(stored, (task) => !task.cache.remote)
  if (A.isReadonlyArrayNonEmpty(missing))
    return Result.fail(`${missing.length} of ${stored.length} results are not stored: ${named(missing)}`)
  const works = A.filter(
    scripts,
    (task) => !task.resolvedTaskDefinition.cache && !A.contains(replayedWork, task.taskId)
  )
  if (A.isReadonlyArrayNonEmpty(works)) return Result.fail(`turbo never stores the result of ${named(works)}`)
  return A.isReadonlyArrayNonEmpty(stored) ? Result.void : Result.fail("it plans no task whose result turbo stores")
}
