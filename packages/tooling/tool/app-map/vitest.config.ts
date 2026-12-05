import { configDefaults, defineConfig } from "vitest/config"

import { limits, slowLimits, slowTests } from "../../../../vitest.shared.ts"

// Each slow file owns a real Chrome. Started together on a hosted runner, their launches starve one another past
// the test timeouts, so the slow files run one at a time.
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
      { extends: true, test: { name: "slow", include: [...slowTests], ...slowLimits, fileParallelism: false } }
    ]
  }
})
