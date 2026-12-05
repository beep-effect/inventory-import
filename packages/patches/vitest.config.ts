import { defineConfig } from "vitest/config"

import { limits } from "../../vitest.shared.ts"

// Run each proof against the installed patches. The patch proof command also runs it with the corresponding
// patch omitted to establish that the test detects the upstream behavior.
export default defineConfig({ test: { include: ["test/**/*.test.ts"], ...limits } })
