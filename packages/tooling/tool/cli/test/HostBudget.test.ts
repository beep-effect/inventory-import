/**
 * How wide a check run goes (`HostBudget.schema.ts`): the widths derived from the host match the fleet's own
 * derivation; each width is taken from the caller, then the environment, then the host's budget file, then the host;
 * the host's readings pass over a variable or a file that is wrong instead of failing; the runner hands turbo its width
 * and every task its vitest workers; check runs at the same time on one host share its widths; and CI, which names
 * both widths, runs as it did.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"
import * as TestClock from "effect/testing/TestClock"

import { vi } from "vitest"
import { parse } from "yaml"

import { withJsonText } from "@beep/schema/Wire"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { lawPackageDir } from "../src/Turbo.schema.ts"
import { TurboCache } from "../src/commands/Cache/TurboCache.service.ts"
import { checkLaws } from "../src/commands/Check/CheckLaws.command.ts"
import { checkRun, turboWords } from "../src/commands/Check/CheckRunner.task.ts"
import type { CheckRunFailed } from "../src/commands/Check/CheckSummary.schema.ts"
import { PartitionWork } from "../src/commands/Check/CiPartition.schema.ts"
import { partitions } from "../src/commands/Check/CiPartitions.data.ts"
import {
  Ceilings,
  CheckWidths,
  HostBudgetFile,
  HostReadings,
  HostRun,
  RunClaim,
  Width,
  callerConcurrency,
  ceilingsEnv,
  ceilingsWords,
  checkWidths,
  derivedWidths,
  hostRunEnv,
  limitByPartition,
  memoryBudget,
  runWidths,
  sharedWidths,
  turboWidthArgs,
  unmeasuredPeakKib,
  vitestWidthEnv,
  widthsSentence
} from "../src/commands/Check/HostBudget.schema.ts"
import { ExpectedPeak, HostBudget } from "../src/commands/Check/HostBudget.service.ts"
import { workRun } from "../src/commands/Ci/CiWork.rules.ts"
import { pushHost } from "../src/commands/Ci/PrePushPlan.task.ts"
import { toolThreadArgs } from "../src/internal/toolThreads.ts"
import { consoleMark, linesSince, printedSince } from "./support/console.ts"
import { meminfoText, statLine, statusText } from "./support/proc.ts"
import { workflowsFolder } from "./support/rootSources.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, testHost } from "./support/tree.ts"

const gib = 1024 ** 3

/** A host of `cpus` CPUs and `memoryGib` GiB, with no variable and no budget file. */
const hostOf = (host: { readonly cpus: number; readonly memoryGib: number }) =>
  HostReadings.make(Struct.assign(testHost, { cpus: host.cpus, memoryBytes: host.memoryGib * gib }))

/** A budget file as the fleet writes it, with the two widths of a run. */
const budgetFile = (widths: { readonly turbo: number; readonly vitest: number }) =>
  HostBudgetFile.make({
    schema: "fleet-host-budget/v1",
    budget: { turbo_concurrency: widths.turbo, vitest_max_workers: widths.vitest }
  })

const twelve = hostOf({ cpus: 12, memoryGib: 48 })

describe("the widths derived from the host", () => {
  it("are the fleet's own: about the square root of a run's CPUs for turbo, the rest for each vitest run", () => {
    // The fleet's own table of hosts and widths, host by host.
    expect(derivedWidths({ cpus: 12, memoryBytes: 48 * gib })).toEqual({ turbo: 3, vitest: 3 })
    expect(derivedWidths({ cpus: 4, memoryBytes: 15 * gib })).toEqual({ turbo: 2, vitest: 1 })
    expect(derivedWidths({ cpus: 2, memoryBytes: 8 * gib })).toEqual({ turbo: 2, vitest: 1 })
    expect(derivedWidths({ cpus: 6, memoryBytes: 24 * gib })).toEqual({ turbo: 2, vitest: 2 })
    expect(derivedWidths({ cpus: 64, memoryBytes: 125 * gib })).toEqual({ turbo: 4, vitest: 4 })
    // Memory bounds the run before the CPUs do: 10 GiB is four workers.
    expect(derivedWidths({ cpus: 16, memoryBytes: 10 * gib })).toEqual({ turbo: 2, vitest: 2 })
  })

  it("never bound the product of the two past the CPUs a run may use", () => {
    for (const cpus of A.range(1, 128)) {
      const { turbo, vitest } = derivedWidths({ cpus, memoryBytes: 512 * gib })
      expect(turbo, `${cpus} CPUs`).toBeGreaterThanOrEqual(2)
      expect(vitest, `${cpus} CPUs`).toBeGreaterThanOrEqual(1)
      expect(turbo * vitest, `${cpus} CPUs`).toBeLessThanOrEqual(Num.clamp(cpus - 1, { minimum: 2, maximum: 16 }))
    }
  })
})

