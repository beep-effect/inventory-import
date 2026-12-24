/**
 * Run a local browser trial with its temporary profile and artifacts in one private external directory.
 *
 * @packageDocumentation
 */

import { homedir } from "node:os"

import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import type * as Scope from "effect/Scope"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { BrowserContext } from "playwright-core"
import { chromium } from "playwright-core"

import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

import { launchSettings, nameLaunchedOffline, openOwnedBrowser } from "../../src/OwnedBrowser.task.ts"
import { makeRawFolder } from "../../src/RawFolder.task.ts"

// A raw folder of the fixture's own under the home directory, removed when the test's scope closes.
const fixtureRawFolder = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  return yield* Effect.acquireRelease(
    makeRawFolder({ raw: "~/data-home/app-map/fixture", targetDirectory: homedir() }),
    (owned) => fs.remove(owned, { recursive: true }).pipe(Effect.orDie)
  )
})

/** Close the trial browser before releasing its profile directory. */
export const fixtureBrowser = Effect.fn("Fixture.browser")(function* (
  options: {
    readonly offline?: boolean
    readonly driverEndpoint?: boolean
    readonly ownerTransport?: boolean
    readonly probeHost?: boolean
  } = {}
): Effect.fn.Return<
  { readonly context: BrowserContext; readonly raw: string },
  string | ReadonlyArray<string> | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
> {
  const paths = yield* Path.Path
  const raw = yield* fixtureRawFolder
  const display = options.probeHost === true ? yield* launchSettings({ headless: true, onScreen: false }) : undefined
  const context = yield* openOwnedBrowser({
    ...(display === undefined
      ? {}
      : {
          display: { env: display.env, args: [...display.args, "--host-resolver-rules=MAP transport.test 127.0.0.1"] }
        }),
    lock: paths.join(raw, "session.lock"),
    raw,
    targetDirectory: homedir(),
    ownerTransport: options.ownerTransport === true,
    offline: options.offline ?? false,
    ...(options.driverEndpoint === undefined ? {} : { driverEndpoint: options.driverEndpoint })
  })
  return { context, raw }
})

/**
 * A persistent context launched offline and named to the guard as `openOwnedBrowser` names it, but not sealed: the
 * guard does not hold it yet. Only for the cases of the guard's own install checks, which reach the browser between
 * its launch and the guard's install.
 */
export const unsealedBrowser = Effect.fn("Fixture.unsealedBrowser")(function* (): Effect.fn.Return<
  { readonly context: BrowserContext; readonly raw: string },
  string | ReadonlyArray<string> | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const raw = yield* fixtureRawFolder
  const executablePath = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
  const context = yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () =>
        chromium.launchPersistentContext(paths.join(raw, "profile"), {
          headless: true,
          executablePath,
          serviceWorkers: "block",
          offline: true
        }),
      catch: () => "Chrome could not start"
    }),
    (opened) => Effect.promise(() => opened.close())
  )
  yield* nameLaunchedOffline(context)
  return { context, raw }
})
