/**
 * The merge queue's push to `main` shares runners among the partitions that only fetch stored results. Which partitions
 * are asked about and on which runs, how turbo's answer is read, what a question that fails leaves, the rows the answer
 * gives, and that every reader of a run splits a shared row's name back into its checks. Turbo is stood in for: nothing
 * here starts it or reaches a cache.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as ConfigProvider from "effect/ConfigProvider"
import * as DateTime from "effect/DateTime"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import { RepoError } from "../src/Cli.errors.ts"
import type { Repo } from "../src/Repo.service.ts"
import { toolAnswer } from "../src/Repo.service.ts"
import { ChangeRead, LockReach, ProfilePackage } from "../src/commands/Check/CheckProfile.schema.ts"
import { CheckRun, lastConclusion } from "../src/commands/Check/CheckReplay.schema.ts"
import type { Partition, PlanEvent } from "../src/commands/Check/CiPartition.schema.ts"
import { FLEET_JOB_PREFIX, MatrixJob, PartitionId, PartitionWork } from "../src/commands/Check/CiPartition.schema.ts"
import { packingCeilings, partitions, replayCeiling, replayedWork } from "../src/commands/Check/CiPartitions.data.ts"
import { jobOf, journeysOf, matrixFor, partitionTasks, planFor } from "../src/commands/Check/CiPlan.rules.ts"
import { RunnerLine } from "../src/commands/Ci/Ci.schema.ts"
import { matrixOutputs } from "../src/commands/Ci/CiPlan.task.ts"
import type { ReplayQuestion } from "../src/commands/Ci/CiReplays.rules.ts"
import { fetchesAll, replayQuestions } from "../src/commands/Ci/CiReplays.rules.ts"
import { DryRun, DryTask } from "../src/commands/Ci/CiReplays.schema.ts"
import { partitionsStored, replayQuestionLimit } from "../src/commands/Ci/CiReplays.task.ts"
import { workRun } from "../src/commands/Ci/CiWork.rules.ts"
import { jobVerdict, timesArtifactOf } from "../src/commands/Ci/Relevance.rules.ts"
import { WORK_STEP, jobKey, mainRunOf } from "../src/commands/Pr/PrMerge.rules.ts"
import { MainRun, RunAttempt } from "../src/commands/Pr/PrMerge.schema.ts"
import { consoleMark, printedSince } from "./support/console.ts"
import { inTree, json, repoRunLayer } from "./support/tree.ts"

const unread = ChangeRead.cases.Unread.make({ why: "every partition is wanted here" })
const planOf = (event: PlanEvent) => planFor({ event, change: unread, table: partitions, selectPush: true })
const queuePush = planOf("push")
const ids = (table: ReadonlyArray<Partition>) => A.map(table, ({ id }) => id)
const fetched = A.filter(partitions, ({ replay }) => O.isSome(replay))

/** Every partition a list of ids names, as the table has it. */
const members = (held: ReadonlyArray<PartitionId>) => A.filter(partitions, ({ id }) => A.contains(held, id))

/** A task as `--dry=json` prints it: stored in the shared cache unless a case says otherwise. */
const task = (input: {
  readonly id: string
  readonly remote?: boolean
  readonly kept?: boolean
  readonly command?: string
}) =>
  DryTask.make({
    taskId: input.id,
    command: input.command ?? "vitest run",
    cache: { remote: input.remote ?? true },
    resolvedTaskDefinition: { cache: input.kept ?? true }
  })

const dryRun = (tasks: ReadonlyArray<DryTask>) => DryRun.make({ tasks })