describe("the widths of a check run", () => {
  it("reads the caller's --concurrency in either form, the last one as turbo does", () => {
    expect(callerConcurrency(["run", "check", "--concurrency=2"])).toEqual(O.some("2"))
    expect(callerConcurrency(["run", "check", "--concurrency", "50%", "--force"])).toEqual(O.some("50%"))
    expect(callerConcurrency(["run", "check", "--concurrency=2", "--concurrency=6"])).toEqual(O.some("6"))
    expect(callerConcurrency(["run", "check", "--force"])).toEqual(O.none())
  })

  it("reads the caller's --concurrency only before turbo's --: the words after it are the tasks'", () => {
    expect(callerConcurrency(["run", "x", "--", "--concurrency=9"])).toEqual(O.none())
    expect(callerConcurrency(["run", "x", "--concurrency", "--", "9"])).toEqual(O.none())
    expect(callerConcurrency(["run", "x", "--concurrency=3", "--", "--concurrency=9"])).toEqual(O.some("3"))
    expect(callerConcurrency(["run", "x", "--concurrency", "4", "--", "--no-cache"])).toEqual(O.some("4"))
  })

  it("takes turbo's from the caller, then TURBO_CONCURRENCY, then the budget file, then the host", () => {
    const file = O.some(budgetFile({ turbo: 7, vitest: 3 }))
    const all = HostReadings.make(Struct.assign(twelve, { turboVariable: O.some("5"), file }))
    expect(checkWidths({ args: ["run", "check", "--concurrency=2"], host: all }).turbo).toEqual(
      Width.cases.Caller.make({ text: "2" })
    )
    expect(checkWidths({ args: ["run", "check"], host: all }).turbo).toEqual(
      Width.cases.Environment.make({ variable: "TURBO_CONCURRENCY", text: "5" })
    )
    expect(
      checkWidths({ args: ["run", "check"], host: HostReadings.make(Struct.assign(twelve, { file })) }).turbo
    ).toEqual(Width.cases.HostFile.make({ count: 7 }))
    expect(checkWidths({ args: ["run", "check"], host: twelve }).turbo).toEqual(Width.cases.Derived.make({ count: 3 }))
  })

  it("takes vitest's from VITEST_MAX_WORKERS, then the budget file, then the host, apart from turbo's", () => {
    const file = O.some(budgetFile({ turbo: 7, vitest: 6 }))
    const withVariable = HostReadings.make(Struct.assign(twelve, { vitestVariable: O.some("1"), file }))
    const widths = checkWidths({ args: ["run", "check"], host: withVariable })
    expect(widths.vitest).toEqual(Width.cases.Environment.make({ variable: "VITEST_MAX_WORKERS", text: "1" }))
    // The variable that gave vitest's width gives turbo's nothing: turbo's is still the file's.
    expect(widths.turbo).toEqual(Width.cases.HostFile.make({ count: 7 }))
    expect(checkWidths({ args: [], host: HostReadings.make(Struct.assign(twelve, { file })) }).vitest).toEqual(
      Width.cases.HostFile.make({ count: 6 })
    )
    expect(checkWidths({ args: [], host: twelve }).vitest).toEqual(Width.cases.Derived.make({ count: 3 }))
  })

  it("gives turbo a --concurrency and every task VITEST_MAX_WORKERS only where the caller and the environment gave none", () => {
    const derived = checkWidths({ args: ["run", "check"], host: twelve })
    expect(turboWidthArgs(derived)).toEqual(["--concurrency=3"])
    expect(vitestWidthEnv(derived)).toEqual({ VITEST_MAX_WORKERS: "3" })
    const given = checkWidths({
      args: ["run", "check", "--concurrency=2"],
      host: HostReadings.make(Struct.assign(twelve, { vitestVariable: O.some("1") }))
    })
    expect(turboWidthArgs(given)).toEqual([])
    expect(vitestWidthEnv(given)).toEqual({})
  })

  it("shares the host between the check runs on it: each takes its part, and none is raised", () => {
    const alone = checkWidths({ args: ["run", "check"], host: twelve })
    expect(sharedWidths({ widths: alone, runs: 1 })).toEqual(alone)
    const parts = A.map([2, 3, 4, 9, 40], (runs) => {
      const shared = sharedWidths({ widths: alone, runs })
      return [turboWidthArgs(shared), vitestWidthEnv(shared)]
    })
    expect(parts).toEqual([
      [["--concurrency=2"], { VITEST_MAX_WORKERS: "2" }],
      [["--concurrency=2"], { VITEST_MAX_WORKERS: "1" }],
      [["--concurrency=2"], { VITEST_MAX_WORKERS: "1" }],
      [["--concurrency=2"], { VITEST_MAX_WORKERS: "1" }],
      [["--concurrency=2"], { VITEST_MAX_WORKERS: "1" }]
    ])
    expect(sharedWidths({ widths: alone, runs: 2 }).turbo).toEqual(Width.cases.Shared.make({ count: 2, runs: 2 }))
    // A host of one task at a time stays at one: a part never raises a width.
    const narrow = checkWidths({
      args: [],
      host: HostReadings.make(Struct.assign(twelve, { turboVariable: O.some("1"), vitestVariable: O.some("4") }))
    })
    const narrowShared = sharedWidths({ widths: narrow, runs: 2 })
    expect(narrowShared.turbo).toEqual(narrow.turbo)
    expect(narrowShared.vitest).toEqual(Width.cases.Shared.make({ count: 2, runs: 2 }))
  })

  it("shares the widths the environment gave, which the fleet sets for a run alone, and says a new VITEST_MAX_WORKERS", () => {
    const fleet = checkWidths({
      args: ["run", "check"],
      host: HostReadings.make(Struct.assign(twelve, { turboVariable: O.some("3"), vitestVariable: O.some("3") }))
    })
    expect(vitestWidthEnv(fleet)).toEqual({})
    const shared = sharedWidths({ widths: fleet, runs: 2 })
    expect(turboWidthArgs(shared)).toEqual(["--concurrency=2"])
    expect(vitestWidthEnv(shared)).toEqual({ VITEST_MAX_WORKERS: "2" })
  })

  it("takes a run whose caller named turbo's width, and a width that is a percentage, as they are", () => {
    const caller = checkWidths({ args: ["run", "check", "--concurrency=6"], host: twelve })
    expect(sharedWidths({ widths: caller, runs: 4 })).toEqual(caller)
    const percentage = checkWidths({
      args: ["run", "check"],
      host: HostReadings.make(Struct.assign(twelve, { turboVariable: O.some("50%") }))
    })
    expect(sharedWidths({ widths: percentage, runs: 4 })).toEqual(percentage)
  })

  it("lowers a width to a ceiling below it and never raises one above it", () => {
    const fourByFour = HostReadings.make(Struct.assign(twelve, { file: O.some(budgetFile({ turbo: 4, vitest: 4 })) }))
    const withCeilings = (ceilings: { readonly turbo: string; readonly vitest: string }) =>
      HostReadings.make(
        Struct.assign(fourByFour, { turboCeiling: O.some(ceilings.turbo), vitestCeiling: O.some(ceilings.vitest) })
      )
    const alone = HostRun.make({ runs: 1, file: O.none() })
    const tenByOne = runWidths({
      args: ["run", "check"],
      host: withCeilings({ turbo: "10", vitest: "1" }),
      run: alone,
      lanes: 1
    })
    expect(tenByOne).toEqual(
      CheckWidths.make({
        turbo: Width.cases.HostFile.make({ count: 4 }),
        vitest: Width.cases.Ceiling.make({ variable: "BEEP_VITEST_CEILING", count: 1 })
      })
    )
    const twoByEight = runWidths({
      args: ["run", "check"],
      host: withCeilings({ turbo: "2", vitest: "8" }),
      run: alone,
      lanes: 1
    })
    expect(twoByEight).toEqual(
      CheckWidths.make({
        turbo: Width.cases.Ceiling.make({ variable: "BEEP_TURBO_CEILING", count: 2 }),
        vitest: Width.cases.HostFile.make({ count: 4 })
      })
    )
    expect(runWidths({ args: ["run", "check"], host: fourByFour, run: alone, lanes: 1 })).toEqual(
      checkWidths({ args: ["run", "check"], host: fourByFour })
    )
  })

  it("shares the host's part first and caps it with the ceiling after", () => {
    const fourByFour = HostReadings.make(Struct.assign(twelve, { file: O.some(budgetFile({ turbo: 4, vitest: 4 })) }))
    const capped = (input: {
      readonly turbo: string
      readonly vitest: string
      readonly runs: number
      readonly lanes: number
    }) => {
      const widths = runWidths({
        args: ["run", "check"],
        host: HostReadings.make(
          Struct.assign(fourByFour, {
            turboCeiling: O.some(input.turbo),
            vitestCeiling: O.some(input.vitest)
          })
        ),
        run: HostRun.make({ runs: input.runs, file: O.none() }),
        lanes: input.lanes
      })
      return [Width.widthText(widths.turbo), Width.widthText(widths.vitest)]
    }
    // A step that asks for little keeps it at 1, 2 and 4 runs: its ceiling is under its part.
    expect(A.map([1, 2, 4], (runs) => capped({ turbo: "2", vitest: "1", runs, lanes: 1 }))).toEqual([
      ["2", "1"],
      ["2", "1"],
      ["2", "1"]
    ])
    // The hook's root laws: the budget's 4 alone, 3 in each of two lanes, 2 in each beside one other run.
    expect(capped({ turbo: "10", vitest: "1", runs: 1, lanes: 1 })).toEqual(["4", "1"])
    expect(capped({ turbo: "10", vitest: "1", runs: 1, lanes: 2 })).toEqual(["3", "1"])
    expect(capped({ turbo: "10", vitest: "1", runs: 2, lanes: 2 })).toEqual(["2", "1"])
  })

  it("splits a run's part between its lanes, so a lone check laws is as wide as it was", () => {
    const alone = checkWidths({ args: ["run", "check"], host: twelve })
    const lanes = sharedWidths({ widths: alone, runs: 1, lanes: 2 })
    const before = sharedWidths({ widths: alone, runs: 2 })
    expect([Width.widthText(lanes.turbo), Width.widthText(lanes.vitest)]).toEqual([
      Width.widthText(before.turbo),
      Width.widthText(before.vitest)
    ])
    expect(lanes.turbo).toEqual(Width.cases.Shared.make({ count: 2, runs: 1, lanes: 2 }))
    // Nine CPUs' part between three runs of two lanes: one each, and turbo still starts two tasks.
    const three = sharedWidths({ widths: alone, runs: 3, lanes: 2 })
    expect([Width.widthText(three.turbo), Width.widthText(three.vitest)]).toEqual(["2", "1"])
  })

  it("compares a percentage with a ceiling on this host's CPUs", () => {
    const half = (ceiling: string) =>
      runWidths({
        args: ["run", "check"],
        host: HostReadings.make(Struct.assign(twelve, { turboVariable: O.some("50%"), turboCeiling: O.some(ceiling) })),
        run: HostRun.make({ runs: 1, file: O.none() }),
        lanes: 1
      }).turbo
    expect(half("4")).toEqual(Width.cases.Ceiling.make({ variable: "BEEP_TURBO_CEILING", count: 4 }))
    expect(half("10")).toEqual(Width.cases.Environment.make({ variable: "TURBO_CONCURRENCY", text: "50%" }))
  })

  it("ignores every ceiling for a run whose caller named turbo's width", () => {
    const host = HostReadings.make(
      Struct.assign(twelve, {
        vitestVariable: O.some("1"),
        turboCeiling: O.some("1"),
        vitestCeiling: O.some("1")
      })
    )
    const args = ["run", "check", "--concurrency=2"]
    const widths = runWidths({ args, host, run: HostRun.make({ runs: 4, file: O.none() }), lanes: 2 })
    expect(widths).toEqual(checkWidths({ args, host }))
    expect(Width.guards.Caller(widths.turbo)).toBe(true)
    expect(Width.guards.Environment(widths.vitest)).toBe(true)
  })

  it("says each width's source and where the run is counted", () => {
    const widths = CheckWidths.make({
      turbo: Width.cases.Shared.make({ count: 3, runs: 1, lanes: 2 }),
      vitest: Width.cases.Ceiling.make({ variable: "BEEP_VITEST_CEILING", count: 1 })
    })
    expect(
      widthsSentence({ widths, run: HostRun.make({ runs: 1, file: O.some("/h/.cache/beep/host-runs/7-a") }) })
    ).toBe(
      "Check width: turbo runs 3 tasks at once (this run's part, alone on this host, split between 2 turbo runs of it), each vitest run 1 workers (at most 1 by BEEP_VITEST_CEILING). Counted as /h/.cache/beep/host-runs/7-a."
    )
  })

  it("hands a step its ceilings and the push's budget file and run by name", () => {
    expect(ceilingsEnv(Ceilings.make({ turbo: 10, vitest: O.some(1) }))).toEqual({
      BEEP_TURBO_CEILING: "10",
      BEEP_VITEST_CEILING: "1"
    })
    expect(ceilingsEnv(Ceilings.make({ turbo: 2, vitest: O.none() }))).toEqual({ BEEP_TURBO_CEILING: "2" })
    expect(ceilingsWords(Ceilings.make({ turbo: 10, vitest: O.some(1) }))).toBe(
      "at most 10 tasks at once and 1 test worker"
    )
    expect(ceilingsWords(Ceilings.make({ turbo: 2, vitest: O.none() }))).toBe("at most 2 tasks at once")
    const readings = HostReadings.make(
      Struct.assign(twelve, { budgetPath: O.some("/h/.config/beep/host-budget.json") })
    )
    expect(
      hostRunEnv({ readings, run: HostRun.make({ runs: 2, file: O.some("/h/.cache/beep/host-runs/7-a") }) })
    ).toEqual({
      BEEP_HOST_BUDGET: "/h/.config/beep/host-budget.json",
      BEEP_HOST_RUN: "/h/.cache/beep/host-runs/7-a"
    })
    expect(hostRunEnv({ readings: twelve, run: HostRun.make({ runs: 1, file: O.none() }) })).toEqual({})
  })
})

/**
 * What `use` makes of the real host, with the repository `tree` as `$HOME`; `variables` names more of the environment,
 * each `<root>` in them the repository's root.
 */
const onRealHost = <A, E, R2>(input: {
  readonly tree: R.ReadonlyRecord<string, string>
  readonly variables: R.ReadonlyRecord<string, string>
  readonly use: (host: HostBudget["Service"]) => Effect.Effect<A, E, R2>
}) =>
  inTree(
    input.tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      const built = yield* Layer.build(HostBudget.layer)
      const environment = ConfigProvider.fromUnknown({
        HOME: repo.root,
        ...R.map(input.variables, (value) => Str.replaceAll("<root>", repo.root)(value))
      })
      return yield* input
        .use(Context.get(built, HostBudget))
        .pipe(Effect.provideService(ConfigProvider.ConfigProvider, environment))
    })
  )

/** The real host's readings, with these variables and the repository `tree` as `$HOME`. */
const readingsWith = (input: {
  readonly tree: R.ReadonlyRecord<string, string>
  readonly variables: R.ReadonlyRecord<string, string>
}) => onRealHost({ ...input, use: (host) => host.readings })

/** Turns the memory wait off, so a test of the slots does not depend on the memory free on the machine it runs on. */
const noFloor = { BEEP_MEMORY_FLOOR_GIB: "0" }

/** A run counted by the real host, with the names of the run files while it is counted and `after`. */
interface JoinedRun {
  readonly run: HostRun
  readonly runs: number
  readonly others: number
  readonly names: ReadonlyArray<string>
  readonly after: ReadonlyArray<string>
  readonly root: string
}

