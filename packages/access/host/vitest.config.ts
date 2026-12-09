import { defineConfig } from "vitest/config"

import { fastAndSlow } from "../../../vitest.shared.ts"

export default defineConfig({
  test: {
    fsModuleCachePath: "node_modules/.vitest-cache",
    // The SSO plugin reads TXT records through node:dns inside its own module; run inline, the SSO test's mock answers.
    server: { deps: { inline: ["@better-auth/sso"] } },
    projects: [...fastAndSlow]
  }
})
