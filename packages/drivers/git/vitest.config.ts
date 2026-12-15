import { configDefaults, defineConfig } from "vitest/config"

import { limits, slowLimits } from "../../../vitest.shared.ts"

/** The tests that run a real `git` in a scratch repository, which the slow project runs on their own. */
const integrationTests = ["test/integration/**/*.test.ts"]

export default defineConfig({
  test: {
    fsModuleCachePath: "node_modules/.vitest-cache",
    projects: [
      {
        extends: true,
        test: {
          name: "fast",
          include: ["test/**/*.test.ts"],
          exclude: [...configDefaults.exclude, ...integrationTests],
          ...limits
        }
      },
      { extends: true, test: { name: "slow", include: integrationTests, ...slowLimits } }
    ]
  }
})
