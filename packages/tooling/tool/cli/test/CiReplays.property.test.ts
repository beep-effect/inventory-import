/**
 * What `ci plan` reads of turbo generates only valid values (SF-7), and whichever partitions are found stored, the rows
 * of the merge queue's push hold every partition once, in no more jobs than any other run takes.
 *
 * @packageDocumentation
 */

import { describe, prop } from "@effect/vitest"
import { assertTrue, deepStrictEqual } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ChangeRead } from "../src/commands/Check/CheckProfile.schema.ts"
import { FLEET_JOB_PREFIX, MatrixJob, PartitionId } from "../src/commands/Check/CiPartition.schema.ts"
import { packingCeilings, partitions, replayCeiling } from "../src/commands/Check/CiPartitions.data.ts"
import { matrixFor, planFor } from "../src/commands/Check/CiPlan.rules.ts"
import { DryRun, DryTask } from "../src/commands/Ci/CiReplays.schema.ts"
import { generates } from "./support/properties.ts"

describe("what `ci plan` reads of turbo", () => {
  generates({ name: "DryTask", schema: DryTask })
  generates({ name: "DryRun", schema: DryRun })
})

const plan = planFor({
  event: "push",
  change: ChangeRead.cases.Unread.make({ why: "every partition is wanted here" }),
  table: partitions,
  selectPush: true
})
const rowsOf = (held: ReadonlyArray<PartitionId>) =>
  A.flatMap(MatrixJob.literals, (job) =>
    matrixFor({ plan, table: partitions, job, ceiling: packingCeilings[job], stored: { held, ceiling: replayCeiling } })
  )
const idsOf = (rows: ReturnType<typeof rowsOf>) =>
  A.sort(
    A.flatMap(rows, (row) => row.partitions),
    Str.Order
  )
/** What a partition weighs with its results stored, and nothing for one the table never takes to fetch only. */
const fetching = (id: PartitionId) =>
  O.getOrElse(
    A.findFirst(partitions, (partition) => partition.id === id).pipe(O.flatMap((partition) => partition.replay)),
    () => 0
  )

describe("the rows of the merge queue's push", () => {
  const usual = rowsOf([])
  prop(
    "hold every partition once, whichever are found stored",
    [PartitionId.pipe(S.Array, Arbitrary.schema)],
    ([held]) => {
      const rows = rowsOf(held)
      deepStrictEqual(idsOf(rows), idsOf(usual))
      assertTrue(rows.length <= usual.length)
      for (const row of rows) {
        const asUsual = A.some(usual, (one) => one.name === row.name)
        // A runner keeps the times of its ten newest turbo runs, and each partition is one.
        assertTrue(row.partitions.length <= 10)
        assertTrue(asUsual || `${FLEET_JOB_PREFIX}${row.name}`.length <= 255)
        assertTrue(
          asUsual || Num.sumAll(A.map(row.partitions, fetching)) <= replayCeiling || row.partitions.length === 1
        )
      }
    }
  )
})
