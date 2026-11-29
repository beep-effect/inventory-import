import { configDefaults, defineConfig } from "vitest/config"

import { limits, slowLimits } from "../../../vitest.shared.ts"

const slow = ["test/**/*.slow.test.ts"]

export default defineConfig({
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "fast",
          include: ["test/**/*.test.ts"],
          exclude: [...configDefaults.exclude, ...slow],
          ...limits
        }
      },
      { extends: true, test: { name: "slow", include: slow, ...slowLimits } }
    ]
  }
})