describe("the partitions asked about", () => {
  it("are, on the queue's push, those the table gives a weight for fetching, each asked for the work `ci work` runs", () => {
    const questions = replayQuestions({ plan: queuePush, table: partitions, queuePush: true })
    expect(A.map(questions, ({ partition }) => partition)).toEqual(ids(fetched))
    for (const { partition, run } of questions) {
      const [found] = members([partition])
      if (found === undefined) return expect.fail(partition)
      const work = workRun({
        partition: found,
        tasks: partitionTasks(found),
        workspaces: O.none(),
        force: false,
        shortProperties: false
      })
      const words = O.match(work, { onNone: () => A.empty<string>(), onSome: ({ args }) => args })
      const only = A.filter(words, Str.startsWith("--filter="))
      expect(run.tool, partition).toBe("turbo")
      expect(run.args, partition).toEqual(["run", ...partitionTasks(found), ...only, "--dry=json"])
      // The set of slow tests is in the tasks' hash. The width is not, and the runs of properties are never cut on main.
      expect(run.env["SLOW_SET"], partition).toBe(O.getOrUndefined(work)?.env["SLOW_SET"])
    }
  })

  it("are none for a merge group, a pull request, the night and a push the queue did not make", () => {
    const events: ReadonlyArray<PlanEvent> = ["merge_group", "pull_request", "schedule", "workflow_dispatch"]
    for (const event of events)
      for (const queue of [true, false])
        expect(replayQuestions({ plan: planOf(event), table: partitions, queuePush: queue }), event).toEqual([])
    expect(replayQuestions({ plan: queuePush, table: partitions, queuePush: false })).toEqual([])
  })

  it("are of `parts` and `model` alone, each with turbo work: no law, no browser journey, no job of its own", () => {
    for (const partition of fetched) {
      expect(["parts", "model"], partition.id).toContain(O.getOrUndefined(jobOf(partition)))
      expect(journeysOf(partition), partition.id).toEqual([])
      expect(PartitionWork.guards.Laws(partition.work), partition.id).toBe(false)
    }
    // Every other partition of those two jobs is a browser journey, which stores no result.
    const others = A.filter(partitions, (partition) => {
      const job = jobOf(partition)
      return O.isNone(partition.replay) && (O.contains(job, "parts") || O.contains(job, "model"))
    })
    expect(A.every(others, (partition) => A.isReadonlyArrayNonEmpty(journeysOf(partition)))).toBe(true)
  })

  it("are asked for the tasks the plan kept, where it kept some", () => {
    const [entry] = A.filter(queuePush.allocated, ({ partition }) => partition === "web")
    if (entry === undefined) return expect.fail("the plan holds no `web`")
    const plan = Struct.assign(queuePush, { allocated: [Struct.assign(entry, { tasks: O.some(["lint"]) })] })
    const questions = replayQuestions({ plan, table: partitions, queuePush: true })
    expect(A.map(questions, ({ run }) => A.take(run.args, 2))).toEqual([["run", "lint"]])
  })

  it("are asked for the workspaces the plan kept, and not at all where it kept none", () => {
    const [entry] = A.filter(queuePush.allocated, ({ partition }) => partition === "rest-short")
    if (entry === undefined) return expect.fail("the plan holds no `rest-short`")
    const asked = (workspaces: ReadonlyArray<string>) => {
      const plan = Struct.assign(queuePush, { allocated: [Struct.assign(entry, { workspaces: O.some(workspaces) })] })
      const questions = replayQuestions({ plan, table: partitions, queuePush: true })
      return A.map(questions, ({ run }) => A.filter(run.args, Str.startsWith("--filter=")))
    }
    expect(asked(["@beep/schema"])).toEqual([["--filter=@beep/schema"]])
    expect(asked([])).toEqual([])
  })
})

describe("turbo's answer about a partition", () => {
  const held = task({ id: "@beep/schema#test" })

  it("is that it only fetches when the shared cache holds every result", () => {
    expect(fetchesAll(dryRun([held, task({ id: "@beep/schema#lint" })]))).toEqual(Result.void)
  })

  it("names a result that is not stored, in a task it plans or in one it waits for", () => {
    const missing = task({ id: "@beep/schema#build", remote: false })
    expect(fetchesAll(dryRun([held, missing]))).toEqual(
      Result.fail("1 of 2 results are not stored: @beep/schema#build")
    )
    const many = A.map(["a", "b", "c", "d", "e"], (id) => task({ id, remote: false }))
    expect(fetchesAll(dryRun(many))).toEqual(Result.fail("5 of 5 results are not stored: a, b, c and 2 more"))
  })

  it("does not count a task with no script, or one the table's weights already count as run again", () => {
    const nothing = task({ id: "@beep/schema#transit", command: "<NONEXISTENT>", remote: false })
    const again = A.map(replayedWork, (id) => task({ id, remote: false, kept: false }))
    expect(fetchesAll(dryRun([held, nothing, ...again]))).toEqual(Result.void)
  })

  it("is that it has work when it plans any other task turbo never stores, or no task at all", () => {
    const service = task({ id: "@inventory/app#deploy", remote: false, kept: false })
    expect(fetchesAll(dryRun([held, service]))).toEqual(
      Result.fail("turbo never stores the result of @inventory/app#deploy")
    )
    expect(fetchesAll(dryRun([]))).toEqual(Result.fail("it plans no task whose result turbo stores"))
  })
})

