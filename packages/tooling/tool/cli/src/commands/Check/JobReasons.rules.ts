/**
 * Why a failed CI job failed, read from the annotations GitHub keeps on it: the package tasks that exited, or unknown.
 *
 * **Details**
 *
 * Turbo prints one annotation for each task that failed, naming the package and the task. A job's name mixes the type
 * check with lint, tests and builds, so only these lines say which of them refused.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { planningJob } from "../Ci/Relevance.rules.ts"
import type { JobAnnotation } from "../Orchestrator/Tell.schema.ts"
import type { Partition } from "./CiPartition.schema.ts"
import { PartitionWork } from "./CiPartition.schema.ts"
import { previousPartitionNames } from "./CiPartitions.data.ts"
import { JobReason } from "./Pressure.schema.ts"

/** The turbo task that runs a package's type check, which `hook edit` answers for on the written file. */
const typeCheckTask = "check"

/** How many failure annotations GitHub keeps from one step. A list this long may have lost the line that matters. */
const keptFromOneStep = 10

/** The line turbo leaves for a failed task: `command (<package folder>) <bun> run <task> exited (<code>)`. */
const failedTask = /^command \(.+\) \S*bun run (\S+) exited \(\d+\)/

const taskIn = (annotation: JobAnnotation): O.Option<string> =>
  O.flatMap(O.fromNullishOr(failedTask.exec(annotation.message)), (found) => A.get(found, 1))

const checksTypes = (work: PartitionWork): boolean =>
  PartitionWork.guards.Packages(work) || (PartitionWork.guards.Turbo(work) && A.contains(work.tasks, typeCheckTask))

/**
 * The names of the partitions whose work passes, present and former.
 *
 * **Details**
 *
 * A former name counts when the partition it answers to passes. One that took over only a step of its work, as the
 * app's took over the grid's typing from the slow tests, does not change what the earlier job ran.
 *
 * @category converting
 */
export const partitionNamesWhere = (input: {
  readonly table: ReadonlyArray<Partition>
  readonly passes: (work: PartitionWork) => boolean
}): ReadonlyArray<string> => {
  const passing = A.filter(input.table, (partition) => input.passes(partition.work))
  const isPassing = (id: Partition["id"]) => A.some(passing, (partition) => partition.id === id)
  const former = A.filter(previousPartitionNames, (previous) => isPassing(previous.id))
  return A.appendAll(
    A.map(passing, (partition) => partition.name),
    A.map(former, (previous) => previous.name)
  )
}

/**
 * The names of the jobs whose failure may be a type error, which the name alone does not settle.
 *
 * **Details**
 *
 * Every partition that runs the packages' type check, under its present and former names, and the planning job, which
 * runs the first laws itself on a change of documents only. The slow tests, the proofs, the journeys and Fallow run
 * neither, so their names already say that only CI answers.
 *
 * @category converting
 */
export const unsettledNamesOf = (table: ReadonlyArray<Partition>): HashSet.HashSet<string> =>
  HashSet.fromIterable(A.prepend(partitionNamesWhere({ table, passes: checksTypes }), planningJob))

/**
 * The reason a failed job's annotations give.
 *
 * **Details**
 *
 * Unknown when no annotation names a task. Unknown too when the list is as long as GitHub keeps from one step and
 * names no type check, because the line for one may have been dropped.
 *
 * @category converting
 */
export const jobReasonOf = (annotations: ReadonlyArray<JobAnnotation>): JobReason => {
  const failures = A.filter(annotations, (one) => one.annotation_level === "failure")
  const tasks = A.dedupe(A.getSomes(A.map(failures, taskIn)))
  const whole = failures.length < keptFromOneStep || A.contains(tasks, typeCheckTask)
  return whole && A.isReadonlyArrayNonEmpty(tasks)
    ? JobReason.cases.Named.make({ tasks })
    : JobReason.cases.Unknown.make({})
}

/**
 * Whether a job that failed for this reason could have been refused before a push.
 *
 * **Details**
 *
 * A failed type check could, whatever failed beside it. Lint, tests and builds alone could not: neither the edit hook
 * nor the pre-push hook runs them. An unknown reason counts as one that could, so it never improves the reading.
 *
 * @category predicates
 */
export const answersBeforePush = (reason: JobReason): boolean =>
  JobReason.match(reason, { Unknown: () => true, Named: ({ tasks }) => A.contains(tasks, typeCheckTask) })

/**
 * The words the report prints for a reason: the failed tasks in order, or "reason unknown".
 *
 * @category formatting
 */
export const reasonWords = (reason: JobReason): string =>
  JobReason.match(reason, {
    Unknown: () => "reason unknown",
    Named: ({ tasks }) => A.join(A.sort(tasks, Str.Order), " + ")
  })
