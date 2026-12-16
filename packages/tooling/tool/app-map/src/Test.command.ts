/**
 * `map test`: run a target's Playwright specs behind the target's guard, one worker, a trace of every test, on the
 * system's Chrome, while the target's session lock is held.
 *
 * @packageDocumentation
 */

import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Command from "effect/cli/Command"
import * as Flag from "effect/cli/Flag"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { examplesAt } from "@beep/cli-help/Mount"
import { UnknownValue } from "@beep/schema/Wire"
import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

import { refuseDebugMode } from "./OwnedBrowser.task.ts"
import { makeRawFolder, outsideGit } from "./RawFolder.task.ts"
import { sessionLock } from "./SessionLock.task.ts"
import { checkSpecFolder } from "./SpecCheck.task.ts"
import { readTarget } from "./TargetFile.task.ts"
import { TestRun, TestRunJson, testRunVariable } from "./TestRun.schema.ts"

const { example } = examplesAt("bun run beep map")

const fileOf = Effect.fn("Map.packageFile")(function* (relative: string): Effect.fn.Return<string, string, Path.Path> {
  const paths = yield* Path.Path
  return yield* paths
    .fromFileUrl(new URL(relative, import.meta.url))
    .pipe(Effect.mapError(() => "Could not resolve " + relative))
})

// A spec folder sits in its target's folder. Inside a repository it may only be this package's own.
const specFolder = Effect.fn("Map.specFolder")(function* (input: {
  readonly specs: O.Option<string>
  readonly targetDirectory: string
}): Effect.fn.Return<string, string | PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const folder = paths.resolve(O.getOrElse(input.specs, () => paths.join(input.targetDirectory, "specs")))
  if (!Str.startsWith(folder, input.targetDirectory + paths.sep))
    return yield* Effect.fail("Keep the specs in the target's own folder: " + input.targetDirectory)
  if (!(yield* fs.exists(folder))) return yield* Effect.fail("No spec folder at " + folder)
  const own = yield* fileOf("../targets/")
  if (Str.startsWith(folder, own)) return folder
  yield* outsideGit(folder).pipe(
    Effect.mapError(() => "An outside target's specs live in its folder outside every repository.")
  )
  return folder
})

/**
 * Prepare the guarded run: the lock, the run's folder, the system's Chrome and the import map of the fixture.
 *
 * **Details**
 *
 * `unchecked` runs a configuration that skips the spec check (the attack test's own), so the worker's guard is all
 * that stands between a spec and the server. The command never passes it.
 *
 * @category programs
 */
export const guardedRun = Effect.fn("Map.guardedRun")(function* (input: {
  readonly target: string
  readonly specs: O.Option<string>
  readonly playwright: ReadonlyArray<string>
  readonly interactive: boolean
  readonly unchecked?: { readonly config: string }
}): Effect.fn.Return<
  void,
  string | ReadonlyArray<string> | PlatformError.PlatformError | S.SchemaError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  yield* refuseDebugMode()
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const { target, targetDirectory } = yield* readTarget(input.target)
  const specs = yield* specFolder({ specs: input.specs, targetDirectory })
  if (input.unchecked === undefined) yield* checkSpecFolder(specs)
  const lease = yield* sessionLock({ lock: target.folders.lock, targetDirectory })
  const output = yield* makeRawFolder({ raw: target.folders.raw, targetDirectory })
  const chrome = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
  const fixture = yield* fileOf("./Playwright.fixture.ts")
  const config = input.unchecked === undefined ? yield* fileOf("../playwright.config.ts") : input.unchecked.config
  const cli = yield* fileOf(import.meta.resolve("@playwright/test/cli"))
  const tsconfig = yield* UnknownValue.FromJson.encodeEffect({
    compilerOptions: { paths: { "@beep/app-map/playwright": [fixture] } }
  })
  yield* fs.writeFileString(paths.join(output, "tsconfig.json"), tsconfig)
  const run = yield* S.encodeEffect(TestRunJson)(
    TestRun.make({ target: paths.resolve(input.target), specs, output, chrome })
  )
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const runner = yield* spawner.spawn(
    ChildProcess.make("node", [cli, ...input.playwright, "--config", config], {
      stdin: input.interactive ? "inherit" : "ignore",
      stdout: "inherit",
      stderr: "inherit",
      env: R.singleton(testRunVariable, run),
      extendEnv: true
    })
  )
  // The runner owns the browser it starts: the lock's receipt names it, and is cleared once it has exited.
  yield* lease.registerBrowser(runner.pid)
  const code = yield* runner.exitCode
  yield* Console.error("Traces and results: " + output)
  if (code !== 0) return yield* Effect.fail("Playwright Test ended with status " + code + ". See " + output)
})

/**
 * Run a target's specs under its guard.
 *
 * @category programs
 */
export const testCommand = Command.make(
  "test",
  {
    target: Flag.String("target").pipe(Flag.withDescription("Path to the target JSON file")),
    specs: Flag.String("specs").pipe(
      Flag.withDescription("The folder of specs, inside the target's folder (default: specs beside the target file)"),
      Flag.optional
    ),
    mcp: Flag.Boolean("mcp").pipe(
      Flag.withDescription(
        "Serve Playwright's test MCP server (the planner, generator and healer's tools) on standard input and output, under the same guard"
      ),
      Flag.withDefault(false)
    )
  },
  Effect.fn("Map.testCommand")(function* ({
    target,
    specs,
    mcp
  }): Effect.fn.Return<
    void,
    string | ReadonlyArray<string> | PlatformError.PlatformError | S.SchemaError,
    FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
  > {
    yield* guardedRun({
      target,
      specs,
      playwright: mcp ? ["run-test-mcp-server", "--headless"] : ["test", "--workers", "1", "--trace", "on"],
      interactive: mcp
    })
  }, Effect.scoped)
).pipe(
  Command.withDescription(
    "Run a target's Playwright specs behind its guard: one worker, a trace of every test, the system's Chrome, the target's lock held. Specs import test and expect from @beep/app-map/playwright."
  ),
  example({
    words: "--target packages/tooling/tool/app-map/targets/inventory.json",
    does: "Replays the own app's specs and keeps their traces outside the repository"
  }),
  example({
    words: "--target <target.json> --mcp",
    does: "Serves the test MCP server the planner, generator and healer skills use"
  })
)
