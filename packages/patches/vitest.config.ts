import { defineConfig } from "vitest/config"

import { limits } from "../../vitest.shared.ts"

// Each patch's test proves a small model with the patched package, in seconds. `beep patches prove` runs the same
// files beside the package with one patch omitted at a time. See docs/patches.md for how dependent patches are checked.
export default defineConfig({ test: { include: ["test/**/*.test.ts"], ...limits } })
