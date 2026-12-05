import { configDefaults, defineConfig } from "vitest/config"

import { limits, slowLimits, slowTests } from "../../../../vitest.shared.ts"

// Each slow file owns a real Chrome. Started together on a hosted runner, their launches starve one another past
// the test timeouts, so `test:slow` runs them one at a time with `--no-file-parallelism`: Vitest reads file
// parallelism only at the root, never from a project. It also sets VITEST_MAX_WORKERS=1, since Vitest applies that
// variable after the flag and the hosted job sets it to 2.
export default defineConfig({
  test: {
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
      { extends: true, test: { name: "slow", include: [...slowTests], ...slowLimits } }
    ]
  }
})
