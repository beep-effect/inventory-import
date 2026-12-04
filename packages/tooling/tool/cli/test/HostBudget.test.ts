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
import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { vi } from "vitest"
import { parse } from "yaml"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { checkRun } from "../src/commands/Check/CheckRunner.task.ts"
import type { CheckRunFailed } from "../src/commands/Check/CheckSummary.schema.ts"
import {
  HostBudgetFile,
  HostReadings,
  Width,
  callerConcurrency,
  checkWidths,
  derivedWidths,
  sharedWidths,
  turboWidthArgs,
  vitestWidthEnv
} from "../src/commands/Check/HostBudget.schema.ts"
import { HostBudget } from "../src/commands/Check/HostBudget.service.ts"
import { workflowsFolder } from "./support/rootSources.ts"
import { inTree, json, testHost } from "./support/tree.ts"

const gib = 1024 ** 3

/** A host of `cpus` CPUs and `memoryGib` GiB, with no variable and no budget file. */
const hostOf = (host: { readonly cpus: number; readonly memoryGib: number }) =>
  HostReadings.make({ ...testHost, cpus: host.cpus, memoryBytes: host.memoryGib * gib })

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
      expect(turbo * vitest, `${cpus} CPUs`).toBeLessThanOrEqual(Math.max(2, Math.min(cpus - 1, 16)))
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

  it("takes turbo's from the caller, then TURBO_CONCURRENCY, then the budget file, then the host", () => {
    const file = O.some(budgetFile({ turbo: 7, vitest: 3 }))
    const all = HostReadings.make({ ...twelve, turboVariable: O.some("5"), file })
    expect(checkWidths({ args: ["run", "check", "--concurrency=2"], host: all }).turbo).toEqual(
      Width.cases.Caller.make({ text: "2" })
    )
    expect(checkWidths({ args: ["run", "check"], host: all }).turbo).toEqual(
      Width.cases.Environment.make({ variable: "TURBO_CONCURRENCY", text: "5" })
    )
    expect(checkWidths({ args: ["run", "check"], host: HostReadings.make({ ...twelve, file }) }).turbo).toEqual(
      Width.cases.HostFile.make({ count: 7 })
    )
    expect(checkWidths({ args: ["run", "check"], host: twelve }).turbo).toEqual(Width.cases.Derived.make({ count: 3 }))
  })

  it("takes vitest's from VITEST_MAX_WORKERS, then the budget file, then the host, apart from turbo's", () => {
    const file = O.some(budgetFile({ turbo: 7, vitest: 6 }))
    const withVariable = HostReadings.make({ ...twelve, vitestVariable: O.some("1"), file })
    const widths = checkWidths({ args: ["run", "check"], host: withVariable })
    expect(widths.vitest).toEqual(Width.cases.Environment.make({ variable: "VITEST_MAX_WORKERS", text: "1" }))
    // The variable that gave vitest's width gives turbo's nothing: turbo's is still the file's.
    expect(widths.turbo).toEqual(Width.cases.HostFile.make({ count: 7 }))
    expect(checkWidths({ args: [], host: HostReadings.make({ ...twelve, file }) }).vitest).toEqual(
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
      host: HostReadings.make({ ...twelve, vitestVariable: O.some("1") })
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
      host: HostReadings.make({ ...twelve, turboVariable: O.some("1"), vitestVariable: O.some("4") })
    })
    const narrowShared = sharedWidths({ widths: narrow, runs: 2 })
    expect(narrowShared.turbo).toEqual(narrow.turbo)
    expect(narrowShared.vitest).toEqual(Width.cases.Shared.make({ count: 2, runs: 2 }))
  })

  it("shares the widths the environment gave, which the fleet sets for a run alone, and says a new VITEST_MAX_WORKERS", () => {
    const fleet = checkWidths({
      args: ["run", "check"],
      host: HostReadings.make({ ...twelve, turboVariable: O.some("3"), vitestVariable: O.some("3") })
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
      host: HostReadings.make({ ...twelve, turboVariable: O.some("50%") })
    })
    expect(sharedWidths({ widths: percentage, runs: 4 })).toEqual(percentage)
  })
})

