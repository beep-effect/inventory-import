/**
 * Builds the browser fixture, checks the result Chromium reports and removes its temporary files.
 *
 * @packageDocumentation
 */

import * as Config from "effect/Config"
import * as Console from "effect/Console"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import * as CliError from "effect/cli/CliError"
import * as Command from "effect/cli/Command"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

const chromiumFlags = [
  "--headless",
  "--no-sandbox",
  "--allow-file-access-from-files",
  "--disable-gpu",
  "--no-first-run",
  "--no-default-browser-check",
  "--disable-background-networking",
  "--enable-logging=stderr",
  "--virtual-time-budget=5000",
  "--dump-dom"
]

const testBrowser = Effect.fn("InventoryUI.testBrowser")(function* (): Effect.fn.Return<
  void,
  CliError.UserError | Config.ConfigError | PlatformError.PlatformError | PlatformError.BadArgument,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const path = yield* Path.Path
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner
  const work = yield* fs.makeTempDirectoryScoped()
  const site = path.join(work, "site")
  const build = ChildProcess.make(
    "bun",
    ["x", "--no-install", "vite", "build", "test/browser", "--logLevel", "error", "--base", "./", "--outDir", site],
    { stdout: "inherit", stderr: "inherit" }
  )
  const buildCode = yield* spawner.exitCode(build)
  if (buildCode !== 0) {
    return yield* CliError.UserError.make({
      cause: buildCode,
      userMessage: "Vite could not build the browser fixture."
    })
  }

  const chrome = yield* Config.String("CHROME_PATH").pipe(Config.withDefault("chromium"))
  const url = yield* path.toFileUrl(path.join(site, "index.html"))
  const browser = yield* spawner.spawn(
    ChildProcess.make(
      Str.isEmpty(chrome) ? "chromium" : chrome,
      [...chromiumFlags, `--user-data-dir=${path.join(work, "profile")}`, url.href],
      {
        env: { XDG_CONFIG_HOME: path.join(work, "config"), XDG_CACHE_HOME: path.join(work, "cache") },
        extendEnv: true
      }
    )
  )
  const [code, dom, log] = yield* Effect.all(
    [
      browser.exitCode,
      browser.stdout.pipe(
        Stream.decodeText(),
        Stream.runFold(
          () => "",
          (text, chunk) => text + chunk
        )
      ),
      browser.stderr.pipe(
        Stream.decodeText(),
        Stream.runFold(
          () => "",
          (text, chunk) => text + chunk
        )
      )
    ],
    { concurrency: 3 }
  ).pipe(
    Effect.timeoutOrElse({
      duration: Duration.seconds(30),
      orElse: () =>
        Effect.fail(CliError.UserError.make({ cause: chrome, userMessage: "Chromium timed out after 30 seconds." }))
    })
  )
  if (code !== 0 || !Str.includes('data-result="passed"')(dom)) {
    yield* Console.error(dom, log)
    return yield* CliError.UserError.make({
      cause: code,
      userMessage: "The UI browser fixture failed. See Chromium's output above."
    })
  }
  yield* Console.log(
    "Picker lifecycle, Stepper reconciliation, TableSearch shortcuts and review skeleton widths passed"
  )
}, Effect.scoped)

/** Runs the UI browser fixture in Chromium. */
export const testBrowserCommand = Command.make("test-browser", {}, testBrowser).pipe(
  Command.withDescription("Run the picker, stepper, table search and review skeleton browser tests")
)
