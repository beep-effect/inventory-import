import { defineConfig } from "vitest/config"

import { fastAndSlow } from "../../vitest.shared.ts"

// Fast tests exercise the in-memory Worker. Slow tests cover site-issued cookies and D1 in workerd.
export default defineConfig({
  test: { environment: "node", fsModuleCachePath: "node_modules/.vitest-cache", projects: [...fastAndSlow] }
})
