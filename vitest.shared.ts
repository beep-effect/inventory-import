/**
 * What every package's vitest.config.ts shares, so a test's limit is one decision and not one per file.
 *
 * A limit here is a guard against a test that hangs, not a measure of speed: it has to hold on the slowest machine
 * that runs the check, which is GitHub's runner (four cores, each about half as fast as a workstation's, and busy
 * with the rest of the check). Vitest's own defaults, 5 s for a test and 10 s for a hook, were sized for neither: a
 * property test of 150 workbooks that takes 0.4 s on a workstation took over 5 s there, and CI failed on code that
 * had not changed.
 *
 * Sized from the check run as CI runs it on two pinned cores, which stands in for the runner's four slower ones:
 * the slowest test under the fast limit took 4.4 s, and the slowest `*.slow.test.ts` (a confirm of 50,000 rows)
 * 31 s. The limits are about seven and four times those. A test that needs longer still says so itself
 * (`{ timeout }`) and writes beside it what was measured; one that needs less takes the shared limit. Every
 * package uses these, the vendored kit's too (vendor sync writes them into its configs) and the scratchpad.
 *
 * A run's workers are bounded here as well, for a `vitest run` that nothing else bounds (one started by hand in a
 * package, outside the check's runner): 4, capped at the CPUs less one, where Vitest's own default is a worker for
 * every CPU but one. `VITEST_MAX_WORKERS` and `--maxWorkers` still
 * win, since Vitest applies both after the config, and GitHub's runner is given nothing, so CI sizes its runs as it
 * did (`workerDefault`, below).
 *
 * @packageDocumentation
 */

import * as Os from "node:os"

import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { TestProjectInlineConfiguration } from "vitest/config"
import { configDefaults } from "vitest/config"

/**
 * How long the longest properties run, from one variable: `PROPERTY_RUNS=short`, which CI sets on a pull request,
 * gives them fewer runs; unset (or `full`) gives today's counts, which a workstation, the push to main and the
 * nightly run, each with the variable unset so their results share one hash (Benjamin's
 * decision of 2026-11-26, explorations/ideal-architecture/DECISIONS.md, "CI speed: the split, the seeds, the cache
 * and the run counts"). A test reads it with `inject("propertyRuns")`, a slow or a live test too (`slowLimits`). The
 * `test`, `test:slow` and `test:live` tasks name the variable in their `env` (turbo.json), so it reaches each task
 * under strict `envMode` and a result made at one count is never replayed at the other (Benjamin's decision of
 * 2026-12-01, "the 21 developer-only findings are fixed"). Unset is `full`; any other value stops every test run
 * before it starts, with the value named.
 */
const propertyRuns = Effect.runSync(
  Config.Literals(["full", "short"], "PROPERTY_RUNS").pipe(Config.withDefault("full")).parse(ConfigProvider.fromEnv())
)

/**
 * The run count `PROPERTY_RUNS` names (above): the type of the value every test is given, taken from it, so the type a
 * test reads cannot drift from what is provided. A package's test support imports it and never declares its own.
 */
export type PropertyRuns = typeof propertyRuns

declare module "vitest" {
  export interface ProvidedContext {
    /** `short` on a pull request's CI, `full` everywhere else (`PropertyRuns`, vitest.shared.ts). */
    readonly propertyRuns: PropertyRuns
  }
}

/** How many workers a run starts where its config is the one to say, before the cap of the CPUs less one. */
const fallbackWorkers = 4

/**
 * How many workers a Vitest run starts when its config is the one to say: none on GitHub's runner, and none where
 * `VITEST_MAX_WORKERS` is set, which Vitest applies after the config in every project; otherwise 4 capped at the CPUs
 * less one (and never under one). The host's budget file is not read: a config could read a file only with a Promise
 * or `node:fs`, and neither is written here.
 */
export const defaultMaxWorkers = (input: {
  readonly githubActions: boolean
  readonly variable: O.Option<string>
  readonly cpus: number
}): O.Option<number> =>
  input.githubActions || O.isSome(input.variable)
    ? O.none()
    : O.some(
        Number.isNaN(input.cpus) ? input.cpus : Num.clamp(input.cpus - 1, { minimum: 1, maximum: fallbackWorkers })
      )

/**
 * This run's worker count when the config is the one to say (`defaultMaxWorkers`, above), read once as the config
 * loads, from the environment and the CPU count alone.
 */
const maxWorkers = Effect.runSync(
  Effect.gen(function* () {
    const environment = ConfigProvider.fromEnv()
    const githubActions = yield* Config.Boolean("GITHUB_ACTIONS")
      .pipe(Config.withDefault(false))
      .parse(environment)
      .pipe(Effect.orElseSucceed(() => false))
    const written = yield* Config.option(Config.String("VITEST_MAX_WORKERS"))
      .parse(environment)
      .pipe(Effect.orElseSucceed(() => O.none<string>()))
    const variable = O.filter(written, Str.isNonEmpty)
    return defaultMaxWorkers({ githubActions, variable, cpus: Os.availableParallelism() })
  })
)

/**
 * The worker count every project of a run is given, in `limits` and `slowLimits` alike: Vitest refuses a run whose
 * projects in one group differ in it. Empty where the config is not the one to say.
 */
export const workerDefault: { readonly maxWorkers?: number } = O.match(maxWorkers, {
  onNone: () => ({}),
  onSome: (count) => ({ maxWorkers: count })
})

/**
 * The limits of a fast test and of a hook, where the package keeps vitest's module cache, and the run counts of the
 * longest properties (above). Vitest keeps one cache
 * folder for the whole repository by default and empties it after a change to `bun.lock`; the first package's tests
 * to start then emptied it while other packages' tests were reading it, and those failed with ENOENT (seen here after
 * a merge, and in beep-effect, whose `vitest.shared.ts` gives each package its own folder for the same reason).
 * The path is relative, so vitest reads it from the package's own root however it was started. With them, the run's
 * workers where the config is the one to say (`workerDefault`, above).
 */
export const limits = {
  ...workerDefault,
  testTimeout: 30_000,
  hookTimeout: 60_000,
  fsModuleCachePath: "node_modules/.vitest-cache/fast",
  provide: { propertyRuns }
} as const

/**
 * The limits of a slow test (`*.slow.test.ts`: a real database, sign-in, or 50,000 rows), its own module cache (turbo
 * starts a package's fast and slow tests side by side, and each would empty the other's folder), and the run counts
 * of the longest properties and the run's workers, as the fast tests have them.
 */
export const slowLimits = {
  ...workerDefault,
  testTimeout: 120_000,
  hookTimeout: 120_000,
  fsModuleCachePath: "node_modules/.vitest-cache/slow",
  provide: { propertyRuns }
} as const

/** The files a package's slow project runs: a real database, sign-in, workerd or 50,000 rows. */
export const slowTests = ["test/**/*.slow.test.ts"] as const

/**
 * The two projects of a package with slow tests: "fast", which `test` runs (`vitest run --project fast`), and "slow",
 * the `*.slow.test.ts` files, which `test:slow` runs. Each has its own limits and module cache (above). A package
 * with a third project writes its projects itself
 * (apps/inventory/vitest.config.ts).
 */
export const fastAndSlow: ReadonlyArray<TestProjectInlineConfiguration> = [
  {
    extends: true,
    test: {
      name: "fast",
      include: ["test/**/*.test.ts"],
      exclude: [...configDefaults.exclude, ...slowTests],
      ...limits
    }
  },
  { extends: true, test: { name: "slow", include: [...slowTests], ...slowLimits } }
]
