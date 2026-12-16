import { defineConfig } from "vitest/config"

import { limits } from "../../../../vitest.shared.ts"

export default defineConfig({
  test: {
    ...limits,
    css: { include: [/theme\.css/] },
    include: ["test/**/*.test.ts", "test/**/*.test.tsx"]
  }
})