/** The real host's readings, with these variables and the repository `tree` as `$HOME`. */
const readingsWith = (input: {
  readonly tree: Readonly<Record<string, string>>
  readonly variables: Readonly<Record<string, string>>
}) =>
  inTree(
    input.tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      const built = yield* Layer.build(HostBudget.layer)
      const host = Context.get(built, HostBudget)
      return yield* host.readings.pipe(
        Effect.provideService(
          ConfigProvider.ConfigProvider,
          ConfigProvider.fromUnknown({ HOME: repo.root, ...input.variables })
        )
      )
    })
  )

/** How many check runs the real host counts with the repository `tree` as `$HOME`, and its run files while counted. */
const joinedWith = (tree: Readonly<Record<string, string>>) =>
  inTree(
    tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      const built = yield* Layer.build(HostBudget.layer)
      const host = Context.get(built, HostBudget)
      const home = ConfigProvider.fromUnknown({ HOME: repo.root })
      const folder = repo.join(repo.root, ".cache/beep/host-runs")
      const during = yield* Effect.scoped(
        Effect.gen(function* () {
          const runs = yield* host.joined
          const files = yield* repo.entries(folder)
          return { runs, names: A.map(files, (file) => file.name) }
        })
      ).pipe(Effect.provideService(ConfigProvider.ConfigProvider, home))
      const after = yield* repo.entries(folder)
      return { ...during, after: A.map(after, (file) => file.name) }
    })
  )

