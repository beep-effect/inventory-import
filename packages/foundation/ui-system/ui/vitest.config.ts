import { defineConfig } from "vitest/config"

import { limits } from "../../../../vitest.shared.ts"

export default defineConfig({
  test: {
    ...limits,
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"]
  }
})
