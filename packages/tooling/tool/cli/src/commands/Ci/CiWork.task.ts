/**
 * `ci work`: runs the turbo work of each partition a runner holds, as the partition table and the run's plan give it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { CheckFailed, RepoError } from "../../Cli.errors.ts"
import type { Repo } from "../../Repo.service.ts"
import type { ToolFailed } from "../../Tool.schema.ts"
import { runTool } from "../../Tool.task.ts"
import { plannedTasks } from "../Check/CheckPackages.command.ts"
import type { PartitionId } from "../Check/CiPartition.schema.ts"
import { partitions } from "../Check/CiPartitions.data.ts"
import { journeysOf, partitionOf, partitionTasks } from "../Check/CiPlan.rules.ts"
import { workRuns } from "./CiWork.rules.ts"

/** Runs one partition's turbo work, its runs side by side, and waits for every run before it fails. */
const partitionWork = Effect.fn("Ci.work.partition")(function* (input: {
  readonly id: PartitionId
  readonly force: boolean
  readonly shortProperties: boolean
}): Effect.fn.Return<void, RepoError | ToolFailed, Repo | ChildProcessSpawner.ChildProcessSpawner> {
  const { id, force, shortProperties } = input
  const found = partitionOf({ table: partitions, partition: id })
  if (O.isNone(found))
    return yield* RepoError.make({ path: id, message: "The partition table does not hold this partition" })
  const partition = found.value
  if (A.isReadonlyArrayNonEmpty(journeysOf(partition)))
    return yield* Console.log(`ci work ${id}: ${partition.name}: browser journeys, each a step of the workflow`)
  const tasks = yield* plannedTasks({ part: id, whole: partitionTasks(partition) })
  const runs = workRuns({ partition, tasks, force, shortProperties })
  if (!A.isReadonlyArrayNonEmpty(runs))
    return yield* RepoError.make({
      path: id,
      message: "The partition table gives this partition no package or turbo work; its own step runs it"
    })
  yield* Console.log(`ci work ${id}: ${partition.name}`)
  const ended = yield* Effect.forEach(runs, (run) => runTool(run).pipe(Effect.scoped, Effect.result), {
    concurrency: "unbounded"
  })
  yield* Effect.forEach(ended, (result) => Effect.fromResult(result), { concurrency: 1, discard: true })
})

/**
 * Runs the partitions a runner holds, one after another, each after another's failure too, so a red job says
 * everything that is wrong. Names each partition that failed at the end and fails when one did.
 *
 * @category programs
 */
export const ciWorkStep = Effect.fn("Ci.work")(function* (input: {
  readonly partitions: ReadonlyArray<PartitionId>
  readonly force: boolean
  readonly shortProperties: boolean
}): Effect.fn.Return<void, CheckFailed, Repo | ChildProcessSpawner.ChildProcessSpawner> {
  const { force, shortProperties } = input
  const ended = yield* Effect.forEach(
    input.partitions,
    (id) =>
      Effect.result(partitionWork({ id, force, shortProperties })).pipe(
        Effect.map(Result.mapError((cause) => ({ id, cause })))
      ),
    { concurrency: 1 }
  )
  const failed = A.getFailures(ended)
  yield* Effect.forEach(
    failed,
    ({ id, cause }) =>
      Console.error(
        cause._tag === "ToolFailed"
          ? `ci work ${id}: failed, ${cause.tool} exited ${cause.code}`
          : `ci work ${id}: failed, ${cause.path}: ${cause.message}`
      ),
    { concurrency: 1, discard: true }
  )
  if (A.isReadonlyArrayNonEmpty(failed)) return yield* CheckFailed.make({})
})
