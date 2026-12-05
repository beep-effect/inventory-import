/**
 * Own a single persistent Chrome context through Playwright's private transport and a per-target session lease.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { BrowserContext } from "playwright-core"
import { chromium } from "playwright-core"

import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

import { externalDirectory } from "./RawFolder.task.ts"
import { sessionLock } from "./SessionLock.task.ts"

// literal-case: the process type Chrome DevTools Protocol's SystemInfo domain reports for the browser itself
const isBrowserProcess = S.is(S.Struct({ type: S.Literal("browser") }))

/** Register the browser identity before handing its context to the capture owner.
 * @category programs
 */
export const openOwnedBrowser = Effect.fn("Map.openOwnedBrowser")(function* (input: {
  readonly lock: string
  readonly raw: string
  readonly targetDirectory: string
  readonly offline: boolean
  readonly headless?: boolean
}): Effect.fn.Return<
  BrowserContext,
  string | ReadonlyArray<string> | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const executablePath = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
  const raw = yield* externalDirectory(input)
  const lease = yield* sessionLock(input)
  const context = yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () =>
        chromium.launchPersistentContext(paths.join(raw, "profile"), {
          headless: input.headless ?? true,
          executablePath,
          artifactsDir: raw,
          tracesDir: raw,
          serviceWorkers: "block",
          offline: input.offline
        }),
      catch: () => "Chrome could not start. Inspect the saved profile and the session lock receipt."
    }),
    // A close that hangs would hold every caller's scope open; the lease's watchdog still owns the process.
    (opened) =>
      Effect.promise(() => opened.close()).pipe(
        Effect.interruptible,
        Effect.timeoutOrElse({
          duration: "20 seconds",
          orElse: () => Effect.fail("Chrome did not close within 20 seconds.")
        }),
        Effect.ignore({ log: "Warn", message: "The owned browser did not close" })
      )
  )
  const browser = context.browser()
  if (browser === null) return yield* Effect.fail("Could not identify the owned browser.")
  const session = yield* Effect.promise(() => browser.newBrowserCDPSession())
  const info = yield* Effect.promise(() => session.send("SystemInfo.getProcessInfo"))
  yield* Effect.promise(() => session.detach())
  const chrome = A.findFirst(info.processInfo, (entry) => isBrowserProcess(entry))
  if (O.isNone(chrome)) return yield* Effect.fail("Could not identify the owned browser.")
  yield* lease.registerBrowser(chrome.value.id)
  return context
})