/** How the real host counts this run, as `onRealHost` sets it up, and the run files while it is counted and after. */
const joinedWith = (input: {
  readonly tree: R.ReadonlyRecord<string, string>
  readonly variables?: R.ReadonlyRecord<string, string>
}) =>
  onRealHost({
    tree: input.tree,
    variables: { ...noFloor, ...input.variables },
    use: Effect.fnUntraced(function* (host): Effect.fn.Return<JoinedRun, RepoError, Repo> {
      const repo = yield* Repo
      const folder = repo.join(repo.root, ".cache/beep/host-runs")
      const names = Effect.map(repo.entries(folder), (files) =>
        A.sort(
          A.map(files, (file) => file.name),
          Str.Order
        )
      )
      const during = yield* Effect.scoped(
        Effect.gen(function* () {
          const run = yield* host.joined
          const others = yield* host.others
          return { run, runs: run.runs, others, names: yield* names }
        })
      )
      return { ...during, after: yield* names, root: repo.root }
    })
  })

const slotBudget = ({ pool, run }: { readonly pool: number; readonly run: number }) =>
  json({
    schema: "fleet-host-budget/v1",
    budget: { turbo_concurrency: 4, vitest_max_workers: 4, agent_pool_cpus: pool, run_cpus: run }
  })
const firstRun = `${process.pid}-0`
const busyHost = {
  ".config/beep/host-budget.json": slotBudget({ pool: 3, run: 3 }),
  [`.cache/beep/host-runs/${firstRun}`]: ""
}

describe("host slots", () => {
  it("floors the pool divided by the run, with at least one slot and none on older budgets", () => {
    expect(
      O.flatMap(HostBudgetFile.FromJson.decodeOption(slotBudget({ pool: 8, run: 3 })), HostBudgetFile.slots)
    ).toEqual(O.some(2))
    expect(
      O.flatMap(HostBudgetFile.FromJson.decodeOption(slotBudget({ pool: 1, run: 3 })), HostBudgetFile.slots)
    ).toEqual(O.some(1))
    expect(HostBudgetFile.slots(budgetFile({ turbo: 4, vitest: 4 }))).toEqual(O.none())
  })

  it("orders by birth time first and then by name, ignoring runs behind the holder", () => {
    const own = { name: "2-b", born: 5 }
    const live = [
      own,
      { name: "1-a", born: 6 },
      { name: "1-b", born: 7 },
      { name: "3-c", born: 4 },
      { name: "2-a", born: 5 },
      { name: "2-c", born: 5 }
    ]
    expect(HostRun.ahead({ live, own })).toBe(2)
  })

  it.effect("a push skips an expired file and refreshes its place while running", () =>
    inTree(
      busyHost,
      Effect.gen(function* () {
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const folder = repo.join(repo.root, ".cache/beep/host-runs")
        const expired = repo.join(folder, firstRun)
        const start = yield* DateTime.nowAsDate
        yield* fs.utimes(expired, start, start)
        yield* TestClock.adjust("2 hours")
        const built = yield* Layer.build(HostBudget.layer)
        const push = yield* pushHost().pipe(
          Effect.provideContext(built),
          Effect.provideService(
            ConfigProvider.ConfigProvider,
            ConfigProvider.fromUnknown({ HOME: repo.root, ...noFloor })
          )
        )
        const file = O.getOrThrow(push.run.file)
        expect(push.env.BEEP_HOST_RUN).toBe(file)
        expect(push.env.BEEP_HOST_SLOT).toBe(file)
        const remains = yield* fs.exists(expired)
        expect(remains).toBe(false)
        const before = yield* fs.stat(file)
        yield* TestClock.adjust("5 minutes")
        const now = yield* DateTime.nowAsDate
        // The refresh writes to the disk, and the test's clock does not wait for that: the file is read until it has.
        const after = yield* Effect.repeat(fs.stat(file), { until: ({ mtime }) => Eq.equals(mtime, O.some(now)) })
        expect(after.birthtime).toEqual(before.birthtime)
      })
    )
  )

  it.effect(
    "skips dead owners and keeps a full width inside a slot",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { run, after } = yield* joinedWith({
        tree: {
          ...busyHost,
          ".config/beep/host-budget.json": slotBudget({ pool: 6, run: 3 }),
          ".cache/beep/host-runs/2147483646-dead": ""
        }
      })
      expect(after).toEqual([firstRun])
      expect(run.runs).toBe(2)
      expect(run.admitted).toBe(true)
      expect(runWidths({ args: [], host: twelve, run, lanes: 1 })).toEqual(checkWidths({ args: [], host: twelve }))
    })
  )

  it.effect(
    "never waits on CI or without a budget",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const ci = yield* joinedWith({ tree: busyHost, variables: { CI: "true" } })
      const local = yield* joinedWith({ tree: { [`.cache/beep/host-runs/${firstRun}`]: "" } })
      for (const { run } of [ci, local]) {
        expect(run.runs).toBe(2)
        expect(run.admitted).toBe(false)
      }
    })
  )

  it.effect(
    "a nested push step reuses the holder even with another run ahead",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const holder = `${process.pid}-z`
      const file = `<root>/.cache/beep/host-runs/${holder}`
      const { run, names, after } = yield* joinedWith({
        tree: { ...busyHost, [`.cache/beep/host-runs/${holder}`]: "" },
        variables: { BEEP_HOST_RUN: file, BEEP_HOST_SLOT: file }
      })
      expect(names).toEqual([firstRun, holder])
      expect(after).toEqual(names)
      expect(run.admitted).toBe(true)
    })
  )

  /** Returns once the waiting run sleeps until its next reading, five seconds on; its refresh sleeps for longer. */
  const untilNextReading = Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    while (true) {
      const { sleeps, timestamp } = yield* TestClock.testClockWith((clock) => Effect.sync(() => clock.stateUnsafe()))
      if (A.some(sleeps, ([due]) => due === timestamp + 5000)) return
      yield* Effect.yieldNow
    }
  })

  for (const hidden of ["the holder's file", "its own file", "the runs folder"] as const) {
    it.effect(`takes no slot while ${hidden} cannot be read`, () =>
      inTree(
        busyHost,
        Effect.gen(function* () {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          const folder = repo.join(repo.root, ".cache/beep/host-runs")
          const unread = yield* Ref.make(true)
          const refused = PlatformError.badArgument({ module: "FileSystem", method: "read" })
          const isHidden = (file: string) =>
            hidden === "the holder's file"
              ? file === repo.join(folder, firstRun)
              : hidden === "its own file" && Str.startsWith(repo.join(folder, `${process.pid}-`))(file)
          const flaky = FileSystem.make({
            ...fs,
            stat: (file) =>
              unread.pipe(
                Ref.get,
                Effect.flatMap((now) => (now && isHidden(file) ? Effect.fail(refused) : fs.stat(file)))
              ),
            readDirectory: (at, options) =>
              unread.pipe(
                Ref.get,
                Effect.flatMap((now) =>
                  now && hidden === "the runs folder" ? Effect.fail(refused) : fs.readDirectory(at, options)
                )
              )
          })
          const built = yield* Layer.build(HostBudget.layer).pipe(Effect.provideService(FileSystem.FileSystem, flaky))
          const waiting = yield* Effect.scoped(Context.get(built, HostBudget).joined).pipe(
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromUnknown({ HOME: repo.root, ...noFloor })
            ),
            Effect.forkChild
          )
          for (const _ of A.range(1, 4)) {
            yield* untilNextReading()
            yield* TestClock.adjust("5 seconds")
          }
          yield* untilNextReading()
          expect(waiting.pollUnsafe()).toBeUndefined()
          yield* Ref.set(unread, false)
          yield* fs.remove(repo.join(folder, firstRun))
          yield* TestClock.adjust("5 seconds")
          expect((yield* Fiber.join(waiting)).admitted).toBe(true)
        })
      )
    )
  }

  for (const end of ["release", "timeout", "interrupt"] as const) {
    it.effect(`waits behind the earlier live file until ${end} and cleans up`, () =>
      inTree(
        busyHost,
        Effect.gen(function* () {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          const built = yield* Layer.build(HostBudget.layer)
          const host = Context.get(built, HostBudget)
          const folder = repo.join(repo.root, ".cache/beep/host-runs")
          const mark = yield* consoleMark
          const waiting = yield* Effect.scoped(host.joined).pipe(
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromUnknown({ HOME: repo.root, ...noFloor })
            ),
            Effect.forkChild
          )
          const untilPrinted = Effect.fnUntraced(function* (message: string): Effect.fn.Return<string> {
            while (true) {
              const lines = yield* printedSince(mark)
              if (Str.includes(message)(lines)) return lines
              yield* Effect.yieldNow
            }
          })
          const initial = yield* untilPrinted("Waiting for a host slot")
          expect(initial).toContain("1 ahead, limit 1")
          const during = yield* repo.entries(folder)
          expect(during).toHaveLength(2)
          if (end === "interrupt") {
            yield* Fiber.interrupt(waiting)
          } else if (end === "release") {
            yield* fs.remove(repo.join(folder, firstRun))
            yield* TestClock.adjust("5 seconds")
            expect((yield* Fiber.join(waiting)).admitted).toBe(true)
            const output = yield* printedSince(mark)
            expect(output).toContain("Starting after 5s")
          } else {
            yield* TestClock.adjust("5 minutes")
            yield* untilPrinted("Waited 5m")
            yield* TestClock.adjust("55 minutes")
            const run = yield* Fiber.join(waiting)
            expect(run.admitted).toBe(false)
            expect(run.runs).toBe(2)
            const output = yield* printedSince(mark)
            expect(output).toContain("Starting anyway with shared widths")
          }
          const after = yield* repo.entries(folder)
          expect(A.map(after, (entry) => entry.name)).toEqual(end === "release" ? [] : [firstRun])
        })
      )
    )
  }
})

