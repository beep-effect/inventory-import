/**
 * The plan a run of CI allocates from the partition table, the check each allocated job runs again on it, the packing
 * of short partitions by weight, and the plan's lines for a person and for the workflow.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Result from "effect/Result"

import type { CiEvent } from "../Ci/Census.schema.ts"
import type { ChangeRead } from "./CheckProfile.schema.ts"
import { ChangeKind, profileOfRead, skipsWork } from "./CheckProfile.schema.ts"
import type { Partition, PartitionId, RequiredName } from "./CiPartition.schema.ts"
import {
  Allocation,
  CiPlan,
  LeftOut,
  LeftOutReason,
  MatrixRow,
  PartitionBin,
  PartitionReach,
  PlanGap
} from "./CiPartition.schema.ts"

/** The allocation of one partition on a pull request, or its leaving out, by its profile rule. */
const onPullRequest =
  (change: ChangeRead) =>
  (partition: Partition): Result.Result<Allocation, LeftOut> =>
    PartitionReach.match({
      Every: (): Result.Result<Allocation, LeftOut> =>
        Result.succeed(Allocation.make({ partition: partition.id, why: "every change runs it, documents included" })),
      Profiled: ({ job }): Result.Result<Allocation, LeftOut> => {
        const profile = profileOfRead(job)(change)
        if (!skipsWork(profile))
          return Result.succeed(Allocation.make({ partition: partition.id, why: profile.sentence }))
        const reason = ChangeKind.guards.Documents(profile.change)
          ? LeftOutReason.cases.DocumentsOnly.make({ files: profile.change.files })
          : LeftOutReason.cases.NotReached.make({ sentence: profile.sentence })
        return Result.fail(LeftOut.make({ partition: partition.id, reason }))
      }
    })(partition.reach)

/**
 * The plan of one run: a pull request allocates each partition its change reaches by the partition's profile rule,
 * the rule `check profile` answers each job with today, and leaves out the rest with the reason; a merge group and a
 * push allocate every partition, whatever the change.
 *
 * @category getters
 */
export const planFor = (input: {
  readonly event: CiEvent
  readonly change: ChangeRead
  readonly table: ReadonlyArray<Partition>
}): CiPlan => {
  const { event, change, table } = input
  const entries: ReadonlyArray<Result.Result<Allocation, LeftOut>> =
    event === "pull_request"
      ? A.map(table, onPullRequest(change))
      : A.map(table, (partition) =>
          Result.succeed(Allocation.make({ partition: partition.id, why: `a ${event} event runs every partition` }))
        )
  const allocated = A.flatMap(entries, (entry) => O.toArray(Result.getSuccess(entry)))
  const leftOut = A.flatMap(entries, (entry) => O.toArray(Result.getFailure(entry)))
  return CiPlan.make({ event, allocated, leftOut })
}

/** The partitions a plan allocates, by id. */
const held = (plan: CiPlan): ReadonlyArray<PartitionId> => A.map(plan.allocated, (entry) => entry.partition)

/**
 * The check an allocated job runs before its work: the plan derived again from the same event and change, compared
 * with the plan the job was given. A gap is the asking partition missing from the given plan, or a partition the
 * plan derived again allocates and the given one does not: a check that would not run. None when the plan holds.
 *
 * @category getters
 */
export const leftOut = (input: {
  readonly plan: CiPlan
  readonly partition: PartitionId
  readonly change: ChangeRead
  readonly table: ReadonlyArray<Partition>
}): ReadonlyArray<PlanGap> => {
  const given = held(input.plan)
  const derived = held(planFor({ event: input.plan.event, change: input.change, table: input.table }))
  const missing = A.contains(given, input.partition)
    ? A.empty<PlanGap>()
    : A.of<PlanGap>(PlanGap.cases.NotHeld.make({ partition: input.partition }))
  const withWork = A.map(
    A.filter(derived, (id) => !A.contains(given, id)),
    (partition): PlanGap => PlanGap.cases.LeftOutWithWork.make({ partition })
  )
  return A.appendAll(missing, withWork)
}

const heaviestFirst = Order.mapInput(Order.flip(Order.Number), (partition: Partition) => partition.weight)

/** One partition in a bin of its own. */
const binOf = (partition: Partition): PartitionBin =>
  PartitionBin.make({ partitions: [partition.id], weight: partition.weight })

/** A bin with one more partition in it. */
const added = (partition: Partition) => (bin: PartitionBin) =>
  PartitionBin.make({ partitions: A.append(bin.partitions, partition.id), weight: bin.weight + partition.weight })

