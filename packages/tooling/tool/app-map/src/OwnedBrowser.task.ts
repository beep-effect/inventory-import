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
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { BrowserContext } from "playwright-core"
import { chromium } from "playwright-core"

import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

import { DevToolsActivePort, DriverEndpoint } from "./DriverEndpoint.schema.ts"
import { externalDirectory } from "./RawFolder.task.ts"
import type { SessionLease } from "./SessionLock.task.ts"
import { sessionLock } from "./SessionLock.task.ts"

// literal-case: the process type Chrome DevTools Protocol's SystemInfo domain reports for the browser itself
const isBrowserProcess = S.is(S.Struct({ type: S.Literal("browser") }))

const profileFolder = "profile"

/** Register the browser identity before handing its context to the capture owner.
 * @category programs
 */
export const openOwnedBrowser = Effect.fn("Map.openOwnedBrowser")(function* (input: {
  readonly lock: string
  readonly raw: string
  readonly targetDirectory: string
  readonly lease?: SessionLease
  readonly offline: boolean
  readonly headless?: boolean
  /** Open a debugging port on 127.0.0.1 beside Playwright's pipe, so one driver can attach; read it with `driverEndpoint`. */
  readonly driverEndpoint?: boolean
}): Effect.fn.Return<
  BrowserContext,
  string | ReadonlyArray<string> | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const executablePath = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
  const raw = yield* externalDirectory(input)
  const lease = input.lease ?? (yield* sessionLock(input))
  yield* lease.beforeLaunch
  const context = yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () =>
        chromium.launchPersistentContext(paths.join(raw, profileFolder), {
          // Port 0: Chrome picks a free port on 127.0.0.1 and writes it to the profile's DevToolsActivePort.
          args: input.driverEndpoint === true ? ["--remote-debugging-port=0"] : [],
          headless: input.headless ?? true,
          executablePath,
          artifactsDir: raw,
          tracesDir: raw,
          serviceWorkers: "block",
          offline: input.offline
        }),
      catch: () => "Chrome could not start. Inspect the saved profile and the session lock receipt."
    }),
    (opened) => Effect.promise(() => opened.close())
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

const decodeActivePort = S.decodeUnknownEffect(DevToolsActivePort)

/** Read where a driver attaches to a browser opened with `driverEndpoint`, waiting up to five seconds for Chrome to write it.
 * @category programs
 */
export const driverEndpoint = Effect.fn("Map.driverEndpoint")(function* (
  raw: string
): Effect.fn.Return<DriverEndpoint, string, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const unread = "The recording browser did not publish its debugging port."
  const text = yield* fs.readFileString(paths.join(raw, profileFolder, "DevToolsActivePort")).pipe(
    Effect.retry({ schedule: Schedule.spaced("100 millis"), times: 50 }),
    Effect.mapError(() => unread)
  )
  const [port, path] = A.filter(Str.split(text, "\n"), Str.isNonEmpty)
  const active = yield* decodeActivePort({ port, path }).pipe(Effect.mapError(() => unread))
  const origin = "127.0.0.1:" + String(active.port)
  return DriverEndpoint.make({
    cdpUrl: new URL("http://" + origin),
    webSocketUrl: new URL("ws://" + origin + active.path)
  })
})
