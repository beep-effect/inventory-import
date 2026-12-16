/**
 * The plan line a stand-in `beep ci plan --github` prints for the push hook's tests: the partitions it allocates,
 * every other partition of the table left out for one reason, encoded by the plan's own codec.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { LeftOutReason, PartitionId } from "../../src/commands/Check/CiPartition.schema.ts"
import { Allocation, CiPlan, LeftOut } from "../../src/commands/Check/CiPartition.schema.ts"
import { partitions } from "../../src/commands/Check/CiPartitions.data.ts"

/** `plan=` and the plan's JSON, as the plan job writes it: `allocated` run, the rest of the table left out. */
export const planLine = Effect.fnUntraced(function* (input: {
  readonly allocated: ReadonlyArray<PartitionId>
  readonly reason: LeftOutReason
}): Effect.fn.Return<string> {
  const plan = CiPlan.make({
    event: "pull_request",
    allocated: A.map(input.allocated, (partition) => Allocation.make({ partition, why: "reached" })),
    leftOut: A.map(
      A.filter(
        A.map(partitions, (partition) => partition.id),
        (id) => !A.contains(input.allocated, id)
      ),
      (partition) => LeftOut.make({ partition, reason: input.reason })
    )
  })
  const json = yield* CiPlan.FromJson.encodeEffect(plan).pipe(Effect.orDie)
  return `plan=${json}`
})
