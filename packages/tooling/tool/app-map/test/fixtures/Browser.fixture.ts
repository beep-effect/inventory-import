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

import { openOwnedBrowser } from "../../src/OwnedBrowser.task.ts"
import { makeRawFolder } from "../../src/RawFolder.task.ts"

/** Close the trial browser before releasing its profile directory. */
export const fixtureBrowser = Effect.fn("Fixture.browser")(function* (options?: {
  readonly driverEndpoint?: boolean
}): Effect.fn.Return<
  { readonly context: BrowserContext; readonly raw: string },
  string | ReadonlyArray<string> | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const raw = yield* Effect.acquireRelease(
    makeRawFolder({ raw: "~/data-home/app-map/fixture", targetDirectory: homedir() }),
    (owned) => fs.remove(owned, { recursive: true }).pipe(Effect.orDie)
  )
  const context = yield* openOwnedBrowser({
    lock: paths.join(raw, "session.lock"),
    raw,
    targetDirectory: homedir(),
    offline: false,
    ...(options?.driverEndpoint === undefined ? {} : { driverEndpoint: options.driverEndpoint })
  })
  return { context, raw }
})