describe("asking the shared cache", () => {
  const questions = A.filter(
    replayQuestions({ plan: queuePush, table: partitions, queuePush: true }),
    ({ partition }) => A.contains(["web", "prove", "fold"], partition)
  )
  const answered = (input: { readonly stdout: string; readonly code?: number }) =>
    toolAnswer({ code: input.code ?? 0, stdout: input.stdout, stderr: "the cache said no", bytes: new Uint8Array() })
  const allHeld = json(dryRun([task({ id: "@beep/schema#test" })]))
  const oneMissing = json(dryRun([task({ id: "@beep/schema#test", remote: false })]))

  /** What a program that asks the shared cache answers and prints, with turbo stood in for by `reply`. */
  const answersOf = <Held, E>(input: {
    readonly reply: (args: ReadonlyArray<string>) => Effect.Effect<ReturnType<typeof answered>, RepoError>
    readonly cache?: string
    readonly program: Effect.Effect<Held, E, Repo>
  }) =>
    inTree(
      {},
      Effect.gen(function* () {
        const runs = yield* Ref.make(A.empty<ReadonlyArray<string>>())
        const mark = yield* consoleMark
        const standIn = yield* Layer.build(
          repoRunLayer((_, args) => Ref.update(runs, A.append(args)).pipe(Effect.andThen(input.reply(args))))
        )
        const held = yield* input.program.pipe(
          Effect.provideContext(standIn),
          Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromUnknown({ TURBO_API: input.cache ?? "https://cache.example" })
          )
        )
        return { held, runs: yield* Ref.get(runs), said: yield* printedSince(mark) }
      })
    )
  /** What some questions are answered and what is printed. */
  const stored = (input: {
    readonly reply: (args: ReadonlyArray<string>) => Effect.Effect<ReturnType<typeof answered>, RepoError>
    readonly cache?: string
    readonly asked?: ReadonlyArray<ReplayQuestion>
  }) => answersOf({ ...input, program: partitionsStored(input.asked ?? questions) })

  it.effect(
    "packs the matrices the plan's step writes, on the queue's push alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const written = (queue: boolean) =>
        answersOf({
          reply: () => Effect.succeed(answered({ stdout: allHeld })),
          program: matrixOutputs({ plan: queuePush, queuePush: queue })
        }).pipe(
          Effect.map(({ held, runs }) => ({
            asked: runs.length,
            rows: A.map(A.filter(held, RunnerLine.guards.Plain), ({ name, value }) => [
              name,
              Str.split('"partitions":')(value).length - 1
            ])
          }))
        )
      const packed = yield* written(true)
      expect(packed.rows).toEqual([
        ["laws", 9],
        ["parts", 8],
        ["model", 2],
        ["reason", 1]
      ])
      expect(packed.asked).toBe(fetched.length)
      const usual = yield* written(false)
      expect(usual.rows).toEqual([
        ["laws", 9],
        ["parts", 21],
        ["model", 6],
        ["reason", 1]
      ])
      expect(usual.asked).toBe(0)
    })
  )

  it.effect(
    "names every partition whose results are all held, and why another is not",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const { held, runs, said } = yield* stored({
        reply: (args) => Effect.succeed(answered({ stdout: A.contains(args, "prove") ? oneMissing : allHeld }))
      })
      expect(held).toEqual(["web", "fold"])
      expect(runs).toHaveLength(3)
      expect(said).toBe(
        A.join(
          [
            "ci plan: 2 of 3 partitions only fetch stored results, and may share runners: web, fold",
            "  has work  prove: 1 of 1 results are not stored: @beep/schema#test"
          ],
          "\n"
        )
      )
    })
  )

  it.effect(
    "names none when turbo fails about one partition, or prints what cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const failed = yield* stored({
        reply: (args) => Effect.succeed(answered({ stdout: allHeld, code: A.contains(args, "prove") ? 1 : 0 }))
      })
      expect(failed.held).toEqual([])
      expect(failed.said).toBe(
        "ci plan: the runners are shared as on any other run: prove: turbo exited 1: the cache said no"
      )
      const unreadable = yield* stored({ reply: () => Effect.succeed(answered({ stdout: "WARNING no cache" })) })
      expect(unreadable.held).toEqual([])
      expect(unreadable.said).toContain("turbo's answer could not be read")
      const unstarted = yield* stored({
        reply: () => Effect.fail(RepoError.make({ path: "turbo", message: "not installed" }))
      })
      expect(unstarted.held).toEqual([])
      expect(unstarted.said).toContain("turbo: not installed")
    })
  )

  it.effect(
    "asks nothing with no shared cache, and nothing where no partition is asked about",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const reply = () => Effect.succeed(answered({ stdout: allHeld }))
      const without = yield* stored({ reply, cache: "" })
      expect(without).toEqual({
        held: [],
        runs: [],
        said: "ci plan: the runners are shared as on any other run: no shared cache is set"
      })
      const unasked = yield* stored({ reply, asked: [] })
      expect(unasked).toEqual({ held: [], runs: [], said: "" })
    })
  )

  it.effect(
    "names none once the time is spent, though other questions were answered",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Scope.Scope> {
      const waiting = yield* Deferred.make<void>()
      const asking = yield* Effect.forkChild(
        stored({
          reply: (args) =>
            A.contains(args, "prove")
              ? Deferred.succeed(waiting, undefined).pipe(Effect.andThen(Effect.never))
              : Effect.succeed(answered({ stdout: allHeld }))
        })
      )
      yield* Deferred.await(waiting)
      yield* TestClock.adjust(replayQuestionLimit)
      const { held, said } = yield* Fiber.join(asking)
      expect(held).toEqual([])
      expect(said).toBe("ci plan: the runners are shared as on any other run: turbo did not answer within 40s")
    })
  )
})

