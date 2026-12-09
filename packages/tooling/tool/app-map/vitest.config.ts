import { configDefaults, defineConfig } from "vitest/config"

import { limits, slowLimits, slowTests } from "../../../../vitest.shared.ts"

// Each slow file owns a real Chrome. Started together on a hosted runner, their launches starve one another past
// the test timeouts, so `test:slow` runs them one at a time with `--no-file-parallelism`: Vitest reads file
// parallelism only at the root, never from a project. It also sets VITEST_MAX_WORKERS=1, since Vitest applies that
// variable after the flag and the hosted job sets it to 2. The global setup starts Chrome once first, so the first
// file does not pay a hosted runner's cold Chrome start inside its own test timeout.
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
          include: [...slowTests],
          globalSetup: ["test/fixtures/WarmChrome.fixture.ts"],
          ...slowLimits
        }
      }
    ]
  }
})
