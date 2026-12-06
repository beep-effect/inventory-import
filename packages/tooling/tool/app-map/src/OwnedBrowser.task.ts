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

import { nameOfflineContext, nameStartupPage, refuseWorkerSockets } from "./BrowserGuard.task.ts"
import { externalDirectory } from "./RawFolder.task.ts"
import type { SessionLease } from "./SessionLock.task.ts"
import { sessionLock } from "./SessionLock.task.ts"

// literal-case: the process type Chrome DevTools Protocol's SystemInfo domain reports for the browser itself
const isBrowserProcess = S.is(S.Struct({ type: S.Literal("browser") }))
// literal-case: the target type the DevTools protocol reports for a page
const isPage = S.is(S.Literal("page"))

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
    (opened) => Effect.promise(() => opened.close())
  )
  // The blank page a persistent context opens with has run nothing. Launched offline, its sockets and peer connections
  // are refused at once and it is named to the guard, which replaces it (a headed Chrome quits when its last window
  // closes); launched online, it is closed, and the guard will not install on that browser.
  if (!input.offline)
    yield* Effect.forEach(
      A.filter(context.pages(), (page) => page.url() === "about:blank"),
      (page) =>
        Effect.tryPromise({
          try: () => page.close(),
          catch: () => "Could not close the browser's blank startup page."
        }),
      { discard: true }
    )
  const browser = context.browser()
  if (browser === null) return yield* Effect.fail("Could not identify the owned browser.")
  const session = yield* Effect.promise(() => browser.newBrowserCDPSession())
  const info = yield* Effect.promise(() => session.send("SystemInfo.getProcessInfo"))
  if (input.offline) {
    const { targetInfos } = yield* Effect.promise(() => session.send("Target.getTargets"))
    const blank = A.filter(targetInfos, (target) => isPage(target.type) && target.url === "about:blank")
    const pages = context.pages()
    if (
      blank.length === 1 &&
      A.isReadonlyArrayNonEmpty(blank) &&
      pages.length === 1 &&
      A.isReadonlyArrayNonEmpty(pages)
    ) {
      yield* Effect.tryPromise({
        try: () => A.headNonEmpty(pages).evaluate(refuseWorkerSockets),
        catch: () => "Could not refuse the startup page's sockets."
      })
      nameStartupPage({ context, targetId: A.headNonEmpty(blank).targetId })
    }
    nameOfflineContext(context)
  }
  yield* Effect.promise(() => session.detach())
  const chrome = A.findFirst(info.processInfo, (entry) => isBrowserProcess(entry))
  if (O.isNone(chrome)) return yield* Effect.fail("Could not identify the owned browser.")
  yield* lease.registerBrowser(chrome.value.id)
  return context
})