/** The rows of a job on the queue's push, with the results of `held` found in the shared cache. */
const rowsOf = (input: { readonly job: MatrixJob; readonly held?: ReadonlyArray<PartitionId> }) =>
  matrixFor({
    plan: queuePush,
    table: partitions,
    job: input.job,
    ceiling: packingCeilings[input.job],
    stored: { held: input.held ?? [], ceiling: replayCeiling }
  })
const everyRow = (held: ReadonlyArray<PartitionId>) => A.flatMap(MatrixJob.literals, (job) => rowsOf({ job, held }))
const partitionsOf = (held: ReadonlyArray<PartitionId>) => A.map(everyRow(held), (row) => row.partitions)
const allFetched = ids(fetched)

describe("the rows of the queue's push", () => {
  it("are today's, field for field, when no result is known to be stored", () => {
    for (const job of MatrixJob.literals)
      expect(rowsOf({ job }), job).toEqual(
        matrixFor({ plan: queuePush, table: partitions, job, ceiling: packingCeilings[job] })
      )
  })

  it("are fewer when every result is stored, the partitions that otherwise run alone among them", () => {
    const counts = (held: ReadonlyArray<PartitionId>) =>
      A.map(MatrixJob.literals, (job) => [job, rowsOf({ job, held }).length])
    expect(counts([])).toEqual([
      ["laws", 9],
      ["parts", 21],
      ["model", 6],
      ["reason", 1]
    ])
    expect(counts(allFetched)).toEqual([
      ["laws", 9],
      ["parts", 8],
      ["model", 2],
      ["reason", 1]
    ])
    const alone = A.filter(fetched, (partition) => O.isSome(partition.alone))
    const together = A.flatten(A.filter(partitionsOf(allFetched), (row) => row.length > 1))
    expect(A.some(alone, ({ id }) => A.contains(together, id))).toBe(true)
  })

  it("leave the laws, the browser journeys and the reasoner on the runners they have", () => {
    expect(rowsOf({ job: "laws", held: allFetched })).toEqual(rowsOf({ job: "laws" }))
    expect(rowsOf({ job: "reason", held: allFetched })).toEqual(rowsOf({ job: "reason" }))
    const journeys = A.filter(rowsOf({ job: "parts", held: allFetched }), (row) =>
      A.isReadonlyArrayNonEmpty(row.journeys)
    )
    expect(A.map(journeys, (row) => row.partitions)).toEqual([
      ["journeys-second"],
      ["two-reviewers"],
      ["journeys-third"]
    ])
  })

  it("keep today's rows for the partitions with work, less those that only fetch, whichever two have work", () => {
    const usual = partitionsOf([])
    const pairs = A.flatMap(allFetched, (one, at) => A.map(A.drop(allFetched, at + 1), (other) => [one, other]))
    for (const pair of pairs) {
      const rows = partitionsOf(A.filter(allFetched, (id) => !A.contains(pair, id)))
      const holding = A.filter(rows, (row) => A.some(pair, (id) => A.contains(row, id)))
      const before = A.filter(usual, (row) => A.some(pair, (id) => A.contains(row, id)))
      const kept = A.map(before, (row) => A.filter(row, (id) => A.contains(pair, id) || !A.contains(allFetched, id)))
      expect(holding, A.join(pair, " and ")).toEqual(expect.arrayContaining(kept))
      expect(holding).toHaveLength(kept.length)
    }
  })

  it("never let one set of a package's slow tests speak for another: the plan gives a change every set or none", () => {
    // The sets share turbo's name for their task, by which the merge gate clears a failed one.
    const sets = A.filter(partitions, ({ work }) => PartitionWork.guards.Turbo(work) && O.isSome(work.slowSet))
    expect(sets.length).toBeGreaterThan(1)
    const change = ChangeRead.cases.Read.make({
      base: "base",
      packages: [
        ProfilePackage.make({ name: "@inventory/app", dir: "apps/inventory", scripts: ["test:slow"], dependencies: [] })
      ],
      taskReads: [],
      taskSpecs: [],
      changedFiles: ["apps/inventory/test/server/Pwned.test.ts"],
      lock: LockReach.cases.NotRead.make({})
    })
    const plan = planFor({ event: "push", change, table: partitions, selectPush: true })
    const entries = A.filter(plan.allocated, ({ partition }) => A.contains(ids(sets), partition))
    expect(A.map(entries, ({ partition }) => partition)).toEqual(ids(sets))
  })

  it("give a partition with one result missing the runner it has on any other run", () => {
    for (const id of ["slow-others", "verify", "rest-app"] as const) {
      const rows = partitionsOf(A.filter(allFetched, (held) => held !== id))
      expect(
        A.filter(rows, (row) => A.contains(row, id)),
        id
      ).toEqual([[id]])
    }
  })

  it("add the partitions' own limits, so a result lost before it is fetched can be made again", () => {
    for (const row of everyRow(allFetched)) {
      const own = Num.sumAll(A.map(members(row.partitions), ({ runner }) => runner.timeoutMinutes))
      expect(row.timeoutMinutes, row.name).toBe(Math.min(360, own))
      // With every result lost the row does all its partitions' work, one after another.
      const work = Num.sumAll(A.map(members(row.partitions), ({ weight }) => weight))
      expect(work, row.name).toBeLessThan((row.timeoutMinutes * 60) / 4)
      expect(work, row.name).toBeLessThanOrEqual(1020)
    }
  })
})