describe("the check runs the host counts", () => {
  it.effect(
    "counts a run alone as one, in a file of its own that is gone when the run ends",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { run, runs, names, after, root } = yield* joinedWith({ tree: {} })
      expect(runs).toBe(1)
      expect(A.map(names, (name) => Str.startsWith(`${process.pid}-`)(name))).toEqual([true])
      expect(run.file).toEqual(A.head(A.map(names, (name) => `${root}/.cache/beep/host-runs/${name}`)))
      expect(after).toEqual([])
    })
  )

  it.effect(
    "counts the run of a process still alive, and removes the run of one that is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { runs, after } = yield* joinedWith({
        tree: {
          [`.cache/beep/host-runs/${process.pid}-other`]: "",
          ".cache/beep/host-runs/2147483646-gone": "",
          ".cache/beep/host-runs/not-a-run": ""
        }
      })
      expect(runs).toBe(2)
      expect(after).toEqual([`${process.pid}-other`])
    })
  )

  it.effect(
    "counts the runs of other processes without joining or counting its own, and removes a dead one's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { others, after } = yield* inTree(
        {
          [`.cache/beep/host-runs/${process.ppid}-parent`]: "",
          [`.cache/beep/host-runs/${process.pid}-own`]: "",
          ".cache/beep/host-runs/2147483646-gone": ""
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const built = yield* Layer.build(HostBudget.layer)
          const host = Context.get(built, HostBudget)
          const others = yield* host.others.pipe(
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromUnknown({ HOME: repo.root, ...noFloor })
            )
          )
          const files = yield* repo.entries(repo.join(repo.root, ".cache/beep/host-runs"))
          return {
            others,
            after: A.sort(
              A.map(files, (file) => file.name),
              Str.Order
            )
          }
        })
      )
      expect(others).toBe(1)
      expect(after).toEqual(A.sort([`${process.pid}-own`, `${process.ppid}-parent`], Str.Order))
    })
  )

  it.effect(
    "counts a step as its push when BEEP_HOST_RUN names a run still going, and writes no file of its own",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      // The push is a live process (this test's parent), as the hook's own bun is for its steps.
      const push = `${process.ppid}-push`
      const { run, others, names, after, root } = yield* joinedWith({
        tree: R.singleton(`.cache/beep/host-runs/${push}`, ""),
        variables: { BEEP_HOST_RUN: `<root>/.cache/beep/host-runs/${push}` }
      })
      expect(run).toEqual(HostRun.make({ runs: 1, file: O.some(`${root}/.cache/beep/host-runs/${push}`) }))
      expect(names).toEqual([push])
      // The step counts no run beside it: the push is the run it is counted as.
      expect(others).toBe(0)
      expect(after).toEqual([push])
    })
  )

  it.effect(
    "writes a run of its own beside a BEEP_HOST_RUN whose run is gone, and removes the gone one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { run, names, after, root } = yield* joinedWith({
        tree: { ".cache/beep/host-runs/2147483646-gone": "" },
        variables: { BEEP_HOST_RUN: "<root>/.cache/beep/host-runs/2147483646-gone" }
      })
      expect(run.runs).toBe(1)
      expect(A.map(names, Str.startsWith(`${process.pid}-`))).toEqual([true])
      expect(run.file).toEqual(O.some(`${root}/.cache/beep/host-runs/${names[0] ?? ""}`))
      expect(after).toEqual([])
    })
  )

  it.effect(
    "passes over a BEEP_HOST_RUN that names no run file in a host-runs folder, and sweeps nothing beside it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const decoys = {
        "notes/decoy.txt": "",
        "notes/1234-abc": "",
        ".cache/beep/1498-body.md": "",
        ".cache/beep/acquire-1.log": ""
      }
      const outside = yield* joinedWith({ tree: decoys, variables: { BEEP_HOST_RUN: "<root>/notes/decoy.txt" } })
      const named = yield* joinedWith({ tree: decoys, variables: { BEEP_HOST_RUN: "<root>/notes/1234-abc" } })
      const folder = yield* joinedWith({ tree: decoys, variables: { BEEP_HOST_RUN: "<root>/.cache/beep/host-runs" } })
      for (const joined of [outside, named, folder]) {
        // Counted alone in the home's own runs folder, as if the variable were not set.
        expect(joined.runs).toBe(1)
        expect(O.map(joined.run.file, Str.startsWith(`${joined.root}/.cache/beep/host-runs/${process.pid}-`))).toEqual(
          O.some(true)
        )
      }
      const left = yield* inTree(
        decoys,
        Effect.gen(function* () {
          const repo = yield* Repo
          const built = yield* Layer.build(HostBudget.layer)
          const host = Context.get(built, HostBudget)
          yield* Effect.scoped(host.joined).pipe(
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromUnknown({ HOME: repo.root, BEEP_HOST_RUN: `${repo.root}/.cache/beep` })
            )
          )
          yield* host.others.pipe(
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromUnknown({ HOME: repo.root, BEEP_HOST_RUN: `${repo.root}/notes/decoy.txt` })
            )
          )
          const notes = yield* repo.entries(repo.join(repo.root, "notes"))
          const cache = yield* repo.entries(repo.join(repo.root, ".cache/beep"))
          return {
            notes: A.sort(
              A.map(notes, (file) => file.name),
              Str.Order
            ),
            cache: A.sort(
              A.map(cache, (file) => file.name),
              Str.Order
            )
          }
        })
      )
      expect(left.notes).toEqual(["1234-abc", "decoy.txt"])
      expect(left.cache).toEqual(["1498-body.md", "acquire-1.log", "host-runs"])
    })
  )

  it.effect(
    "counts in the folder of BEEP_HOST_RUN's file, not under the step's own home",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const push = `${process.ppid}-push`
      const { run } = yield* joinedWith({
        tree: {
          [`real-home/.cache/beep/host-runs/${push}`]: "",
          [`real-home/.cache/beep/host-runs/${process.ppid}-check`]: ""
        },
        variables: { BEEP_HOST_RUN: `<root>/real-home/.cache/beep/host-runs/${push}` }
      })
      expect(run.runs).toBe(2)
      expect(O.map(run.file, Str.endsWith(`/real-home/.cache/beep/host-runs/${push}`))).toEqual(O.some(true))
    })
  )
})

describe("the host's readings", () => {
  it.effect(
    "reads both variables and a valid budget file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const readings = yield* readingsWith({
        tree: {
          ".config/beep/host-budget.json": json({
            schema: "fleet-host-budget/v1",
            budget: { turbo_concurrency: 3, vitest_max_workers: 2 }
          })
        },
        variables: { TURBO_CONCURRENCY: "4", VITEST_MAX_WORKERS: "2" }
      })
      expect(readings.turboVariable).toEqual(O.some("4"))
      expect(readings.vitestVariable).toEqual(O.some("2"))
      expect(readings.file).toEqual(O.some(budgetFile({ turbo: 3, vitest: 2 })))
      expect(readings.cpus).toBeGreaterThanOrEqual(1)
    })
  )

  it.effect(
    "takes a percentage for turbo but not for vitest, which would read 50% as fifty workers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const readings = yield* readingsWith({
        tree: {},
        variables: { TURBO_CONCURRENCY: "50.5%", VITEST_MAX_WORKERS: "50%" }
      })
      expect(readings.turboVariable).toEqual(O.some("50.5%"))
      expect(readings.vitestVariable).toEqual(O.none())
      const widths = checkWidths({
        args: ["run", "check"],
        host: HostReadings.make(Struct.assign(readings, { cpus: 4 }))
      })
      expect(vitestWidthEnv(widths)).toEqual({ VITEST_MAX_WORKERS: "1" })
    })
  )

  it.effect(
    "passes over a variable that is not a width and a budget file that is not fleet-host-budget/v1",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const readings = yield* readingsWith({
        tree: { ".config/beep/host-budget.json": json({ schema: "fleet-host-budget/v0", budget: {} }) },
        variables: { TURBO_CONCURRENCY: "many", VITEST_MAX_WORKERS: "0" }
      })
      expect(readings.turboVariable).toEqual(O.none())
      expect(readings.vitestVariable).toEqual(O.none())
      expect(readings.file).toEqual(O.none())
    })
  )

  it.effect(
    "reads the budget file BEEP_HOST_BUDGET names before the one under HOME, and passes over a relative one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const tree = {
        ".config/beep/host-budget.json": json({
          schema: "fleet-host-budget/v1",
          budget: { turbo_concurrency: 3, vitest_max_workers: 2 }
        }),
        "host/budget.json": json({
          schema: "fleet-host-budget/v1",
          budget: { turbo_concurrency: 5, vitest_max_workers: 5 }
        })
      }
      const named = yield* inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          const built = yield* Layer.build(HostBudget.layer)
          const host = Context.get(built, HostBudget)
          const where = repo.join(repo.root, "host/budget.json")
          const readings = yield* host.readings.pipe(
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromUnknown({ HOME: repo.root, BEEP_HOST_BUDGET: where })
            )
          )
          return { readings, where }
        })
      )
      expect(named.readings.file).toEqual(O.some(budgetFile({ turbo: 5, vitest: 5 })))
      expect(named.readings.budgetPath).toEqual(O.some(named.where))
      const relative = yield* readingsWith({ tree, variables: { BEEP_HOST_BUDGET: "host/budget.json" } })
      expect(relative.file).toEqual(O.some(budgetFile({ turbo: 3, vitest: 2 })))
      expect(O.map(relative.budgetPath, Str.endsWith("/.config/beep/host-budget.json"))).toEqual(O.some(true))
    })
  )

  it.effect(
    "reads both ceilings as counts, and a percentage in neither",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const mark = yield* consoleMark
      const readings = yield* readingsWith({
        tree: {},
        variables: { BEEP_TURBO_CEILING: "10", BEEP_VITEST_CEILING: "50%" }
      })
      expect(readings.turboCeiling).toEqual(O.some("10"))
      expect(readings.vitestCeiling).toEqual(O.none())
      const [, errors] = yield* linesSince(mark)
      expect(errors).toEqual([
        "BEEP_VITEST_CEILING=50% is not a ceiling (a count of at least 1, and no percentage), so it is passed over."
      ])
    })
  )

  it.effect(
    "passes over a budget file that is not JSON, and one that is not there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const broken = yield* readingsWith({ tree: { ".config/beep/host-budget.json": "{ not json" }, variables: {} })
      expect(broken.file).toEqual(O.none())
      const missing = yield* readingsWith({ tree: {}, variables: {} })
      expect(missing.file).toEqual(O.none())
    })
  )
})

