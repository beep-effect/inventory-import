import { configDefaults, defineConfig } from "vitest/config"

import { limits } from "../../../vitest.shared.ts"

// Two projects. "fast" is what `test` runs in `bun run check`. "fold" is the seeded property that holds the
// review model to what the review region decides (`*.fold.test.ts`). It takes over a minute, so it has its own
// turbo task, `fold`, run by `bun run check:full` and CI's proofs job, and replayed until this package or what
// it reads changes. Each project keeps its own module cache because turbo can start both side by side
// (../../../vitest.shared.ts says why). The cache above them holds only what vitest knows of the lockfile.
const fold = ["test/**/*.fold.test.ts"]

export default defineConfig({
  test: {
    ...limits,
    fsModuleCachePath: "node_modules/.vitest-cache",
    projects: [
      {
        extends: true,
        test: {
          name: "fast",
          include: ["test/**/*.test.ts"],
          exclude: [...configDefaults.exclude, ...fold],
          fsModuleCachePath: "node_modules/.vitest-cache/fast"
        }
      },
      {
        extends: true,
        test: { name: "fold", include: fold, fsModuleCachePath: "node_modules/.vitest-cache/fold" }
      }
    ]
  }
})
