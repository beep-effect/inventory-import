import { fileURLToPath } from "node:url"

import { configDefaults, defineConfig } from "vitest/config"

import { limits, sharedModules, slowLimits } from "../../vitest.shared.ts"

// Unit tests run in Node, without the Cloudflare plugin: they cover the domain and
// services through their Effect interfaces. The running app is checked in workerd by `bun run dev`.
// Four projects. "fast" (`test`) and "fresh" (`test:second`) are what the loop check runs (`bun run check`), and CI gives
// each a runner. The files of "fast" share the modules a worker has loaded. "fresh" holds the tests of the page, which
// need modules nobody has used, since a page keeps its state in them. The test named SharedModules refuses a test of
// the page put anywhere else. "slow" holds the files
// named `*.slow.test.ts`, the app's and its CLI's: tests that start workerd, sign in or use a real database; turbo
// replays them until the app or a package it imports changes. "live" holds the files named `*.live.test.ts`: a test that
// calls a real service on the network, whose answer no file of the repository decides, so turbo never replays it
// (`test:live`). `bun run check:full` and `bun run test:all` run them all.
const slow = ["test/**/*.slow.test.ts", "cli/test/**/*.slow.test.ts"]
const live = ["test/**/*.live.test.ts"]
const fresh = ["test/web/**/*.test.ts", "test/doc-examples/web/**/*.test.ts"]

export default defineConfig({
  // The app's own address of its web code, as vite.config.ts has it.
  resolve: { alias: { "@": fileURLToPath(new URL("./src/web", import.meta.url)) } },
  test: {
    environment: "node",
    // Keep the app's lockfile cache separate from the repository-level test cache.
    fsModuleCachePath: "node_modules/.vitest-cache",
    projects: [
      {
        extends: true,
        test: {
          name: "fast",
          include: ["test/**/*.test.ts", "cli/test/**/*.test.ts"],
          exclude: [...configDefaults.exclude, ...slow, ...live, ...fresh],
          ...sharedModules,
          ...limits
        }
      },
      // A module cache of its own, for the reason given at "live": turbo starts `test` and `test:second` side by side.
      {
        extends: true,
        test: {
          name: "fresh",
          include: fresh,
          exclude: [...configDefaults.exclude, ...slow, ...live],
          ...limits,
          fsModuleCachePath: "node_modules/.vitest-cache/fresh"
        }
      },
      // The slow tests' own limits: sign-in hashes passwords, a busy machine slows workerd down, and a save of
      // 50,000 rows took 34 s on two cores.
      { extends: true, test: { name: "slow", include: slow, ...slowLimits } },
      // The slow limits, with a module cache of its own: turbo starts `test:slow` and `test:live` side by side, and
      // each would otherwise empty the other's cache.
      {
        extends: true,
        test: { name: "live", include: live, ...slowLimits, fsModuleCachePath: "node_modules/.vitest-cache/live" }
      }
    ]
  }
})