/** What a turbo run was given: its words and `VITEST_MAX_WORKERS`, which a stand-in turbo writes down. */
const dispatched = (input: {
  readonly args: ReadonlyArray<string>
  readonly host: HostReadings
  readonly token?: string
  readonly turboCache?: string
  readonly pool?: string
  readonly runs?: number
  /** Plans the run's cache with the real service over the test's tree, as a workstation with no enrollment. */
  readonly liveCache?: boolean
}) =>
  inTree(
    {
      "bin/op":
        '#!/bin/sh\nprintf x >> "$(dirname "$0")/../op-calls"\n[ "$1/$2/$3" = "read/--no-newline/op://test/cache/token" ] || exit 1\nprintf resolved',
      "bin/turbo": A.join(
        [
          "#!/bin/sh",
          "printf '%s' \"${TURBO_TOKEN-unset}\" > token.txt",
          "printf '%s' \"${TURBO_CACHE-unset}\" > mode.txt",
          "printf '%s\\n' \"$@\" > words.txt",
          "printf '%s' \"${VITEST_MAX_WORKERS-unset}\" > workers.txt",
          "printf '%s' \"${RAYON_NUM_THREADS-unset}\" > pool.txt"
        ],
        "\n"
      )
    },
    Effect.gen(function* () {
      const repo = yield* Repo
      const bin = repo.join(repo.root, "bin")
      expect((yield* repo.run("chmod", ["+x", repo.join(bin, "turbo"), repo.join(bin, "op")])).code).toBe(0)
      const oldPath = yield* Config.String("PATH")
      const cache = yield* Layer.build(TurboCache.layer)
      yield* Effect.acquireUseRelease(
        Effect.sync(() => {
          vi.stubEnv("TURBO_TOKEN", input.token)
          vi.stubEnv("TURBO_CACHE", input.turboCache)
          vi.stubEnv("RAYON_NUM_THREADS", input.pool)
          vi.stubEnv("PATH", `${bin}:${oldPath}`)
          vi.stubEnv(
            "VITEST_MAX_WORKERS",
            O.getOrElse(input.host.vitestVariable, () => "")
          )
        }),
        () =>
          checkRun(["turbo", ...input.args]).pipe(
            (run) => (input.liveCache === true ? Effect.provideContext(run, cache) : run),
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromUnknown({
                TURBO_TOKEN: input.token,
                TURBO_CACHE: input.turboCache,
                RAYON_NUM_THREADS: input.pool,
                ...(input.liveCache === true
                  ? { TURBO_API: "https://cache.test", TURBO_TEAM: "inventory", HOME: repo.root }
                  : {})
              })
            ),
            Effect.provideService(
              HostBudget,
              HostBudget.of({
                readings: Effect.succeed(input.host),
                joined: Effect.succeed(HostRun.make({ runs: input.runs ?? 1, file: O.none() })),
                others: Effect.succeed(0),
                memory: Effect.succeedNone
              })
            )
          ),
        () =>
          Effect.sync(() => {
            vi.unstubAllEnvs()
          })
      )
      const written = yield* repo.text(repo.join(repo.root, "words.txt"))
      const words = Str.split("\n")(Str.trim(written))
      const workers = yield* repo.text(repo.join(repo.root, "workers.txt"))
      const token = yield* repo.text(repo.join(repo.root, "token.txt"))
      const pool = yield* repo.text(repo.join(repo.root, "pool.txt"))
      const mode = yield* repo.text(repo.join(repo.root, "mode.txt"))
      const opCalls = yield* repo.text(repo.join(repo.root, "op-calls")).pipe(Effect.orElseSucceed(() => ""))
      return { words, workers, token, pool, mode, root: repo.root, opCalls: opCalls.length }
    })
  )

describe("the check runner's cache token", () => {
  it.effect(
    "resolves the checkout's reference, passes a token value straight through, and runs local when it cannot be read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckRunFailed | Config.ConfigError> {
      const run = { args: ["run", "check"], host: twelve, liveCache: true }
      const resolved = yield* dispatched({ ...run, token: "op://test/cache/token" })
      expect(resolved.token).toBe("resolved")
      // The test's tree pins no runtime, so the run reads the remote cache and publishes nothing.
      expect(resolved.mode).toBe("local:rw,remote:r")
      expect(resolved.words).toContain(`--cache-dir=${resolved.root}/.cache/beep/turbo`)
      expect((yield* dispatched({ ...run, token: "supplied" })).token).toBe("supplied")
      // A reference that cannot be read never stops the run: turbo is given no token and the local cache only.
      const local = yield* dispatched({ ...run, token: "op://test/cache/missing" })
      expect(local.token).toBe("unset")
      expect(local.mode).toBe("local:rw")
    })
  )
})

describe("the check runner's cache on a run its caller made local", () => {
  it.effect(
    "asks 1Password nothing, and keeps an inherited TURBO_TOKEN from turbo",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckRunFailed | Config.ConfigError> {
      const local = yield* dispatched({
        args: ["run", "check"],
        host: twelve,
        liveCache: true,
        token: "op://test/cache/token",
        turboCache: "local:r"
      })
      expect(local.opCalls).toBe(0)
      expect(local.token).toBe("unset")
      expect(local.mode).toBe("local:r")
      const inherited = yield* dispatched({
        args: ["run", "check"],
        host: twelve,
        liveCache: true,
        token: "inherited-value",
        turboCache: "local:rw"
      })
      expect(inherited.token).toBe("unset")
    })
  )
})

