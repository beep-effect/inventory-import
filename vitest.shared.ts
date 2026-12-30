/**
 * Shares test timeouts, property run counts and module-cache settings across packages. Timeouts allow for
 * contention on hosted runners. A test that needs longer can supply its own timeout and record the measurement.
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

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { TestProjectInlineConfiguration } from "vitest/config"
import { configDefaults } from "vitest/config"

/**
 * Selects the property sample size that tests read with Vitest’s inject function. The default is full. An invalid
 * value stops the run before any tests start. Test tasks include this setting in their cache keys, so a short run
 * cannot supply a cached full result.
 *
 * **Details**
 *
 * decision: 2026-11-26-property-run-counts-and-cache-keys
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
    /** `short` selects the smaller sample. The default is `full`. */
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
 * Fast tests allow 30 seconds per test and 60 seconds per hook. Each package keeps its own module cache so a
 * concurrent package invalidating its cache cannot remove files that another test is reading. Local runs use the shared worker cap.
 */
export const limits = {
  ...workerDefault,
  testTimeout: 30_000,
  hookTimeout: 60_000,
  fsModuleCachePath: "node_modules/.vitest-cache/fast",
  provide: { propertyRuns }
} as const

/**
 * Slow tests allow two minutes per test and hook. Their separate module cache lets fast and slow projects run
 * concurrently in one package. Both use the same property sample setting and worker cap.
 */
export const slowLimits = {
  ...workerDefault,
  testTimeout: 120_000,
  hookTimeout: 120_000,
  fsModuleCachePath: "node_modules/.vitest-cache/slow",
  provide: { propertyRuns }
} as const

/**
 * Lets the test files a worker runs share the modules it has loaded, where Vitest would load every module again for each
 * file. A project spreads it in beside its limits.
 *
 * **When to use**
 *
 * Use for a project whose tests pass in any order of their files. In a package of many short files, loading the modules
 * again takes a third to a half of the time.
 *
 * **Gotchas**
 *
 * What a module keeps in memory lasts from one file to the next. A project stays without this when one of its files needs
 * a module nobody has used yet, such as the screens' bindings before the app sets them. Check a project with
 * `vitest run --no-isolate --sequence.shuffle.files` before giving it this.
 */
export const sharedModules = { isolate: false } as const

/** The files a package's slow project runs: a real database, sign-in, workerd or 50,000 rows. */
export const slowTests = ["test/**/*.slow.test.ts"] as const

/**
 * Defines separate fast and slow projects. The fast project excludes the slow suite so each test runs once.
 * Packages that need additional projects can compose their own configuration.
 *
 * **Gotchas**
 *
 * A config with `projects` sets `fsModuleCachePath` on its own `test` as well, to the package's own cache folder.
 * Vitest keeps the lockfile hash that empties the module cache in the root config's folder, or else in one folder for
 * the whole workspace. That shared hash is updated by the first package to run after an install, and that package
 * empties only its own folders, so every other package keeps modules transformed against the old dependencies. After
 * graphql 16 became 17, app-map's cached tests built their schema with one graphql build while its re-transformed
 * guard checked it with the other, and every GraphQL request was refused.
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

/**
 * The projects of a model's package: "fast", which `test` runs, and one project for each kind of model test named
 * in `kinds` (`prove` holds `*.prove.test.ts`, `verify` holds `*.verify.test.ts`), which "fast" leaves out.
 *
 * **Details**
 *
 * Each project keeps its own module cache: turbo starts the fast tests, the proofs and the search side by side, and a
 * shared cache would let one project empty another's folder. The configuration that holds them keeps only what Vitest
 * knows of the lockfile, in the install's own Vitest cache folder. The fast files share their modules
 * ({@link sharedModules}): a model holds no state of its own. The proofs and the search keep Vitest's default.
 */
export const modelProjects = (kinds: ReadonlyArray<string>): ReadonlyArray<TestProjectInlineConfiguration> => {
  const files = (kind: string) => [`test/**/*.${kind}.test.ts`]
  const cache = (name: string) => ({ fsModuleCachePath: `node_modules/.vitest-cache/${name}` })
  return [
    {
      extends: true,
      test: {
        name: "fast",
        include: ["test/**/*.test.ts"],
        exclude: [...configDefaults.exclude, ...A.flatMap(kinds, files)],
        ...sharedModules,
        ...cache("fast")
      }
    },
    ...A.map(kinds, (kind) => ({ extends: true, test: { name: kind, include: files(kind), ...cache(kind) } }))
  ]
}
