/**
 * `ci work` runs what the partition table gives each partition: its tasks and workspaces, both widths and its set of the
 * slow tests; and it runs the partitions of one runner one after another. The table is this repository's. The tools are
 * stood in for, so no turbo starts.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Sink from "effect/Sink"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { ToolRun } from "../src/Tool.schema.ts"
import type { PartitionId } from "../src/commands/Check/CiPartition.schema.ts"
import { partitions } from "../src/commands/Check/CiPartitions.data.ts"
import { jobOf, journeysOf, partitionOf, partitionTasks } from "../src/commands/Check/CiPlan.rules.ts"
import { workRun } from "../src/commands/Ci/CiWork.rules.ts"
import { ciWorkStep } from "../src/commands/Ci/CiWork.task.ts"
import { consoleMark, printedSince } from "./support/console.ts"
import { inTree } from "./support/tree.ts"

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
      "app-tests-second",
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

describe("ciWorkStep", () => {
  const { Exited } = Data.taggedEnum<ChildProcessSpawner.ExitStatus>()

  /** What a tool works on, at which width and on which part of the slow tests. */
  const lineOf = ({ args, options }: ChildProcess.StandardCommand) => {
    const words = A.filter(args, P.isString)
    const width = A.findFirst(words, Str.startsWith("--concurrency="))
    const what = A.get(words, A.contains(words, "--part") ? 5 : 1)
    const given = (name: string) => O.filter(R.get(options.env ?? {}, name), P.isString)
    const workers = O.getOrElse(given("VITEST_MAX_WORKERS"), () => "unset")
    const set = O.getOrElse(given("SLOW_SET"), () => "none")
    return A.join([...A.getSomes([what, width]), `workers ${workers}`, `set ${set}`], " ")
  }

  /** Each tool as it starts and as it ends, in order, where the tool of `fails` exits 1. */
  const worked = (input: {
    readonly partitions: ReadonlyArray<PartitionId>
    readonly fails: string
    /** Whether the tool that fails writes turbo's record first. */
    readonly records?: boolean
  }) =>
    inTree(
      {},
      Effect.gen(function* () {
        const repo = yield* Repo
        const folder = repo.join(repo.root, ".turbo/runs")
        const events = yield* Ref.make(A.empty<string>())
        const spawner = ChildProcessSpawner.make(
          Effect.fnUntraced(function* (command): Effect.fn.Return<ChildProcessSpawner.ChildProcessHandle> {
            const line = command.pipe(
              O.liftPredicate(ChildProcess.isStandardCommand),
              O.match({ onNone: () => "", onSome: lineOf })
            )
            yield* Ref.update(events, A.append(`start ${line}`))
            if (input.records === true) yield* repo.write(repo.join(folder, "3a.json"), "{}").pipe(Effect.orDie)
            // The tool gives way before it ends, so a second one would start here were any to run beside it.
            const exitCode = Effect.yieldNow.pipe(
              Effect.repeat({ times: 20 }),
              Effect.andThen(Ref.update(events, A.append(`end ${line}`))),
              Effect.as(ChildProcessSpawner.ExitCode(Str.startsWith(input.fails)(line) ? 1 : 0))
            )
            return ChildProcessSpawner.makeHandle({
              pid: ChildProcessSpawner.ProcessId(1),
              exitCode,
              exitStatus: Effect.map(exitCode, (code) => Exited({ code })),
              isRunning: Effect.succeed(false),
              kill: () => Effect.void,
              stdin: Sink.drain,
              stdout: Stream.empty,
              stderr: Stream.empty,
              all: Stream.empty,
              getInputFd: () => Sink.drain,
              getOutputFd: () => Stream.empty,
              unref: Effect.succeed(Effect.void)
            })
          })
        )
        const mark = yield* consoleMark
        const ended = yield* ciWorkStep({ partitions: input.partitions, force: false, shortProperties: false }).pipe(
          Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
          Effect.result
        )
        const left = yield* repo.entries(folder)
        return {
          passed: Result.isSuccess(ended),
          events: yield* Ref.get(events),
          said: yield* printedSince(mark),
          left: A.map(left, (entry) => entry.name)
        }
      })
    )

  it.effect(
    "runs a runner's partitions one after another, each at its own width, after another's failure too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const { passed, events, said } = yield* worked({
        partitions: ["mutants", "slow-others", "rest-longest", "fold"],
        fails: "mutants:sample"
      })
      const lines = [
        "mutants:sample --concurrency=2 workers 2 set none",
        "test:slow --concurrency=2 workers 3 set second",
        "rest-longest --concurrency=3 workers 3 set none",
        "fold --concurrency=2 workers unset set none"
      ]
      expect(events).toEqual(A.flatMap(lines, (line) => [`start ${line}`, `end ${line}`]))
      expect(passed).toBe(false)
      expect(said).toContain("ci work mutants: failed, turbo exited 1")
      expect(said).not.toContain("ci work fold: failed")
    })
  )

  it.effect(
    "leaves a file for a partition that failed without a record of turbo's, and none for one that has its record",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const died = yield* worked({ partitions: ["mutants", "fold"], fails: "mutants:sample" })
      expect(died.left).toEqual(["mutants.no-record.json"])
      const recorded = yield* worked({ partitions: ["mutants"], fails: "mutants:sample", records: true })
      expect(recorded).toMatchObject({ passed: false, left: ["3a.json"] })
    })
  )
})
