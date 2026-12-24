import { configDefaults, defineConfig } from "vitest/config"

import { limits, slowLimits, slowTests } from "../../../../vitest.shared.ts"

const attack = "test/Attack.slow.test.ts"

/**
 * The slow tests in two sets of files, each its own Vitest project and turbo task (`test:slow` and `test:slow:second`),
 * so CI runs them on two runners: `first` takes every slow file except `Attack.slow.test.ts`, and `second` takes
 * `Attack.slow.test.ts` alone. A test of this package fails on a slow file in neither set or in both, so a new slow
 * file lands in a set rather than running nowhere or twice.
 */
export const slowSets = {
  first: { include: [...slowTests], exclude: [attack] },
  second: { include: [attack], exclude: [] }
} as const

// Each slow file owns a real Chrome. Started together on a hosted runner, their launches starve one another past
// the test timeouts, so `test:slow` and `test:slow:second` run them one at a time with `--no-file-parallelism`:
// Vitest reads file parallelism only at the root, never from a project. Each also sets VITEST_MAX_WORKERS=1, since
// Vitest applies that variable after the flag and the hosted job sets it to 2. The global setup starts Chrome once
// first, so the first file does not pay a hosted runner's cold Chrome start inside its own test timeout. Each project
// keeps its own module cache because turbo can start them side by side.
export default defineConfig({
  test: {
    fsModuleCachePath: "node_modules/.vitest-cache",
    projects: [
      {
        extends: true,
        test: {
          name: "fast",
          include: ["test/**/*.test.ts"],
          exclude: [...configDefaults.exclude, ...slowTests],
          ...limits
        }
      },
      {
        extends: true,
        test: {
          name: "slow",
          include: [...slowSets.first.include],
          exclude: [...configDefaults.exclude, ...slowSets.first.exclude],
          globalSetup: ["test/fixtures/WarmChrome.fixture.ts"],
          ...slowLimits,
          fsModuleCachePath: "node_modules/.vitest-cache/slow"
        }
      },
      {
        extends: true,
        test: {
          name: "slow-second",
          include: [...slowSets.second.include],
          exclude: [...configDefaults.exclude, ...slowSets.second.exclude],
          globalSetup: ["test/fixtures/WarmChrome.fixture.ts"],
          ...slowLimits,
          fsModuleCachePath: "node_modules/.vitest-cache/slow-second"
        }
      }
    ]
  }
})