describe("a shared row's name", () => {
  const shared = A.filter(everyRow(allFetched), (row) => row.partitions.length > 1)
  const names = (row: { readonly partitions: ReadonlyArray<PartitionId> }) =>
    A.map(row.partitions, (id) => members([id])[0]?.name ?? id)

  it("fits what GitHub keeps of a check's name, with the prefix it is given there", () => {
    expect(shared.length).toBeGreaterThan(0)
    for (const row of shared) {
      expect(row.name).toBe(A.join(names(row), " + "))
      expect(`${FLEET_JOB_PREFIX}${row.name}`.length, row.name).toBeLessThanOrEqual(255)
    }
  })

  it("reaches exactly its own partitions in the relevance report, and finds the times it uploads", () => {
    for (const row of shared) {
      const name = `${FLEET_JOB_PREFIX}${row.name}`
      const reached = A.filter(
        PartitionId.literals,
        (id) => jobVerdict({ name, allocated: [id], table: partitions }) === "Reached"
      )
      expect(A.sort(reached, Str.Order), name).toEqual(A.sort(row.partitions, Str.Order))
      expect(timesArtifactOf({ name, table: partitions }), name).toEqual(O.some(row.times))
    }
  })

  it("is read by the check replay as the run of each check it holds", () => {
    const run = (input: { readonly name: string; readonly conclusion: string }) =>
      CheckRun.make({
        id: 1,
        name: input.name,
        conclusion: O.some(input.conclusion),
        completed_at: O.some(DateTime.makeUnsafe("2026-11-29T10:00:00Z"))
      })
    const row = A.findFirst(shared, ({ partitions: held }) => A.contains(held, "prove"))
    const name = O.match(row, { onNone: () => "", onSome: (found) => `${FLEET_JOB_PREFIX}${found.name}` })
    expect(lastConclusion({ runs: [run({ name, conclusion: "failure" })], job: "prove" })).toEqual(O.some("failure"))
    expect(lastConclusion({ runs: [run({ name, conclusion: "failure" })], job: "two-reviewers" })).toEqual(O.none())
  })

  const attempt = (input: { readonly runId: number; readonly name: string; readonly conclusion: string }) => ({
    attempt: RunAttempt.make({
      runId: input.runId,
      attempt: 1,
      finished: true,
      head: "0123456789abcdef0123456789abcdef01234567",
      conclusion: O.some(input.conclusion),
      cutOff: false
    }),
    jobs: [{ name: `${FLEET_JOB_PREFIX}${input.name}`, status: "completed", conclusion: input.conclusion, steps: [] }]
  })
  const redRun = (run: MainRun) =>
    MainRun.match(run, {
      None: () => 0,
      Found: ({ runId, jobs }) => (A.some(jobs, ({ state }) => state === "Red") ? runId : 0)
    })

  it("keeps `main` red until each check of a red row passed, in whichever row holds it then", () => {
    for (const row of shared) {
      const red = attempt({ runId: 1, name: row.name, conclusion: "failure" })
      const [first = "", ...others] = names(row)
      const later = A.map(others, (name, at) => attempt({ runId: 3 + at, name, conclusion: "success" }))
      const allButFirst = [...A.reverse(later), red]
      expect(redRun(mainRunOf({ spoken: allButFirst, kept: HashMap.empty() })), row.name).toBe(1)
      const last = attempt({ runId: 99, name: first, conclusion: "success" })
      expect(redRun(mainRunOf({ spoken: [last, ...allButFirst], kept: HashMap.empty() })), row.name).toBe(0)
      // A check red on its own runner is cleared where it passes inside the shared row.
      const own = attempt({ runId: 1, name: first, conclusion: "failure" })
      const together = attempt({ runId: 2, name: row.name, conclusion: "success" })
      expect(redRun(mainRunOf({ spoken: [together, own], kept: HashMap.empty() })), row.name).toBe(0)
    }
  })

  it("mends a task that failed on its own runner only where the shared row's times name it", () => {
    const [row] = shared
    if (row === undefined) return expect.fail("no row is shared")
    const atWork = (input: { readonly runId: number; readonly name: string; readonly conclusion: string }) => {
      const one = attempt(input)
      const steps = [{ name: WORK_STEP, conclusion: input.conclusion }]
      return { ...one, jobs: A.map(one.jobs, (job) => ({ ...job, steps })) }
    }
    const [name = ""] = names(row)
    const spoken = [
      atWork({ runId: 2, name: row.name, conclusion: "success" }),
      atWork({ runId: 1, name, conclusion: "failure" })
    ]
    const key = (at: { readonly runId: number; readonly name: string }) =>
      jobKey({ runId: at.runId, attempt: 1, name: `${FLEET_JOB_PREFIX}${at.name}` })
    const redAfter = (passed: ReadonlyArray<string>) =>
      redRun(
        mainRunOf({
          spoken,
          kept: HashMap.make(
            [key({ runId: 1, name }), O.some({ failed: ["@beep/schema#test"], passed: [] })],
            [key({ runId: 2, name: row.name }), O.some({ failed: [], passed })]
          )
        })
      )
    expect(redAfter(["@beep/schema#test"])).toBe(0)
    expect(redAfter(["@beep/schema#lint"])).toBe(1)
  })
})
