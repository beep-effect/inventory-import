/**
 * Shares test timeouts, property run counts and module-cache settings across packages. Timeouts allow for
 * contention on hosted runners. A test that needs longer can supply its own timeout and record the measurement.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"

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

/**
 * Fast tests allow 30 seconds per test and 60 seconds per hook. Each package keeps its own module cache so a
 * concurrent package invalidating its cache cannot remove files that another test is reading.
 */
export const limits = {
  testTimeout: 30_000,
  hookTimeout: 60_000,
  fsModuleCachePath: "node_modules/.vitest-cache/fast",
  provide: { propertyRuns }
} as const

/**
 * Slow tests allow two minutes per test and hook. Their separate module cache lets fast and slow projects run
 * concurrently in one package. Both receive the same property sample setting.
 */
export const slowLimits = {
  testTimeout: 120_000,
  hookTimeout: 120_000,
  fsModuleCachePath: "node_modules/.vitest-cache/slow",
  provide: { propertyRuns }
} as const

/** The files a package's slow project runs: a real database, sign-in, workerd or 50,000 rows. */
export const slowTests = ["test/**/*.slow.test.ts"] as const

/**
 * Defines separate fast and slow projects. The fast project excludes the slow suite so each test runs once.
 * Packages that need additional projects can compose their own configuration.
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