describe("the check runner's widths", () => {
  it.effect(
    "adds the worker share only to oxlint commands without their own thread flag",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const width = ConfigProvider.fromUnknown({ RAYON_NUM_THREADS: "2" })
      const argsFor = (command: { readonly tool: string; readonly args: ReadonlyArray<string> }) =>
        toolThreadArgs(command).pipe(Effect.provideService(ConfigProvider.ConfigProvider, width))
      const shared = yield* argsFor({ tool: "oxlint", args: ["src"] })
      const ownSpaced = yield* argsFor({ tool: "oxlint", args: ["--threads", "1", "src"] })
      const ownJoined = yield* argsFor({ tool: "oxlint", args: ["--threads=1", "src"] })
      const formatter = yield* argsFor({ tool: "oxfmt", args: ["src"] })
      expect(shared).toEqual(["--threads=2", "src"])
      expect(ownSpaced).toEqual(["--threads", "1", "src"])
      expect(ownJoined).toEqual(["--threads=1", "src"])
      expect(formatter).toEqual(["src"])
    })
  )

  it.effect(
    "hands turbo the host's width and every task the host's vitest workers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckRunFailed | Config.ConfigError> {
      const { words, workers, pool } = yield* dispatched({ args: ["run", "check"], host: twelve })
      expect(pool).toBe("3")
      expect(A.filter(words, Str.startsWith("--concurrency"))).toEqual(["--concurrency=3"])
      expect(workers).toBe("3")
    })
  )

  it.effect(
    "hands a run that starts beside three others its part of the host's widths",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckRunFailed | Config.ConfigError> {
      const host = HostReadings.make(Struct.assign(twelve, { turboVariable: O.some("3"), vitestVariable: O.some("3") }))
      const { words, workers, pool } = yield* dispatched({ args: ["run", "check"], host, runs: 4, pool: "8" })
      expect(pool).toBe("1")
      expect(A.filter(words, Str.startsWith("--concurrency"))).toEqual(["--concurrency=2"])
      expect(workers).toBe("1")
    })
  )

  it.effect(
    "retains a smaller compiler pool and only sets a hosted pool for a pre-push step",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckRunFailed | Config.ConfigError> {
      const args = ["run", "check"]
      expect((yield* dispatched({ args, host: twelve, pool: "1" })).pool).toBe("1")
      const ci = HostReadings.make(Struct.assign(twelve, { ci: true }))
      expect((yield* dispatched({ args, host: ci })).pool).toBe("unset")
      const step = HostReadings.make(Struct.assign(ci, { pushStep: true }))
      expect((yield* dispatched({ args, host: step })).pool).toBe("3")
    })
  )

  it.effect(
    "leaves the caller's --concurrency and the environment's VITEST_MAX_WORKERS as they are",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckRunFailed | Config.ConfigError> {
      const host = HostReadings.make(
        Struct.assign(twelve, {
          vitestVariable: O.some("1"),
          file: O.some(budgetFile({ turbo: 5, vitest: 5 }))
        })
      )
      const { words, workers } = yield* dispatched({ args: ["run", "check", "--concurrency=2"], host })
      expect(A.filter(words, Str.startsWith("--concurrency"))).toEqual(["--concurrency=2"])
      expect(workers).toBe("1")
    })
  )

  it.effect(
    "puts its own words before turbo's -- and leaves the task's after it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckRunFailed | Config.ConfigError> {
      const { words } = yield* dispatched({
        args: ["run", "test:slow", "--filter=a", "--", "--no-cache", "--log-file=task.log", "--concurrency=9"],
        host: twelve
      })
      const separator = O.getOrElse(
        A.findFirstIndex(words, (word) => word === "--"),
        () => -1
      )
      const before = A.take(words, separator)
      expect(A.filter(before, (word) => !Str.startsWith("--log-file=.turbo/check-output.")(word))).toEqual([
        "run",
        "test:slow",
        "--filter=a",
        "--continue",
        "--summarize",
        "--concurrency=3"
      ])
      // The runner kept its own log: the --log-file after the -- is the task's, as is the --concurrency.
      expect(A.filter(before, Str.startsWith("--log-file=.turbo/check-output."))).toHaveLength(1)
      expect(A.drop(words, separator)).toEqual(["--", "--no-cache", "--log-file=task.log", "--concurrency=9"])
    })
  )

  it("caps an admitted slot without widening its budget or a lower caller width", () => {
    const run = HostRun.make({ admitted: true, runs: 6, file: O.none() })
    const host = HostReadings.make(Struct.assign(twelve, { file: O.some(budgetFile({ turbo: 8, vitest: 2 })) }))
    const slot = runWidths({ args: [], host, run, lanes: 1 })
    expect(Width.widthText(slot.turbo)).toBe("8")
    const bounded = limitByPartition({ widths: slot, limit: O.some(3), cpus: host.cpus })
    expect(Width.widthText(bounded.turbo)).toBe("3")
    expect(bounded.vitest).toEqual(slot.vitest)
    expect(limitByPartition({ widths: slot, limit: O.some(10), cpus: host.cpus })).toEqual(slot)
    expect(limitByPartition({ widths: slot, limit: O.none(), cpus: host.cpus })).toEqual(slot)
    const caller = runWidths({ args: ["run", "check", "--concurrency=2"], host, run, lanes: 1 })
    expect(limitByPartition({ widths: caller, limit: O.some(3), cpus: host.cpus })).toEqual(caller)
    const wide = runWidths({ args: ["run", "check", "--concurrency=10"], host, run, lanes: 1 })
    expect(limitByPartition({ widths: wide, limit: O.some(3), cpus: host.cpus }).turbo).toEqual(bounded.turbo)
  })

  it("applies the partition ceiling once, preserving lower widths and task arguments", () => {
    const words = (flags: ReadonlyArray<string>) => {
      const args = ["run", "check", ...flags, "--", "--concurrency=9"]
      const budgeted = runWidths({
        args,
        host: twelve,
        run: HostRun.make({ runs: 1, file: O.none() }),
        lanes: 1
      })
      const widths = limitByPartition({ widths: budgeted, limit: O.some(3), cpus: twelve.cpus })
      return turboWords({ args, widthArgs: turboWidthArgs(widths), cacheArgs: [], logArgs: [] })
    }
    const capped = ["run", "check", "--continue", "--summarize", "--concurrency=3", "--", "--concurrency=9"]
    expect(words(["--concurrency=10"])).toEqual(capped)
    expect(words(["--concurrency", "10"])).toEqual(capped)
    expect(words(["--concurrency=50%"])).toEqual(capped)
    expect(words(["--concurrency=50.5%"])).toEqual(capped)
    expect(words(["--concurrency=5e1%"])).toEqual(capped)
    // 32.9% of twelve is 3.948. Truncation preserves the caller's spelling at the limit.
    expect(words(["--concurrency=32.9%"])).toContain("--concurrency=32.9%")
    expect(words(["--concurrency=0.5%"])).toContain("--concurrency=0.5%")
    expect(words(["--concurrency=2"])).toEqual([
      "run",
      "check",
      "--concurrency=2",
      "--continue",
      "--summarize",
      "--",
      "--concurrency=9"
    ])
    expect(words([])).toEqual(["run", "check", "--continue", "--summarize", "--concurrency=3", "--", "--concurrency=9"])
  })

  it("builds turbo's words with nothing after them when the caller gave no --", () => {
    expect(
      turboWords({ args: ["run", "check", "--continue"], widthArgs: ["--concurrency=2"], cacheArgs: [], logArgs: [] })
    ).toEqual(["run", "check", "--continue", "--summarize", "--concurrency=2"])
  })

  it("puts the cache folder among the runner's own words, before turbo's --", () => {
    expect(
      turboWords({
        args: ["run", "test", "--", "--no-cache"],
        widthArgs: ["--concurrency=2"],
        cacheArgs: ["--cache-dir=/h/.cache/beep/turbo"],
        logArgs: ["--log-file=own.json"]
      })
    ).toEqual([
      "run",
      "test",
      "--continue",
      "--summarize",
      "--concurrency=2",
      "--cache-dir=/h/.cache/beep/turbo",
      "--log-file=own.json",
      "--",
      "--no-cache"
    ])
  })

  it.effect(
    "hands a hook step its ceilings: the budget's part, never above them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckRunFailed | Config.ConfigError> {
      const budget = HostReadings.make(Struct.assign(twelve, { file: O.some(budgetFile({ turbo: 4, vitest: 4 })) }))
      const laws = yield* dispatched({
        args: ["run", "check"],
        host: HostReadings.make(Struct.assign(budget, { turboCeiling: O.some("10"), vitestCeiling: O.some("1") }))
      })
      expect(A.filter(laws.words, Str.startsWith("--concurrency"))).toEqual(["--concurrency=4"])
      expect(laws.workers).toBe("1")
      const slow = yield* dispatched({
        args: ["run", "test:slow"],
        host: HostReadings.make(Struct.assign(budget, { turboCeiling: O.some("2"), vitestCeiling: O.some("2") })),
        runs: 4
      })
      expect(A.filter(slow.words, Str.startsWith("--concurrency"))).toEqual(["--concurrency=2"])
      expect(slow.workers).toBe("2")
    })
  )

  it.effect(
    "joins once, shares width across parallel laws and reads memory again for schema operations",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      RepoError | CheckRunFailed | Config.ConfigError | PlatformError.PlatformError
    > {
      const joins = yield* Ref.make(0)
      const gates = yield* Ref.make(0)
      const written = yield* inTree(
        {
          "turbo.json": json({ tasks: { "//#defaults:check": {}, check: {} } }),
          [`${lawPackageDir}/turbo.json`]: json({
            tasks: { "promises:check": {}, "words:check": {}, "schema-operations:check": {} }
          }),
          "bin/turbo": A.join(
            [
              "#!/bin/sh",
              'printf \'%s\\n\' "$@" > "words-$$.txt"',
              'printf \'%s\' "${VITEST_MAX_WORKERS-unset}" > "workers-$$.txt"'
            ],
            "\n"
          )
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          const bin = repo.join(repo.root, "bin")
          expect((yield* repo.run("chmod", ["+x", repo.join(bin, "turbo")])).code).toBe(0)
          const oldPath = yield* Config.String("PATH")
          yield* Effect.acquireUseRelease(
            Effect.sync(() => {
              vi.stubEnv("PATH", `${bin}:${oldPath}`)
              vi.stubEnv("VITEST_MAX_WORKERS", "")
            }),
            () =>
              checkLaws({ args: [], shard: "all", parts: [] }).pipe(
                Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({})),
                Effect.provideService(
                  HostBudget,
                  HostBudget.of({
                    readings: Effect.succeed(twelve),
                    joined: joins.pipe(Ref.update(Num.increment), Effect.as(HostRun.make({ runs: 1, file: O.none() }))),
                    others: Effect.succeed(0),
                    memory: gates.pipe(Ref.update(Num.increment), Effect.as(O.none()))
                  })
                ),
                Effect.scoped
              ),
            () => Effect.sync(() => vi.unstubAllEnvs())
          )
          const files = yield* repo.entries(repo.root)
          const read = (prefix: string) =>
            Effect.forEach(
              A.filter(files, (file) => Str.startsWith(prefix)(file.name)),
              (file) => repo.text(file.path),
              { concurrency: 1 }
            )
          return { words: yield* read("words-"), workers: yield* read("workers-") }
        })
      )
      const joined = yield* Ref.get(joins)
      expect(joined).toBe(1)
      const readings = yield* Ref.get(gates)
      expect(readings).toBe(2)
      expect(written.words).toHaveLength(3)
      for (const text of written.words) {
        const schema = Str.includes("#schema-operations:check")(text)
        expect(A.filter(Str.split("\n")(text), Str.startsWith("--concurrency"))).toEqual([
          schema ? "--concurrency=3" : "--concurrency=2"
        ])
      }
      expect(A.sort(written.workers, Str.Order)).toEqual(["2", "2", "3"])
    })
  )
})

class Step extends S.Opaque<Step, { readonly brand: unique symbol }>()(
  S.Struct({
    if: S.optionalKey(S.String),
    name: S.optionalKey(S.String),
    run: S.optionalKey(S.String),
    env: S.optionalKey(S.Record(S.String, S.Union([S.String, S.Finite])))
  })
) {}

class Workflow extends S.Opaque<Workflow, { readonly brand: unique symbol }>()(
  S.Struct({ jobs: S.Record(S.String, S.Struct({ steps: S.Array(Step).pipe(S.optionalKey) })) })
) {}

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

layer(here)("CI's check", (it) => {
  it.effect(
    "installs the scratchpad for the root half and runs every law partition without a list of partition names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const repo = yield* Repo
      const source = yield* repo.text(repo.join(repo.root, workflowsFolder, "fleet-ci.yml"))
      const { jobs } = yield* S.decodeUnknownEffect(Workflow)(parse(source))
      const steps = O.match(R.get(jobs, "laws"), { onNone: A.empty<Step>, onSome: (job) => job.steps ?? [] })
      const step = (name: string) => A.findFirst(steps, (entry) => entry.name === name)
      expect(O.map(step("Install scratchpad dependencies"), (entry) => entry.if)).toEqual(
        O.some("${{ matrix.rootLaws && hashFiles('scratchpad/bun.lock') != '' }}")
      )
      const held = step("The laws the plan gives this runner")
      expect(O.map(held, (entry) => entry.if)).toEqual(
        O.some("${{ !cancelled() && steps.verified.outcome == 'success' }}")
      )
      expect(O.map(held, (entry) => entry.run)).toEqual(
        O.some(
          expect.stringContaining("check laws --part ${{ join(matrix.partitions, ' --part ') }} -- --concurrency=10")
        )
      )
    })
  )

  it.effect(
    "names both widths in every step the check's runner starts, so the host's never replace them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const repo = yield* Repo
      const source = yield* repo.text(repo.join(repo.root, workflowsFolder, "fleet-ci.yml"))
      const { jobs } = yield* S.decodeUnknownEffect(Workflow)(parse(source))
      const laws = A.filter(
        A.flatMap(R.values(jobs), (job) => job.steps ?? []),
        (step) => O.exists(O.fromUndefinedOr(step.run), (run) => /beep check (packages|laws)\b/.test(run))
      )
      // The step of the laws matrix, and the two first-stage laws in `plan`.
      expect(laws.length).toBe(3)
      // The package checks start from the partition table, through `ci work`.
      const packages = A.flatMap(partitions, (partition) =>
        PartitionWork.guards.Packages(partition.work)
          ? workRun({ partition, tasks: [], workspaces: O.none(), force: true, shortProperties: false }).pipe(
              O.map(({ args, env }) => ({
                run: A.join(args, " "),
                env
              })),
              O.toArray
            )
          : []
      )
      expect(packages.length).toBeGreaterThan(0)
      const runs = [...A.map(laws, ({ run, env }) => ({ run, env })), ...packages]
      // A host whose every source says something else: CI's own words and variables still win.
      const host = HostReadings.make({
        turboVariable: O.some("9"),
        vitestVariable: O.none(),
        file: O.some(budgetFile({ turbo: 5, vitest: 5 })),
        cpus: 4,
        memoryBytes: 16 * gib
      })
      for (const step of runs) {
        const run = step.run ?? ""
        // The words that reach turbo: those after beep's own `--`, as `check laws` and `check packages` hand them on.
        const words = A.drop(
          A.dropWhile(A.filter(Str.split(/\s+/)(run), Str.isNonEmpty), (word) => word !== "--"),
          1
        )
        const variable = O.fromUndefinedOr(step.env).pipe(
          O.flatMap(R.get("VITEST_MAX_WORKERS")),
          O.map((value) => `${value}`)
        )
        const widths = checkWidths({
          args: words,
          host: HostReadings.make(Struct.assign(host, { vitestVariable: variable }))
        })
        // Both ceilings set, and the budget file named: CI's widths are still its own, shared or not.
        const capped = HostReadings.make(
          Struct.assign(host, {
            vitestVariable: variable,
            turboCeiling: O.some("1"),
            vitestCeiling: O.some("1"),
            budgetPath: O.some("/elsewhere/host-budget.json")
          })
        )
        expect(
          runWidths({ args: words, host: capped, run: HostRun.make({ runs: 3, file: O.none() }), lanes: 2 }),
          run
        ).toEqual(widths)
        expect(Width.guards.Caller(widths.turbo), run).toBe(true)
        expect(turboWidthArgs(widths), run).toEqual([])
        expect(Width.guards.Environment(widths.vitest), run).toBe(true)
        expect(vitestWidthEnv(widths), run).toEqual({})
        // The laws job starts runs side by side: counted together, CI's widths are still its own.
        expect(sharedWidths({ widths, runs: 3 }), run).toEqual(widths)
      }
    })
  )
})

