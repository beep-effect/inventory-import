/**
 * `ci work` runs what the partition table gives each partition: its tasks and workspaces, both widths, its part of the
 * slow tests and the workspace that starts ahead. The table is this repository's; nothing is spawned.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { ToolRun } from "../src/Tool.schema.ts"
import type { PartitionId } from "../src/commands/Check/CiPartition.schema.ts"
import { partitions } from "../src/commands/Check/CiPartitions.data.ts"
import { jobOf, journeysOf, partitionOf, partitionTasks } from "../src/commands/Check/CiPlan.rules.ts"
import { workRuns } from "../src/commands/Ci/CiWork.rules.ts"

/** The runs of a partition of the table, every task of it unless some are named. */
const runsOf = (input: {
  readonly id: PartitionId
  readonly tasks?: ReadonlyArray<string>
  readonly force?: boolean
  readonly shortProperties?: boolean
}): ReadonlyArray<ToolRun> =>
  O.match(partitionOf({ table: partitions, partition: input.id }), {
    onNone: () => [],
    onSome: (partition) =>
      workRuns({
        partition,
        tasks: input.tasks ?? partitionTasks(partition),
        force: input.force ?? false,
        shortProperties: input.shortProperties ?? false
      })
  })

describe("workRuns", () => {
  it("hands a package partition to `check packages`, with its workspaces and both widths", () => {
    expect(runsOf({ id: "rest-longest" })).toEqual([
      ToolRun.make({
        tool: "bun",
        args: [
          ...["run", "beep", "check", "packages", "--part", "rest-longest", "--"],
          ...["--filter=@beep/repo-cli"],
          ...["--summarize", "--continue", "--concurrency=3"]
        ],
        folder: ".",
        env: { VITEST_MAX_WORKERS: "3" }
      })
    ])
  })

  it("runs a turbo partition's tasks on its workspaces, with its part of the slow tests, and forces when asked", () => {
    expect(runsOf({ id: "slow-others", force: true })).toEqual([
      ToolRun.make({
        tool: "turbo",
        args: [
          ...["run", "test:slow", "test:live", "--filter=@inventory/app"],
          ...["--summarize", "--continue", "--concurrency=2", "--force"]
        ],
        folder: ".",
        env: { VITEST_MAX_WORKERS: "3", SLOW_SET: "second" }
      })
    ])
  })

  it("runs the tasks the plan kept, not every task of the partition", () => {
    expect(A.map(runsOf({ id: "web", tasks: ["lint"] }), (run) => A.take(run.args, 3))).toEqual([
      ["run", "lint", "--filter=@inventory/catalog-web"]
    ])
  })

  it("starts the longest workspace ahead, one task at a time, beside the others", () => {
    expect(A.map(runsOf({ id: "verify" }), (run) => run.args)).toEqual([
      ["run", "verify", "--filter=@inventory/catalog-domain", "--summarize", "--continue", "--concurrency=1"],
      ["run", "verify", "--filter=!@inventory/catalog-domain", "--summarize", "--continue", "--concurrency=2"]
    ])
  })

  it("shortens the properties of the package checks and the screens alone", () => {
    const shortened = A.filter(partitions, ({ id }) =>
      A.some(runsOf({ id, shortProperties: true }), (run) => run.env["PROPERTY_RUNS"] === "short")
    )
    expect(A.map(shortened, ({ id }) => id)).toEqual([
      "rest-longest",
      "rest-catalog-domain",
      "cli-tests-second",
      "rest-drivers",
      "rest-modeling-heavy",
      "rest-modeling",
      "rest-others",
      "rest-docs",
      "rest-app",
      "rest-app-companions",
      "web"
    ])
    expect(A.some(partitions, ({ id }) => A.some(runsOf({ id }), (run) => "PROPERTY_RUNS" in run.env))).toBe(false)
  })

  it("gives every partition of `parts` and `model` its work, each run with its width, and no journey or law any", () => {
    for (const partition of partitions) {
      const runs = runsOf({ id: partition.id })
      const job = jobOf(partition)
      const turbo =
        (O.contains(job, "parts") || O.contains(job, "model")) && A.isReadonlyArrayEmpty(journeysOf(partition))
      if (partition.id === "reason") continue
      expect(A.isReadonlyArrayNonEmpty(runs), partition.id).toBe(turbo)
      for (const run of runs) expect(A.some(run.args, Str.startsWith("--concurrency=")), partition.id).toBe(true)
    }
  })
})
