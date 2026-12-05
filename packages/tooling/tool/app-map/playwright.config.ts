/**
 * Playwright Test's configuration for `bun run beep map test`: one worker, a trace of every test, the system's
 * Chrome, service workers blocked, and the run's folder outside every repository. It refuses a spec the spec check
 * refuses (`SpecCheck.rules.ts`) before any spec is loaded. It reads the run from the
 * `APP_MAP_TEST_RUN` variable that `map test` sets, so it is never run on its own.
 *
 * @packageDocumentation
 */

import * as NodeFileSystem from "@effect/platform-node-shared/NodeFileSystem"
import * as NodePath from "@effect/platform-node-shared/NodePath"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"

import { defineConfig } from "@playwright/test"

import { checkSpecFolder } from "./src/SpecCheck.task.ts"
import { TestRunJson, testRunVariable } from "./src/TestRun.schema.ts"

const run = Effect.runSync(
  Config.String(testRunVariable).pipe(
    Effect.flatMap(S.decodeEffect(TestRunJson)),
    Effect.mapError(() => "Run specs with `bun run beep map test --target <file>`, which sets " + testRunVariable)
  )
)

// The runner and every worker load this file before any spec, so a spec written after `map test` started (by the
// test MCP server's generator) is checked before it is loaded too.
await Effect.runPromise(
  checkSpecFolder(run.specs).pipe(
    Effect.mapError((cause) => (typeof cause === "string" ? cause : "Could not read the spec folder " + run.specs)),
    Effect.provide(Layer.mergeAll(NodeFileSystem.layer, NodePath.layer))
  )
)

export default defineConfig({
  testDir: run.specs,
  testMatch: "**/*.spec.ts",
  outputDir: run.output + "/results",
  tsconfig: run.output + "/tsconfig.json",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: true,
  reporter: [["list"], ["json", { outputFile: run.output + "/report.json" }]],
  use: {
    browserName: "chromium",
    headless: true,
    trace: "on",
    serviceWorkers: "block",
    launchOptions: { executablePath: run.chrome }
  }
})
