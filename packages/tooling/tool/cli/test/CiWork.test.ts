/**
 * `ci work` runs what the partition table gives each partition: its tasks and workspaces, both widths and its set of the
 * slow tests. The table is this repository's; nothing is spawned.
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
import { workRun } from "../src/commands/Ci/CiWork.rules.ts"

/** The run of a partition of the table, every task of it unless some are named. */
const runOf = (input: {
  readonly id: PartitionId
  readonly tasks?: ReadonlyArray<string>
  readonly workspaces?: ReadonlyArray<string>
  readonly force?: boolean
  readonly shortProperties?: boolean
}): O.Option<ToolRun> =>
  O.flatMap(partitionOf({ table: partitions, partition: input.id }), (partition) =>
    workRun({
      partition,
      tasks: input.tasks ?? partitionTasks(partition),
      workspaces: O.fromUndefinedOr(input.workspaces),
      force: input.force ?? false,
      shortProperties: input.shortProperties ?? false
    })
  )

describe("workRun", () => {
  it("hands a package partition to `check packages`, with its workspaces and both widths", () => {
    expect(runOf({ id: "rest-longest" })).toEqual(
      O.some(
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
      )
    )
  })

  it("runs for the workspaces the plan names, in place of the table's", () => {
    const filtersOf = (id: PartitionId) =>
      O.map(runOf({ id, workspaces: ["@x/a", "@x/b"] }), (run) =>
        A.filter(run.args, (word) => Str.startsWith("--filter")(word))
      )
    expect(filtersOf("rest-modeling")).toEqual(O.some(["--filter=@x/a", "--filter=@x/b"]))
    expect(filtersOf("slow-grid")).toEqual(O.some(["--filter=@x/a", "--filter=@x/b"]))
  })

  it("runs a turbo partition's tasks on its workspaces, with its part of the slow tests, and forces when asked", () => {
    expect(runOf({ id: "slow-others", force: true })).toEqual(
      O.some(
        ToolRun.make({
          tool: "turbo",
          args: [
            ...["run", "test:slow", "test:live", "--filter=@inventory/app"],
            ...["--summarize", "--continue", "--concurrency=2", "--force"]
          ],
          folder: ".",
          env: { VITEST_MAX_WORKERS: "3", SLOW_SET: "second" }
        })
      )
    )
  })

  it("runs the tasks the plan kept, not every task of the partition", () => {
    expect(O.map(runOf({ id: "web", tasks: ["lint"] }), (run) => A.take(run.args, 3))).toEqual(
      O.some(["run", "lint", "--filter=@inventory/catalog-web"])
    )
  })

  it("searches the access model on one partition and every other model at once on the next", () => {
    expect(O.map(runOf({ id: "verify" }), (run) => run.args)).toEqual(
      O.some(["run", "verify", "--filter=!@inventory/access-domain", "--summarize", "--continue", "--concurrency=3"])
    )
    expect(O.map(runOf({ id: "verify-access" }), (run) => run.args)).toEqual(
      O.some(["run", "verify", "--filter=@inventory/access-domain", "--summarize", "--continue", "--concurrency=2"])
    )
  })

  it("shortens the properties of the package checks and the screens alone", () => {
    const shortened = A.filter(partitions, ({ id }) =>
      O.exists(runOf({ id, shortProperties: true }), (run) => run.env["PROPERTY_RUNS"] === "short")
    )
    expect(A.map(shortened, ({ id }) => id)).toEqual([
      "rest-longest",
      "rest-catalog-domain",
      "cli-tests-second",
      "cli-tests-third",
      "rest-drivers",
      "rest-modeling-heavy",
      "rest-modeling",
      "rest-others",
      "rest-short",
      "rest-docs",
      "rest-app",
      "rest-app-companions",
      "rest-agent-record",
      "web"
    ])
    expect(A.some(partitions, ({ id }) => O.exists(runOf({ id }), (run) => "PROPERTY_RUNS" in run.env))).toBe(false)
  })

  it("gives every partition of `parts` and `model` its work with its width, and no journey or law any", () => {
    for (const partition of partitions) {
      const run = runOf({ id: partition.id })
      const job = jobOf(partition)
      const turbo =
        (O.contains(job, "parts") || O.contains(job, "model")) && A.isReadonlyArrayEmpty(journeysOf(partition))
      if (partition.id === "reason") continue
      expect(
        O.map(run, ({ args }) => A.some(args, Str.startsWith("--concurrency="))),
        partition.id
      ).toEqual(turbo ? O.some(true) : O.none())
    }
  })
})
