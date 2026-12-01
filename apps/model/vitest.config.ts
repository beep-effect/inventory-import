import { defineConfig } from "vitest/config"

import { fastAndSlow } from "../../vitest.shared.ts"

// Two projects (../../vitest.shared.ts, `fastAndSlow`). "fast" is what `test` runs: the model's Worker in process, on
// the memory host, each Api at its own prefix. "slow" covers site-issued sign-in cookies and the Worker's D1 client
// on a test database in workerd. `test:slow` runs those files in `bun run check:full`.
export default defineConfig({
  test: { environment: "node", fsModuleCachePath: "node_modules/.vitest-cache", projects: [...fastAndSlow] }
})