describe("the check runs the host counts", () => {
  it.effect(
    "counts a run alone as one, in a file of its own that is gone when the run ends",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { runs, names, after } = yield* joinedWith({})
      expect(runs).toBe(1)
      expect(A.map(names, (name) => Str.startsWith(`${process.pid}-`)(name))).toEqual([true])
      expect(after).toEqual([])
    })
  )

  it.effect(
    "counts the run of a process still alive, and removes the run of one that is gone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { runs, after } = yield* joinedWith({
        [`.cache/beep/host-runs/${process.pid}-other`]: "",
        ".cache/beep/host-runs/2147483646-gone": "",
        ".cache/beep/host-runs/not-a-run": ""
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
            Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromUnknown({ HOME: repo.root }))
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
        variables: { TURBO_CONCURRENCY: "50%", VITEST_MAX_WORKERS: "50%" }
      })
      expect(readings.turboVariable).toEqual(O.some("50%"))
      expect(readings.vitestVariable).toEqual(O.none())
      const widths = checkWidths({ args: ["run", "check"], host: HostReadings.make({ ...readings, cpus: 4 }) })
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
  readonly runs?: number
}) =>
  inTree(
    {
      "bin/op": '#!/bin/sh\n[ "$1/$2/$3" = "read/--no-newline/op://test/cache/token" ] || exit 1\nprintf resolved',
      "bin/turbo": A.join(
        [
          "#!/bin/sh",
          "printf '%s' \"$TURBO_TOKEN\" > token.txt",
          "printf '%s\\n' \"$@\" > words.txt",
          "printf '%s' \"${VITEST_MAX_WORKERS-unset}\" > workers.txt"
        ],
        "\n"
      )
    },
    Effect.gen(function* () {
      const repo = yield* Repo
      const bin = repo.join(repo.root, "bin")
      expect((yield* repo.run("chmod", ["+x", repo.join(bin, "turbo"), repo.join(bin, "op")])).code).toBe(0)
      const oldPath = yield* Config.String("PATH")
      yield* Effect.acquireUseRelease(
        Effect.sync(() => {
          vi.stubEnv("TURBO_TOKEN", input.token)
          vi.stubEnv("PATH", `${bin}:${oldPath}`)
          vi.stubEnv(
            "VITEST_MAX_WORKERS",
            O.getOrElse(input.host.vitestVariable, () => "")
          )
        }),
        () =>
          checkRun(["turbo", ...input.args]).pipe(
            Effect.provideService(
              ConfigProvider.ConfigProvider,
              ConfigProvider.fromUnknown({ TURBO_TOKEN: input.token })
            ),
            Effect.provideService(
              HostBudget,
              HostBudget.of({
                readings: Effect.succeed(input.host),
                joined: Effect.succeed(input.runs ?? 1),
                others: Effect.succeed(0)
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
      return { words, workers, token }
    })
  )

describe("the check runner's cache token", () => {
  it.effect(
    "resolves the workstation reference and passes a supplied CI token straight through",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckRunFailed | Config.ConfigError> {
      const run = { args: ["run", "check"], host: twelve }
      expect((yield* dispatched({ ...run, token: "op://test/cache/token" })).token).toBe("resolved")
      expect((yield* dispatched({ ...run, token: "supplied" })).token).toBe("supplied")
      const refused = yield* Effect.flip(dispatched({ ...run, token: "op://test/cache/missing" })).pipe(Effect.orDie)
      expect(refused).toMatchObject({ path: "TURBO_TOKEN" })
    })
  )
})

describe("the check runner's widths", () => {
  it.effect(
    "hands turbo the host's width and every task the host's vitest workers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckRunFailed | Config.ConfigError> {
      const { words, workers } = yield* dispatched({ args: ["run", "check"], host: twelve })
      expect(A.filter(words, Str.startsWith("--concurrency"))).toEqual(["--concurrency=3"])
      expect(workers).toBe("3")
    })
  )

  it.effect(
    "hands a run that starts beside three others its part of the host's widths",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckRunFailed | Config.ConfigError> {
      const host = HostReadings.make({ ...twelve, turboVariable: O.some("3"), vitestVariable: O.some("3") })
      const { words, workers } = yield* dispatched({ args: ["run", "check"], host, runs: 4 })
      expect(A.filter(words, Str.startsWith("--concurrency"))).toEqual(["--concurrency=2"])
      expect(workers).toBe("1")
    })
  )

  it.effect(
    "leaves the caller's --concurrency and the environment's VITEST_MAX_WORKERS as they are",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | CheckRunFailed | Config.ConfigError> {
      const host = HostReadings.make({
        ...twelve,
        vitestVariable: O.some("1"),
        file: O.some(budgetFile({ turbo: 5, vitest: 5 }))
      })
      const { words, workers } = yield* dispatched({ args: ["run", "check", "--concurrency=2"], host })
      expect(A.filter(words, Str.startsWith("--concurrency"))).toEqual(["--concurrency=2"])
      expect(workers).toBe("1")
    })
  )
})

class Step extends S.Opaque<Step, { readonly brand: unique symbol }>()(
  S.Struct({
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
    "names both widths in every step the check's runner starts, so the host's never replace them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const repo = yield* Repo
      const source = yield* repo.text(repo.join(repo.root, workflowsFolder, "ci.yml"))
      const { jobs } = yield* S.decodeUnknownEffect(Workflow)(parse(source))
      const runs = A.filter(
        A.flatMap(R.values(jobs), (job) => job.steps ?? []),
        (step) => O.exists(O.fromUndefinedOr(step.run), (run) => /beep check (packages|laws)\b/.test(run))
      )
      expect(runs.length).toBe(2)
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
        const words = A.filter(Str.split(/\s+/)(run), Str.isNonEmpty)
        const variable = O.map(
          O.flatMap(O.fromUndefinedOr(step.env), R.get("VITEST_MAX_WORKERS")),
          (value) => `${value}`
        )
        const widths = checkWidths({ args: words, host: HostReadings.make({ ...host, vitestVariable: variable }) })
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
