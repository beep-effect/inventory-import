import { defineConfig } from "vitest/config"

import { fastAndSlow } from "../../vitest.shared.ts"

// Two projects (../../vitest.shared.ts, `fastAndSlow`). "fast" is what `test` runs: the model's Worker in process, on
// the memory host, each Api at its own prefix. "slow" holds the files named `*.slow.test.ts`: the D1 client the
// Worker's ports will use, on a test database in workerd, run by `test:slow` in `bun run check:full`.
export default defineConfig({
  test: { environment: "node", fsModuleCachePath: "node_modules/.vitest-cache", projects: [...fastAndSlow] }
})
