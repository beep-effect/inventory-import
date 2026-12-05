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

import type { BrowserContext } from "playwright-core"
import { chromium } from "playwright-core"

import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

import { makeRawFolder } from "../../src/RawFolder.task.ts"

/** Close the trial browser before releasing its profile directory. */
export const fixtureBrowser = Effect.fn("Fixture.browser")(function* (): Effect.fn.Return<
  { readonly context: BrowserContext; readonly raw: string },
  Error | string | ReadonlyArray<string> | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const raw = yield* Effect.acquireRelease(
    makeRawFolder({ raw: "~/data-home/app-map/fixture", targetDirectory: homedir() }),
    (owned) => fs.remove(owned, { recursive: true }).pipe(Effect.orDie)
  )
  const executablePath = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
  const context = yield* Effect.acquireRelease(
    Effect.tryPromise(() =>
      chromium.launchPersistentContext(paths.join(raw, "profile"), {
        headless: true,
        executablePath,
        artifactsDir: raw,
        tracesDir: raw,
        serviceWorkers: "block"
      })
    ),
    (opened) => Effect.promise(() => opened.close())
  )
  return { context, raw }
})
