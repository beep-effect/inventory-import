import { defineConfig } from "vitest/config"

import { fastAndSlow } from "../../../vitest.shared.ts"

export default defineConfig({
  test: { fsModuleCachePath: "node_modules/.vitest-cache", projects: [...fastAndSlow] }
})