const kib = (gib: number): number => gib * 1024 * 1024

/** Another live run as the first in line sees it: started, ahead of it, expecting `peak` and holding `held` GiB. */
const other = (run: {
  readonly peak?: number
  readonly held?: number
  readonly earlier?: boolean
  readonly started?: boolean
}): RunClaim.Holding => ({
  earlier: run.earlier ?? true,
  started: run.started ?? true,
  peakKib: O.map(O.fromUndefinedOr(run.peak), kib),
  heldKib: kib(run.held ?? 0)
})

const waits = (run: {
  readonly peak: number
  readonly available: number
  readonly others: ReadonlyArray<RunClaim.Holding>
}) => RunClaim.waitsFor({ peakKib: kib(run.peak), availableKib: kib(run.available), others: run.others })

/** Why a run that expects 26 GiB waits when `free` GiB are left beside one other run. */
const withFree = (free: string): string =>
  `This run expects up to 26.0 GiB and leaves 8 GiB spare; ${free} GiB is free after what 1 other run will still take.`

describe("what a run waits for before it takes memory", () => {
  it("holds a run whose expected peak does not fit beside what a started run will still take", () => {
    assertSome(waits({ peak: 26, available: 60, others: [other({ peak: 28 })] }), withFree("32.0"))
  })

  it("starts it once the other holds what it expected, for available memory already lacks that", () => {
    expect(waits({ peak: 26, available: 34, others: [other({ peak: 28, held: 28 })] })).toEqual(O.none())
    assertSome(waits({ peak: 26, available: 33.9, others: [other({ peak: 28, held: 28 })] }), withFree("33.9"))
  })

  it("gives nothing back for a run that holds more than it expected", () => {
    assertSome(waits({ peak: 26, available: 33, others: [other({ peak: 4, held: 40 })] }), withFree("33.0"))
  })

  it("counts a started run without an expected peak at the fallback", () => {
    const left = 26 + memoryBudget.spare.gib
    const others = [other({})]
    expect(waits({ peak: 26, available: left + memoryBudget.unmeasured.gib, others })).toEqual(O.none())
    assertSome(waits({ peak: 26, available: left + memoryBudget.unmeasured.gib - 1, others }), withFree("33.0"))
  })

  it("starts a run larger than the host's memory when no other has started", () => {
    expect(waits({ peak: 400, available: 2, others: [] })).toEqual(O.none())
    expect(waits({ peak: 400, available: 2, others: [other({ peak: 1, started: false, earlier: false })] })).toEqual(
      O.none()
    )
  })

  it("keeps the order runs came in, so a small one never passes a large one that waits", () => {
    expect(waits({ peak: 1, available: 100, others: [other({ peak: 60, started: false })] })).toEqual(
      O.some("1 earlier run waits for memory first.")
    )
  })
})

/** The record beep-effect writes for a run it admitted, holding the slot of `holder`. */
const foreignText = (run: { readonly holder: string; readonly light?: boolean }): string =>
  `{"schema":"beep-host-run/v1","light":${run.light ?? false},"namespace":"n","start":"17","slot":{"holder":"${run.holder}","born":5},"since":9}`

/** The two keys every tool on the host requires of a run file, whatever else it holds. */
class RequiredKeys extends S.Opaque<RequiredKeys, { readonly brand: unique symbol }>()(
  S.Struct({ schema: S.String, light: S.Boolean }).pipe(withJsonText)
) {}

describe("the claim a run's file carries", () => {
  it.effect(
    "is as long for a waiting run as for a started one, and reads back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const waiting = yield* RunClaim.textOf({ peakKib: kib(26), started: false })
      const started = yield* RunClaim.textOf({ peakKib: kib(26), started: true })
      expect(Str.length(started)).toBe(Str.length(waiting))
      expect(RunClaim.FromJson.decodeOption(waiting)).toEqual(
        O.some(RunClaim.own({ peakKib: kib(26), started: false }))
      )
      expect(RunClaim.FromJson.decodeOption(started)).toEqual(O.some(RunClaim.own({ peakKib: kib(26), started: true })))
      expect(RunClaim.FromJson.decodeOption("")).toEqual(O.none())
    })
  )

  it.effect(
    "carries the two keys every tool on the host requires of a run file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const text = yield* RunClaim.textOf({ peakKib: kib(26), started: true })
      const read = yield* RequiredKeys.FromJson.decodeEffect(text)
      expect(read).toEqual({ schema: "beep-host-run/v1", light: false })
    })
  )
})

describe("what another live run's file says", () => {
  const seen = (run: {
    readonly text: O.Option<string>
    readonly inSlots?: boolean
    readonly fresh?: boolean
  }): O.Option<Pick<RunClaim.Holding, "started" | "peakKib">> =>
    RunClaim.seen({
      name: "2-b",
      text: run.text,
      live: ["1-a", "2-b"],
      inSlots: run.inSlots ?? true,
      fresh: run.fresh ?? false
    })
  const unmeasured = (started: boolean) => O.some({ started, peakKib: O.none() })

  it("is a started run of unknown size where another tool gave it a slot of its own", () => {
    expect(seen({ text: O.some(foreignText({ holder: "2-b" })), inSlots: false })).toEqual(unmeasured(true))
  })

  it("is a waiting run where another tool gave it no slot and others are before it", () => {
    const text = O.some('{"schema":"beep-host-run/v1","light":false}')
    expect(seen({ text, inSlots: false })).toEqual(unmeasured(false))
  })

  it("is nothing for a run inside another live one, whose memory that one already counts", () => {
    assertNone(seen({ text: O.some(foreignText({ holder: "1-a" })) }))
    expect(seen({ text: O.some(foreignText({ holder: "9-gone" })) })).toEqual(unmeasured(true))
  })

  it("is nothing for a light run", () => {
    assertNone(seen({ text: O.some(foreignText({ holder: "2-b", light: true })) }))
  })

  it("is not started for an empty file while it is fresh, and only for an empty one", () => {
    expect(seen({ text: O.some(""), fresh: true })).toEqual(unmeasured(false))
    expect(seen({ text: O.some("") })).toEqual(unmeasured(true))
    expect(seen({ text: O.some("another tool's words"), fresh: true })).toEqual(unmeasured(true))
    expect(seen({ text: O.none(), fresh: true })).toEqual(unmeasured(true))
  })
})

const meminfoOf = (availableGib: number) =>
  meminfoText({ total: kib(125), available: kib(availableGib), swapTotal: kib(48), swapFree: kib(30) })

/** This test's process in a fixture `/proc`, holding `heldGib`: the process both runs' files name. */
const holderOf = (heldGib: number) => {
  const holder = {
    pid: process.pid,
    name: "bun",
    ppid: 1,
    memory: { anon: kib(heldGib), resident: kib(heldGib), peak: kib(heldGib) }
  }
  return { stat: statLine(holder), status: statusText(holder) }
}

/** A host of two slots whose first run has claimed 28 GiB and holds `heldGib` of them, with `availableGib` available. */
const claimedHost = Effect.fnUntraced(function* (host: {
  readonly heldGib: number
  readonly availableGib: number
}): Effect.fn.Return<Tree> {
  const claim = yield* RunClaim.textOf({ peakKib: kib(28), started: true })
  const holder = holderOf(host.heldGib)
  return {
    ".config/beep/host-budget.json": slotBudget({ pool: 6, run: 3 }),
    [`.cache/beep/host-runs/${firstRun}`]: claim,
    "proc/meminfo": meminfoOf(host.availableGib),
    [`proc/${process.pid}/stat`]: holder.stat,
    [`proc/${process.pid}/status`]: holder.status
  }
})

/** A run that joins the fixture host: its end, the claims beside the first run's, what it says, and what changes. */
interface Joining {
  readonly run: Fiber.Fiber<
    { readonly admitted: boolean; readonly claims: ReadonlyArray<RunClaim> },
    PlatformError.PlatformError
  >
  readonly claims: Effect.Effect<ReadonlyArray<RunClaim>, PlatformError.PlatformError>
  readonly untilPrinted: (message: string) => Effect.Effect<string>
  readonly printed: Effect.Effect<string>
  readonly endFirst: Effect.Effect<void, PlatformError.PlatformError>
  readonly write: (files: Tree) => Effect.Effect<void, PlatformError.PlatformError>
}

/** A run expecting `peakGib`, or one no record measured, that joins the fixture host, and what a test reads and changes while it waits. */
const joining = Effect.fnUntraced(function* (input: {
  readonly peakGib?: number
  readonly variables?: Readonly<Record<string, string>>
}): Effect.fn.Return<Joining, never, Repo | FileSystem.FileSystem | Path.Path | Scope.Scope> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const built = yield* Layer.build(HostBudget.layerAt({ procRoot: repo.join(repo.root, "proc") }))
  const folder = repo.join(repo.root, ".cache/beep/host-runs")
  const mark = yield* consoleMark
  const claims = Effect.gen(function* () {
    const names = yield* fs.readDirectory(folder)
    const texts = yield* Effect.forEach(
      A.filter(names, (name) => name !== firstRun),
      (name) => fs.readFileString(repo.join(folder, name)),
      { concurrency: 1 }
    )
    return A.filterMap(texts, Filter.fromPredicateOption(RunClaim.FromJson.decodeOption))
  })
  const run = yield* Effect.scoped(
    Effect.gen(function* () {
      const { admitted } = yield* Context.get(built, HostBudget).joined
      return { admitted, claims: yield* claims }
    })
  ).pipe(
    Effect.provideService(ExpectedPeak, O.map(O.fromUndefinedOr(input.peakGib), kib)),
    Effect.provideService(
      ConfigProvider.ConfigProvider,
      ConfigProvider.fromUnknown({ HOME: repo.root, ...input.variables })
    ),
    Effect.forkChild
  )
  const untilPrinted = Effect.fnUntraced(function* (message: string): Effect.fn.Return<string> {
    while (true) {
      const lines = yield* printedSince(mark)
      if (Str.includes(message)(lines)) return lines
      yield* Effect.yieldNow
    }
  })
  return {
    run,
    claims,
    untilPrinted,
    printed: printedSince(mark),
    endFirst: fs.remove(repo.join(folder, firstRun)),
    write: (files) =>
      Effect.forEach(R.toEntries(files), ([file, text]) => fs.writeFileString(repo.join(repo.root, file), text), {
        concurrency: 1,
        discard: true
      })
  }
})