/** The bins with a partition placed in the first that has room under the ceiling, or in a new one. */
const placed = (ceiling: number) => (partition: Partition) => (bins: ReadonlyArray<PartitionBin>) =>
  O.match(
    A.findFirstIndex(bins, (bin) => bin.weight + partition.weight <= ceiling),
    {
      onNone: () => A.append(bins, binOf(partition)),
      onSome: (at) => A.map(bins, (bin, index) => (index === at ? added(partition)(bin) : bin))
    }
  )

/**
 * Packs partitions onto runners by weight, first fit, heaviest first: each goes into the first bin whose weight it
 * keeps at or under the ceiling, in seconds, or opens a new one. A partition with a recorded reason to run alone, or
 * heavier than the ceiling by itself, is a bin of its own; the bins that run alone come after the packed ones, in the
 * order they were given.
 *
 * @category getters
 */
export const packByWeight = (input: {
  readonly partitions: ReadonlyArray<Partition>
  readonly ceiling: number
}): ReadonlyArray<PartitionBin> => {
  const shared = A.sort(
    A.filter(input.partitions, (partition) => O.isNone(partition.alone)),
    heaviestFirst
  )
  const packed = A.reduce(shared, A.empty<PartitionBin>(), (bins, partition) => placed(input.ceiling)(partition)(bins))
  const alone = A.map(
    A.filter(input.partitions, (partition) => O.isSome(partition.alone)),
    binOf
  )
  return A.appendAll(packed, alone)
}

/** A partition of the table by id. */
const partitionIn = (table: ReadonlyArray<Partition>) => (id: PartitionId) =>
  A.findFirst(table, (partition) => partition.id === id)

/** A partition's name, or its id where the table does not hold it. */
const nameIn = (table: ReadonlyArray<Partition>) => (id: PartitionId) =>
  O.match(partitionIn(table)(id), { onNone: () => id, onSome: (partition) => partition.name })

/** A count of changed files, in words. */
const changedFiles = (count: number): string => `${count} changed file${count === 1 ? "" : "s"}`

/** Why a partition was left out, as a person reads it. */
const reasonText: (reason: LeftOutReason) => string = LeftOutReason.match({
  DocumentsOnly: ({ files }) => `documents only (${changedFiles(files)}), which reach no package task`,
  NotReached: ({ sentence }) => sentence
})

/**
 * The plan as a person reads it: a heading with the event and the count, each partition it allocates with its job's
 * name, required name, weight and reason, and each it leaves out with its reason.
 *
 * @category formatting
 */
export const planLines = (input: {
  readonly plan: CiPlan
  readonly table: ReadonlyArray<Partition>
}): ReadonlyArray<string> => {
  const { plan, table } = input
  const total = plan.allocated.length + plan.leftOut.length
  const runs = A.map(plan.allocated, (entry) =>
    O.match(partitionIn(table)(entry.partition), {
      onNone: () => `  runs      ${entry.partition}: ${entry.why}`,
      onSome: (partition) =>
        `  runs      ${partition.name} [${partition.id}, ${partition.required}, ${partition.weight} s]: ${entry.why}`
    })
  )
  const skips = A.map(
    plan.leftOut,
    (entry) => `  left out  ${nameIn(table)(entry.partition)} [${entry.partition}]: ${reasonText(entry.reason)}`
  )
  return [`ci plan (${plan.event}): ${plan.allocated.length} of ${total} partitions allocated`, ...runs, ...skips]
}

/**
 * The words a job prints for a gap in its plan.
 *
 * @category formatting
 */
export const gapText: (gap: PlanGap) => string = PlanGap.match({
  NotHeld: ({ partition }) => `the plan this run was given does not hold ${partition}, the partition this job runs`,
  LeftOutWithWork: ({ partition }) =>
    `the plan this run was given leaves out ${partition}, which the same event and change give work: a check that would not run`
})

/**
 * The partitions a plan allocates that answer to one required name, by id, in the table's order.
 *
 * @category getters
 */
export const allocatedFor = (input: {
  readonly plan: CiPlan
  readonly table: ReadonlyArray<Partition>
  readonly required: RequiredName
}): ReadonlyArray<PartitionId> =>
  A.filter(held(input.plan), (id) =>
    O.exists(partitionIn(input.table)(id), (partition) => partition.required === input.required)
  )

/**
 * The rows of a run's matrix, one for each partition the plan allocates, in the table's order: what a workflow's
 * `strategy.matrix.include` takes.
 *
 * @category getters
 */
export const matrixRows = (input: {
  readonly plan: CiPlan
  readonly table: ReadonlyArray<Partition>
}): ReadonlyArray<MatrixRow> =>
  A.flatMap(held(input.plan), (id) =>
    O.toArray(
      O.map(partitionIn(input.table)(id), (partition) =>
        MatrixRow.make({ partition: partition.id, name: partition.name, required: partition.required })
      )
    )
  )
