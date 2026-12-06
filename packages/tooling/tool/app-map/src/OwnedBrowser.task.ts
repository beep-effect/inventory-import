/**
 * Own a single persistent Chrome context through Playwright's private transport and a per-target session lease.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { BrowserContext, Page } from "playwright-core"
import { chromium } from "playwright-core"

import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

import { nameOfflineContext, nameStartupPage, refuseWorkerSockets, sealBrowser } from "./BrowserGuard.task.ts"
import { externalDirectory } from "./RawFolder.task.ts"
import type { SessionLease } from "./SessionLock.task.ts"
import { sessionLock } from "./SessionLock.task.ts"

// literal-case: the process type Chrome DevTools Protocol's SystemInfo domain reports for the browser itself
const isBrowserProcess = S.is(S.Struct({ type: S.Literal("browser") }))
// literal-case: the target type the DevTools protocol reports for a page
const isPage = S.is(S.Literal("page"))

/**
 * Why a headed owned browser was not launched: no hidden X display was named for it
 *
 * @category constants
 */
export const noHiddenDisplay =
  "A headed owned browser opens only on a hidden X display: set APP_MAP_HIDDEN_DISPLAY to one, such as :97. Only map " +
  "capture's sign-in browser may open on your own screen, with --sign-in-on-screen; it was not launched"

// An X display name, such as :97 or :97.0.
const isXDisplay = S.is(S.String.check(S.isPattern(/^:\d+(?:\.\d+)?$/)))

/**
 * The environment and flags Chrome launches with, so the owned browser never reaches the person's own screen
 *
 * **Details**
 *
 * A headless launch inherits neither `WAYLAND_DISPLAY` nor `DISPLAY` and runs on Chrome's headless platform. A headed
 * launch runs on X11, on the hidden display `hiddenDisplay` names, with no `WAYLAND_DISPLAY`, and is refused with
 * `noHiddenDisplay` when none is named. The one exception is `onScreen`, which only `map capture`'s sign-in browser
 * passes, and only when the person asked for it with `--sign-in-on-screen`: that headed launch opens on their own
 * display, as their session names it, so they can sign in themselves.
 *
 * @category programs
 */
export const launchDisplay = (input: {
  readonly headless: boolean
  readonly onScreen: boolean
  readonly hiddenDisplay: O.Option<string>
  readonly env: Readonly<Record<string, string | undefined>>
}): Effect.Effect<
  { readonly env: Readonly<Record<string, string | undefined>>; readonly args: ReadonlyArray<string> },
  string
> => {
  const env = R.remove(R.remove(input.env, "WAYLAND_DISPLAY"), "DISPLAY")
  if (input.headless) return Effect.succeed({ env, args: ["--ozone-platform=headless"] })
  if (input.onScreen) return Effect.succeed({ env: input.env, args: [] })
  const display = O.filter(input.hiddenDisplay, isXDisplay)
  return O.isNone(display)
    ? Effect.fail(noHiddenDisplay)
    : Effect.succeed({ env: { ...env, DISPLAY: display.value }, args: ["--ozone-platform=x11"] })
}

/**
 * The launch settings of an owned browser, read from this process's environment (`launchDisplay`)
 *
 * **Details**
 *
 * `withVerifiedSession` runs it for the recording browser before the sign-in browser opens, so a run that could not
 * open its recording browser on the hidden display stops before the person signs in.
 *
 * @category programs
 */
export const launchSettings = Effect.fn("Map.launchSettings")(function* (input: {
  readonly headless: boolean
  readonly onScreen: boolean
}): Effect.fn.Return<
  { readonly env: Readonly<Record<string, string | undefined>>; readonly args: ReadonlyArray<string> },
  string
> {
  const hiddenDisplay = yield* Config.option(Config.String("APP_MAP_HIDDEN_DISPLAY")).pipe(
    Effect.mapError(() => "Could not read the hidden display setting")
  )
  return yield* launchDisplay({ ...input, hiddenDisplay, env: process.env })
})

// Make the startup page's socket and peer-connection constructors refusals in every realm it has: the page's own world
// and every other world of its frame, Playwright's among them. The guard checks each of them when it seals the browser.
const refuseEveryRealm = Effect.fnUntraced(function* ({
  context,
  page
}: {
  readonly context: BrowserContext
  readonly page: Page
}): Effect.fn.Return<void, string> {
  const session = yield* Effect.tryPromise({
    try: () => context.newCDPSession(page),
    catch: () => "Could not reach the startup page's realms."
  })
  let realms: ReadonlyArray<number> = []
  session.on("Runtime.executionContextCreated", (event) => {
    realms = A.append(realms, event.context.id)
  })
  const refused = "Could not refuse the startup page's sockets."
  yield* Effect.gen(function* () {
    // Chrome reports every realm the page has before it answers `Runtime.enable`.
    yield* Effect.tryPromise({ try: () => session.send("Runtime.enable"), catch: () => refused })
    yield* Effect.forEach(
      realms,
      (contextId) =>
        Effect.tryPromise({
          try: () => session.send("Runtime.evaluate", { expression: refuseWorkerSockets, contextId }),
          catch: () => refused
        }).pipe(
          Effect.flatMap((result) => (result.exceptionDetails === undefined ? Effect.void : Effect.fail(refused)))
        ),
      { discard: true, concurrency: 1 }
    )
    yield* Effect.tryPromise({ try: () => session.send("Runtime.disable"), catch: () => refused })
  }).pipe(Effect.ensuring(Effect.promise(() => session.detach().catch(() => undefined))))
})