const startedClaim = (peakGib: number) => [RunClaim.own({ peakKib: kib(peakGib), started: true })]

describe("two runs whose expected peaks do not fit together", () => {
  it.effect("are not admitted together: the second starts when the first has ended", () =>
    Effect.flatMap(claimedHost({ heldGib: 2, availableGib: 58 }), (tree) =>
      inTree(
        tree,
        Effect.gen(function* () {
          const second = yield* joining({ peakGib: 26 })
          const said = yield* second.untilPrinted("Waiting for memory.")
          expect(said).toContain("32.0 GiB is free after what 1 other run will still take. Will wait up to 60 minutes.")
          const waiting = yield* second.claims
          expect(waiting).toEqual([RunClaim.own({ peakKib: kib(26), started: false })])
          yield* TestClock.adjust("5 minutes")
          yield* second.untilPrinted("Waited 5m")
          const stillWaiting = yield* second.claims
          expect(stillWaiting).toEqual([RunClaim.own({ peakKib: kib(26), started: false })])
          yield* second.endFirst
          yield* TestClock.adjust("5 seconds")
          const ended = yield* Fiber.join(second.run)
          expect(ended).toEqual({ admitted: true, claims: startedClaim(26) })
          const printed = yield* second.printed
          expect(printed).toContain("Memory for this run is free. Starting after 5m 5s.")
        })
      )
    )
  )

  for (const { change, heldGib, availableGib, thenGib } of [
    { change: "takes", heldGib: 2, availableGib: 60, thenGib: 34 },
    { change: "frees", heldGib: 28, availableGib: 33, thenGib: 60 }
  ]) {
    it.effect(`are not admitted together where the first ${change} memory while the second reads what it holds`, () =>
      Effect.flatMap(claimedHost({ heldGib, availableGib }), (tree) =>
        inTree(
          tree,
          Effect.gen(function* () {
            const repo = yield* Repo
            const fs = yield* FileSystem.FileSystem
            const held = repo.join(repo.root, `proc/${process.pid}/status`)
            const meminfo = repo.join(repo.root, "proc/meminfo")
            const changing = FileSystem.make({
              ...fs,
              readFile: (file) =>
                fs
                  .readFile(file)
                  .pipe(
                    Effect.tap(() => (file === held ? fs.writeFileString(meminfo, meminfoOf(thenGib)) : Effect.void))
                  )
            })
            const second = yield* joining({ peakGib: 26 }).pipe(Effect.provideService(FileSystem.FileSystem, changing))
            yield* second.untilPrinted("Waiting for memory.")
            const waiting = yield* second.claims
            expect(waiting).toEqual([RunClaim.own({ peakKib: kib(26), started: false })])
          })
        )
      )
    )
  }

  it.effect("run together once the first holds all it expected and enough is still available", () =>
    Effect.flatMap(claimedHost({ heldGib: 2, availableGib: 58 }), (tree) =>
      inTree(
        tree,
        Effect.gen(function* () {
          const second = yield* joining({ peakGib: 26 })
          yield* second.untilPrinted("Waiting for memory.")
          yield* second.write({
            [`proc/${process.pid}/status`]: holderOf(28).status,
            "proc/meminfo": meminfoOf(36)
          })
          yield* TestClock.adjust("5 seconds")
          const ended = yield* Fiber.join(second.run)
          expect(ended.admitted).toBe(true)
        })
      )
    )
  )

  it.effect("release a claim when its process has died: the second starts at once", () =>
    Effect.flatMap(claimedHost({ heldGib: 2, availableGib: 58 }), (tree) =>
      inTree(
        {
          ...R.remove(tree, `.cache/beep/host-runs/${firstRun}`),
          ".cache/beep/host-runs/2147483646-dead": tree[`.cache/beep/host-runs/${firstRun}`] ?? ""
        },
        Effect.gen(function* () {
          const second = yield* joining({ peakGib: 26 })
          const ended = yield* Fiber.join(second.run)
          expect(ended).toEqual({ admitted: true, claims: startedClaim(26) })
          const printed = yield* second.printed
          expect(printed).not.toContain("Waiting")
        })
      )
    )
  )

  it.effect("are not admitted together where no record measured the second, which then counts as 12 GiB", () =>
    Effect.flatMap(claimedHost({ heldGib: 2, availableGib: 45 }), (tree) =>
      inTree(
        tree,
        Effect.gen(function* () {
          const second = yield* joining({})
          const said = yield* second.untilPrinted("Waiting for memory.")
          expect(said).toContain("This run expects up to 12.0 GiB and leaves 8 GiB spare; 19.0 GiB is free")
          const waiting = yield* second.claims
          expect(waiting).toEqual([RunClaim.own({ peakKib: unmeasuredPeakKib, started: false })])
        })
      )
    )
  )

  it.effect("run together beside a run inside the first, which reserves nothing of its own", () =>
    Effect.flatMap(claimedHost({ heldGib: 2, availableGib: 62 }), (tree) =>
      inTree(
        {
          ...tree,
          ".config/beep/host-budget.json": slotBudget({ pool: 9, run: 3 }),
          [`.cache/beep/host-runs/${process.pid}-1`]: foreignText({ holder: firstRun })
        },
        Effect.gen(function* () {
          const second = yield* joining({ peakGib: 26 })
          const ended = yield* Fiber.join(second.run)
          expect(ended.admitted).toBe(true)
          const printed = yield* second.printed
          expect(printed).not.toContain("Waiting")
        })
      )
    )
  )

  it.effect("say once that a run now waits for memory and no longer for a slot, with the time that is left", () =>
    Effect.flatMap(claimedHost({ heldGib: 2, availableGib: 58 }), (tree) =>
      inTree(
        { ...tree, [`.cache/beep/host-runs/${process.pid}-1`]: "" },
        Effect.gen(function* () {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          const meminfo = repo.join(repo.root, "proc/meminfo")
          // A reading of the queue ends with the second of its two readings of the memory, or at a folder it cannot list.
          let ends = 0
          let missing = false
          const counted = FileSystem.make({
            ...fs,
            readFile: (file) =>
              fs.readFile(file).pipe(
                Effect.tap(() =>
                  Effect.sync(() => {
                    if (file === meminfo) ends += 1
                  })
                )
              ),
            readDirectory: (folder, options) =>
              Effect.suspend(() => {
                if (!missing) return fs.readDirectory(folder, options)
                return fs.readDirectory(repo.join(repo.root, "missing"), options).pipe(
                  Effect.ensuring(
                    Effect.sync(() => {
                      ends += 2
                    })
                  )
                )
              })
          })
          const nextReading = Effect.gen(function* () {
            const before = ends
            yield* TestClock.adjust("5 seconds")
            while (ends < before + 2) yield* Effect.yieldNow
          })
          const second = yield* joining({ peakGib: 26 }).pipe(Effect.provideService(FileSystem.FileSystem, counted))
          yield* second.untilPrinted("Waiting for a host slot.")
          yield* TestClock.adjust("50 minutes")
          yield* second.untilPrinted("Waited 50m")
          yield* fs.remove(repo.join(repo.root, `.cache/beep/host-runs/${process.pid}-1`))
          yield* TestClock.adjust("5 seconds")
          const said = yield* second.untilPrinted("Waiting for memory.")
          expect(said).toContain("Will wait up to 10 minutes.")
          yield* nextReading
          missing = true
          yield* nextReading
          missing = false
          yield* second.endFirst
          yield* TestClock.adjust("10 seconds")
          yield* Fiber.join(second.run)
          const printed = yield* second.printed
          expect(Str.split("Waiting for memory.")(printed)).toHaveLength(2)
          expect(printed).toContain("Memory for this run is free. Starting after 50m")
        })
      )
    )
  )

  it.effect("start together after an hour, and say so", () =>
    Effect.flatMap(claimedHost({ heldGib: 2, availableGib: 58 }), (tree) =>
      inTree(
        tree,
        Effect.gen(function* () {
          const second = yield* joining({ peakGib: 400 })
          yield* second.untilPrinted("Waiting for memory.")
          yield* TestClock.adjust("60 minutes")
          const ended = yield* Fiber.join(second.run)
          expect(ended).toEqual({ admitted: true, claims: startedClaim(400) })
          const printed = yield* second.printed
          expect(printed).toContain(
            "Memory wait timed out. Going ahead beside the other runs after 1h, once the memory floor allows it."
          )
        })
      )
    )
  )

  it.effect("start at once on CI and where the memory floor is turned off", () =>
    Effect.flatMap(claimedHost({ heldGib: 2, availableGib: 58 }), (tree) =>
      inTree(
        tree,
        Effect.gen(function* () {
          const onCi = yield* joining({ peakGib: 26, variables: { CI: "true" } })
          const onCiRun = yield* Fiber.join(onCi.run)
          expect(onCiRun.claims).toEqual([])
          const onCiSaid = yield* onCi.printed
          expect(onCiSaid).not.toContain("Waiting")
          const off = yield* joining({ peakGib: 26, variables: { BEEP_MEMORY_FLOOR_GIB: "0" } })
          const offRun = yield* Fiber.join(off.run)
          expect(offRun.admitted).toBe(true)
          const offSaid = yield* off.printed
          expect(offSaid).not.toContain("Waiting")
        })
      )
    )
  )
})

it.effect("two runs that fit together start together", () =>
  Effect.flatMap(claimedHost({ heldGib: 2, availableGib: 70 }), (tree) =>
    inTree(
      tree,
      Effect.gen(function* () {
        const second = yield* joining({ peakGib: 26 })
        const ended = yield* Fiber.join(second.run)
        expect(ended.admitted).toBe(true)
        const printed = yield* second.printed
        expect(printed).not.toContain("Waiting")
      })
    )
  )
)
