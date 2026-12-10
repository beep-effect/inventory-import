/**
 * Playwright Test's configuration for `bun run beep map test`, as the runner and each worker load it: the spec check
 * first, then, in a worker, the guard, and only then the configuration Playwright reads.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import type * as FileSystem from "effect/FileSystem"
import type * as Path from "effect/Path"
import * as S from "effect/Schema"

import type { PlaywrightTestConfig } from "@playwright/test"
import { defineConfig, chromium as runnerChromium } from "@playwright/test"
import { chromium } from "playwright-core"

import { guardTestProcess } from "./GuardLock.task.ts"
import { checkSpecFolder } from "./SpecCheck.task.ts"
import { readTarget } from "./TargetFile.task.ts"
import { TestRunJson, testRunVariable } from "./TestRun.schema.ts"

/**
 * The configuration of a guarded run, read from the run `map test` sets in `APP_MAP_TEST_RUN`
 *
 * **Details**
 *
 * The order, in the runner, its loader and every worker: the run is read; the spec folder is checked
 * (`checkSpecFolder`), so a spec written after `map test` started is checked before it is loaded too; then the
 * process is guarded (`guardTestProcess`: Node's network refused, the Playwright client locked, every context
 * guarded). Each of them loads this configuration before it evaluates a spec module, so every spec module is
 * evaluated after the lock. One worker, a trace of every test, the system's Chrome, service
 * workers blocked, and the run's folder outside every repository.
 *
 * **Gotchas**
 *
 * `checkSpecs: false` is for the attack test alone, which runs specs the check would refuse to prove the lock holds
 * without it; `map test` always checks.
 *
 * @category programs
 */
export const testConfig = Effect.fn("Map.testConfig")(function* (input: {
  readonly checkSpecs: boolean
}): Effect.fn.Return<
  PlaywrightTestConfig,
  string | ReadonlyArray<string> | S.SchemaError,
  FileSystem.FileSystem | Path.Path
> {
  const encoded = yield* Config.String(testRunVariable).pipe(
    Effect.mapError(() => "Run specs with `bun run beep map test --target <file>`, which sets " + testRunVariable)
  )
  const run = yield* S.decodeEffect(TestRunJson)(encoded)
  if (input.checkSpecs)
    yield* checkSpecFolder(run.specs).pipe(
      Effect.mapError((cause) => (typeof cause === "string" ? cause : "Could not read the spec folder " + run.specs))
    )
  const { target } = yield* readTarget(run.target).pipe(
    Effect.mapError((cause) => (typeof cause === "string" ? cause : "Could not read the target file"))
  )
  // The runner's own copy of Playwright is guarded with this one: were their versions to differ, it would be another.
  yield* guardTestProcess({ clients: [chromium, runnerChromium], target })
  return defineConfig({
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
})