/**
 * Name a persistent context just launched offline to the guard: its blank startup page's sockets and peer connections
 * become refusals in every realm, the page is named by target id, and the context is named offline
 *
 * **Details**
 *
 * `openOwnedBrowser` calls this before it seals the browser. A test of the guard's own install checks may call it on
 * a context it launched itself, to reach the browser before it is sealed.
 *
 * @category programs
 */
export const nameLaunchedOffline = Effect.fn("Map.nameLaunchedOffline")(function* (
  context: BrowserContext
): Effect.fn.Return<void, string> {
  const browser = context.browser()
  if (browser === null) return yield* Effect.fail("Could not identify the owned browser.")
  const session = yield* Effect.tryPromise({
    try: () => browser.newBrowserCDPSession(),
    catch: () => "Could not reach the owned browser."
  })
  const { targetInfos } = yield* Effect.tryPromise({
    try: () => session.send("Target.getTargets"),
    catch: () => "Could not list the owned browser's pages."
  }).pipe(Effect.ensuring(Effect.promise(() => session.detach().catch(() => undefined))))
  const blank = A.filter(targetInfos, (target) => isPage(target.type) && target.url === "about:blank")
  const pages = context.pages()
  if (
    blank.length === 1 &&
    A.isReadonlyArrayNonEmpty(blank) &&
    pages.length === 1 &&
    A.isReadonlyArrayNonEmpty(pages)
  ) {
    yield* refuseEveryRealm({ context, page: A.headNonEmpty(pages) })
    const startup = A.headNonEmpty(blank)
    nameStartupPage({
      context,
      targetId: startup.targetId,
      ...(startup.browserContextId === undefined ? {} : { browserContextId: startup.browserContextId })
    })
  }
  nameOfflineContext(context)
})

/**
 * Launch the owned browser and register its identity before handing its context to the capture owner
 *
 * **Details**
 *
 * Launched offline, the browser is sealed before the context is handed out: its startup page's sockets and peer
 * connections are refused in every realm, the page and the context are named to the guard, and the guard holds every
 * request of every target with no judge yet (`sealBrowser`), so nothing any context, page or worker of the browser
 * does is sent until the owner installs its guard.
 *
 * The browser launches headless, or headed only on the hidden X display `APP_MAP_HIDDEN_DISPLAY` names
 * (`launchDisplay`), and is refused before launch when none is named. `onScreen` puts a headed launch on the person's
 * own display instead; only `map capture`'s sign-in browser passes it, when the person asked for it.
 *
 * @category programs
 */
export const openOwnedBrowser = Effect.fn("Map.openOwnedBrowser")(function* (input: {
  readonly lock: string
  readonly raw: string
  readonly targetDirectory: string
  readonly lease?: SessionLease
  readonly offline: boolean
  readonly headless?: boolean
  readonly onScreen?: boolean
}): Effect.fn.Return<
  BrowserContext,
  string | ReadonlyArray<string> | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const executablePath = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
  const raw = yield* externalDirectory(input)
  const display = yield* launchSettings({ headless: input.headless ?? true, onScreen: input.onScreen ?? false })
  const lease = input.lease ?? (yield* sessionLock(input))
  yield* lease.beforeLaunch
  const context = yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () =>
        chromium.launchPersistentContext(paths.join(raw, "profile"), {
          headless: input.headless ?? true,
          executablePath,
          env: display.env,
          args: [...display.args],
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
      { discard: true, concurrency: 1 }
    )
  if (input.offline) yield* nameLaunchedOffline(context)
  const browser = context.browser()
  if (browser === null) return yield* Effect.fail("Could not identify the owned browser.")
  const session = yield* Effect.promise(() => browser.newBrowserCDPSession())
  const info = yield* Effect.promise(() => session.send("SystemInfo.getProcessInfo"))
  yield* Effect.promise(() => session.detach())
  const chrome = A.findFirst(info.processInfo, (entry) => isBrowserProcess(entry))
  if (O.isNone(chrome)) return yield* Effect.fail("Could not identify the owned browser.")
  yield* lease.registerBrowser(chrome.value.id)
  if (input.offline) yield* sealBrowser(context)
  return context
})
