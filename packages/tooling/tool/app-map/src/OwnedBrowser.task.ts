/**
 * Own a single persistent Chrome context through Playwright's private transport and a per-target session lease.
 *
 * @packageDocumentation
 */

import * as Net from "node:net"

import * as A from "effect/Array"
import * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { BrowserContext, CDPSession, Page } from "playwright-core"
import { chromium } from "playwright-core"

import { findSystemChrome } from "@beep/system-chrome/SystemChrome"

import { nameOfflineContext, nameStartupPage, refuseWorkerSockets, sealBrowser } from "./BrowserGuard.task.ts"
import { DisplayServer } from "./DisplayServer.service.ts"
import { DevToolsActivePort, DriverEndpoint } from "./DriverEndpoint.schema.ts"
import type { XDisplay } from "./HiddenDisplay.schema.ts"
import { DisplayOwner, VirtualXServer, XDisplayFromName } from "./HiddenDisplay.schema.ts"
import { externalDirectory } from "./RawFolder.task.ts"
import type { SessionLease } from "./SessionLock.task.ts"
import { sessionLock } from "./SessionLock.task.ts"

// literal-case: the process type Chrome DevTools Protocol's SystemInfo domain reports for the browser itself
const isBrowserProcess = S.is(S.Struct({ type: S.Literal("browser") }))
// literal-case: the target type the DevTools protocol reports for a page
const isPage = S.is(S.Literal("page"))

const profileFolder = "profile"

/**
 * Copy the browser profile an earlier run of the same target left into a new run's folder, so the new run starts from
 * the session that run signed in to. The earlier run is named by its folder beside the new one; Chrome's lock files
 * and its debugging port file are left behind.
 *
 * @category programs
 */
export const resumeProfile = Effect.fn("Map.resumeProfile")(function* (input: {
  /** The earlier run's folder name, such as `run-AbC123`. */
  readonly run: string
  /** The new run's folder. */
  readonly directory: string
}): Effect.fn.Return<void, string | PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> {
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  if (!/^run-[A-Za-z0-9]+$/u.test(input.run))
    return yield* Effect.fail("Name an earlier run of this target by its folder, such as run-AbC123.")
  const source = paths.join(paths.dirname(input.directory), input.run, profileFolder)
  if (!(yield* fs.exists(source))) return yield* Effect.fail("That run left no browser profile to resume.")
  const copy = paths.join(input.directory, profileFolder)
  yield* fs.copy(source, copy)
  yield* Effect.forEach(
    ["SingletonLock", "SingletonSocket", "SingletonCookie", "DevToolsActivePort"],
    (name) => fs.remove(paths.join(copy, name), { force: true }),
    { concurrency: 1, discard: true }
  )
})

/**
 * Why a headed owned browser was not launched: no hidden X display was named for it
 *
 * @category constants
 */
export const noHiddenDisplay =
  "A headed owned browser opens only on a hidden X display: set APP_MAP_HIDDEN_DISPLAY to one, such as :97. Only map " +
  "capture's sign-in browser may open on your own screen, with --sign-in-on-screen; it was not launched"

/**
 * Why a headed owned browser was not launched on the display `APP_MAP_HIDDEN_DISPLAY` names: that display could not be
 * proven hidden
 *
 * @category formatting
 */
export const notHiddenDisplay = ({ value, reason }: { readonly value: string; readonly reason: string }): string =>
  "APP_MAP_HIDDEN_DISPLAY is " +
  value +
  ", which is not a hidden display: " +
  reason +
  ". A headed owned browser opens only on a display that Xvfb or Xvnc serves, such as the agent display service's " +
  ":97; it was not launched"

const decodeDisplay = S.decodeOption(XDisplayFromName)
const isVirtualServer = S.is(VirtualXServer)
// The display number of the session's own DISPLAY, whatever host or screen it names.
const sessionDisplay = /:(\d{1,5})(?:\.\d{1,3})?$/

// Prove the named display is a hidden server, or say why it is not. Nothing here connects to it or opens a window, and
// whatever it cannot decide is refused.
const proveHidden = Effect.fnUntraced(function* (input: {
  readonly display: XDisplay
  readonly env: R.ReadonlyRecord<string, string | undefined>
}): Effect.fn.Return<void, string, DisplayServer> {
  const { display, env } = input
  const refuse = (reason: string) => Effect.fail(notHiddenDisplay({ value: display.name, reason }))
  const session = sessionRefusal({ display, env })
  if (O.isSome(session)) return yield* refuse(session.value)
  const owner = yield* (yield* DisplayServer).owner(display)
  const served = ownerRefusal({ display, owner })
  if (O.isSome(served)) return yield* refuse(served.value)
})

// Why a display is refused before its server is read: it is :0 or :1, or the session's own DISPLAY.
const sessionRefusal = (input: {
  readonly display: XDisplay
  readonly env: R.ReadonlyRecord<string, string | undefined>
}): O.Option<string> => {
  const { display, env } = input
  if (display.number <= 1) return O.some("displays :0 and :1 are the ones a desktop session takes first")
  const own = O.flatMap(O.fromUndefinedOr(env.DISPLAY), (name) => O.fromNullOr(sessionDisplay.exec(name)))
  return O.exists(own, (found) => Number.parseInt(found[1] ?? "", 10) === display.number)
    ? O.some("it is this session's own display (DISPLAY is " + env.DISPLAY + ")")
    : O.none()
}

// Why the server that holds a display's lock does not prove it hidden: none does, it is not Xvfb or Xvnc, or it was
// started for another display.
const ownerRefusal = (input: { readonly display: XDisplay; readonly owner: DisplayOwner }): O.Option<string> => {
  const { display, owner } = input
  if (DisplayOwner.guards.Absent(owner)) return O.some(owner.reason)
  if (!isVirtualServer(owner.program))
    return O.some("its server is " + owner.program + ", not Xvfb or Xvnc, so it may draw on a screen")
  if (!A.contains(owner.arguments, ":" + display.number))
    return O.some("the " + owner.program + " that holds its lock was not started for :" + display.number)
  return O.none()
}

/**
 * The environment and flags Chrome launches with, so the owned browser never reaches the person's own screen
 *
 * **Details**
 *
 * A headless launch inherits neither `WAYLAND_DISPLAY` nor `DISPLAY` and runs on Chrome's headless platform. A headed
 * launch runs on X11, on the hidden display `hiddenDisplay` names, with no `WAYLAND_DISPLAY`, and is refused with
 * `noHiddenDisplay` when none is named or the name is not a local X display. The named display must also be proven
 * hidden, or the launch is refused with `notHiddenDisplay` and the reason: it is not `:0` or `:1`, not the session's
 * own `DISPLAY`, and `DisplayServer` finds an Xvfb or Xvnc started for that display holding its lock file and socket.
 * Xwayland, a desktop's Xorg, and a display nothing serves are refused. The one exception is `onScreen`, which only
 * `map capture`'s sign-in browser passes, and only when the person asked for it with `--sign-in-on-screen`: that headed
 * launch opens on their own display, as their session names it, so they can sign in themselves.
 *
 * @category programs
 */
export const launchDisplay = Effect.fn("Map.launchDisplay")(function* (input: {
  readonly headless: boolean
  readonly onScreen: boolean
  readonly hiddenDisplay: O.Option<string>
  readonly env: R.ReadonlyRecord<string, string | undefined>
}): Effect.fn.Return<
  { readonly env: R.ReadonlyRecord<string, string | undefined>; readonly args: ReadonlyArray<string> },
  string,
  DisplayServer
> {
  const env = R.remove(R.remove(input.env, "WAYLAND_DISPLAY"), "DISPLAY")
  if (input.headless) return { env, args: ["--ozone-platform=headless"] }
  if (input.onScreen) return { env: input.env, args: [] }
  const display = O.flatMap(input.hiddenDisplay, decodeDisplay)
  if (O.isNone(display)) return yield* Effect.fail(noHiddenDisplay)
  yield* proveHidden({ display: display.value, env: input.env })
  return { env: R.set(env, "DISPLAY", display.value.name), args: ["--ozone-platform=x11"] }
})

/**
 * The launch settings of an owned browser, read from this process's environment (`launchDisplay`)
 *
 * **Details**
 *
 * `withVerifiedSession` runs it for the recording browser before the sign-in browser opens, so a run that could not
 * open its recording browser on the hidden display stops before the person signs in. The display is proven hidden by
 * this machine's lock files and process table (`DisplayServer.make`).
 *
 * @category programs
 */
export const launchSettings = Effect.fn("Map.launchSettings")(function* (input: {
  readonly headless: boolean
  readonly onScreen: boolean
}): Effect.fn.Return<
  { readonly env: R.ReadonlyRecord<string, string | undefined>; readonly args: ReadonlyArray<string> },
  string,
  FileSystem.FileSystem
> {
  const hiddenDisplay = yield* Config.option(Config.String("APP_MAP_HIDDEN_DISPLAY")).pipe(
    Effect.mapError(() => "Could not read the hidden display setting")
  )
  return yield* launchDisplay({ ...input, hiddenDisplay, env: process.env }).pipe(
    Effect.provideServiceEffect(DisplayServer, DisplayServer.make)
  )
})

/**
 * The display variables of this process that {@link pinDisplay} sets: which X display, which Wayland display, and which
 * kind of session a browser started with this process's environment opens on
 *
 * @category constants
 */
export const displayVariables: ReadonlyArray<string> = ["DISPLAY", "WAYLAND_DISPLAY", "XDG_SESSION_TYPE"]

/**
 * The environment Playwright's inspector opens with: the proven hidden display, unless the person asked for their own
 * screen
 *
 * **Details**
 *
 * `page.pause()` on a headed context opens the inspector, a second browser Playwright launches with this process's own
 * environment, not the owned browser's launch options. So the inspector gets what a headed owned browser gets
 * (`launchDisplay`: the hidden display `hiddenDisplay` names, proven hidden, with no `WAYLAND_DISPLAY`), and
 * `XDG_SESSION_TYPE=x11`, since its launch passes no `--ozone-platform`. It is refused, with `noHiddenDisplay` or
 * `notHiddenDisplay`, when that display is not named or not hidden. `onScreen`, which `map record` passes only when the
 * person asked for it with `--sign-in-on-screen`, keeps the person's own environment for the inspector; the owned
 * browser stays on the hidden display either way.
 *
 * @category programs
 */
export const inspectorDisplay = Effect.fn("Map.inspectorDisplay")(function* (input: {
  readonly onScreen: boolean
  readonly hiddenDisplay: O.Option<string>
  readonly env: R.ReadonlyRecord<string, string | undefined>
}): Effect.fn.Return<R.ReadonlyRecord<string, string | undefined>, string, DisplayServer> {
  if (input.onScreen) return input.env
  const hidden = yield* launchDisplay({
    headless: false,
    onScreen: false,
    hiddenDisplay: input.hiddenDisplay,
    env: input.env
  })
  return R.set(hidden.env, "XDG_SESSION_TYPE", "x11")
})

/**
 * Both displays of a recording, read from the session's environment before either is pinned: the owned browser's
 * launch settings (`launchDisplay`, always hidden) and the inspector's environment (`inspectorDisplay`)
 *
 * **Details**
 *
 * Each is proven against the session's own `DISPLAY`. Read after the inspector's display is pinned into this process,
 * the hidden display would be the session's own and the browser's launch would be refused.
 *
 * @category programs
 */
export const recordDisplays = Effect.fn("Map.recordDisplays")(function* (input: {
  readonly onScreen: boolean
  readonly hiddenDisplay: O.Option<string>
  readonly env: R.ReadonlyRecord<string, string | undefined>
}): Effect.fn.Return<
  {
    readonly browser: {
      readonly env: R.ReadonlyRecord<string, string | undefined>
      readonly args: ReadonlyArray<string>
    }
    readonly inspector: R.ReadonlyRecord<string, string | undefined>
  },
  string,
  DisplayServer
> {
  const browser = yield* launchDisplay({
    headless: false,
    onScreen: false,
    hiddenDisplay: input.hiddenDisplay,
    env: input.env
  })
  const inspector = yield* inspectorDisplay(input)
  return { browser, inspector }
})

/**
 * This process's recording displays (`recordDisplays`), the hidden display read from `APP_MAP_HIDDEN_DISPLAY` and
 * proven hidden by this machine's lock files and process table
 *
 * @category programs
 */
export const recordSettings = Effect.fn("Map.recordSettings")(function* (input: {
  readonly onScreen: boolean
}): Effect.fn.Return<Effect.Success<ReturnType<typeof recordDisplays>>, string, FileSystem.FileSystem> {
  const hiddenDisplay = yield* Config.option(Config.String("APP_MAP_HIDDEN_DISPLAY")).pipe(
    Effect.mapError(() => "Could not read the hidden display setting")
  )
  return yield* recordDisplays({ onScreen: input.onScreen, hiddenDisplay, env: process.env }).pipe(
    Effect.provideServiceEffect(DisplayServer, DisplayServer.make)
  )
})

// The values of `PWDEBUG` with which Playwright opens nothing, compared as written: unset, empty, "0" or "false".
const debugOff = ["", "0", "false"]
// Where Playwright reads `PWDEBUG`, in its order: the first that is set, even to nothing, is the one it uses. Config
// reads an empty value as unset, so an empty one here passes to the next: that can only refuse more, never less.
const debugVariables = ["PWDEBUG", "npm_config_pwdebug", "npm_package_config_pwdebug"]

/**
 * Refuse a run while `PWDEBUG` asks Playwright for a debug mode
 *
 * **Details**
 *
 * Playwright reads `PWDEBUG` once, as it loads, falling back to `npm_config_pwdebug` and then
 * `npm_package_config_pwdebug` while the one before is unset, and compares the value as written. Any value but empty,
 * `0` or `false` (so `" 0"` too) makes every launch headed and opens
 * its inspector on the person's own display when the context starts; `console` instead puts a `playwright` object in
 * every page. Both act past the guard, and removing the variable at launch is too late, so a guarded launch and the
 * runner `map test` starts are refused while it is set, before anything starts.
 *
 * @category programs
 */
export const refuseDebugMode = Effect.fn("Map.refuseDebugMode")(function* (): Effect.fn.Return<void, string> {
  const settings = yield* Effect.forEach(
    debugVariables,
    (name) =>
      Config.option(Config.String(name)).pipe(
        Effect.mapBoth({
          onSuccess: O.map((value) => ({ name, value })),
          onFailure: () => "Could not read the " + name + " setting"
        })
      ),
    { concurrency: 1 }
  )
  const debug = A.findFirst(settings, O.isSome).pipe(O.flatten)
  if (O.isSome(debug) && !A.contains(debugOff, debug.value.value))
    return yield* Effect.fail(
      debug.value.name +
        " is set to " +
        '"' +
        debug.value.value +
        '"' +
        ": Playwright would open its inspector on your screen, or its console API in the page, past the mapping guard. Unset " +
        debug.value.name +
        " and run again."
    )
})

// Set one variable of an environment, or remove it: a process environment would keep `undefined` as text.
const setVariable = (input: {
  readonly env: Record<string, string | undefined>
  readonly name: string
  readonly value: string | undefined
}): void => {
  if (input.value === undefined) Reflect.deleteProperty(input.env, input.name)
  else Reflect.set(input.env, input.name, input.value)
}

/**
 * Pin the display variables of an environment, `process.env` in a run, to those of `to` for the scope, and put back
 * exactly what was there when the scope closes
 *
 * **Details**
 *
 * Only {@link displayVariables} move; a variable `to` lacks is removed. `map record` pins this process to
 * the inspector's environment from `recordSettings`, read before the pin, so the inspector `page.pause()` opens reads
 * the pinned display.
 * A `PWDEBUG` setting never reaches a launch: `refuseDebugMode` stops the run first.
 *
 * @category programs
 */
export const pinDisplay = Effect.fn("Map.pinDisplay")(function* (input: {
  readonly env: Record<string, string | undefined>
  readonly to: R.ReadonlyRecord<string, string | undefined>
}): Effect.fn.Return<void, never, Scope.Scope> {
  const { env, to } = input
  const before = A.map(displayVariables, (name) => ({ name, value: env[name] }))
  yield* Effect.acquireRelease(
    Effect.sync(() => A.forEach(displayVariables, (name) => setVariable({ env, name, value: to[name] }))),
    () => Effect.sync(() => A.forEach(before, ({ name, value }) => setVariable({ env, name, value })))
  )
})

// Detach a DevTools session the launch opened; one already detached is left as it is.
const detach = (session: CDPSession): Effect.Effect<void> =>
  Effect.tryPromise({ try: () => session.detach(), catch: () => "The session did not detach" }).pipe(
    Effect.ignore({ log: "Debug", message: "The browser session was already detached" })
  )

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
  }).pipe(Effect.ensuring(detach(session)))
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
  }).pipe(Effect.ensuring(detach(session)))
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

// Capture fulfills HTTP through the recorder. Chrome itself has no permitted destination, including
// loopback. Keep the refusing listener bound until after Chrome exits. Never set Playwright's proxy
// option, which would also intercept the recorder's own API requests.
const denyBrowserTraffic = Effect.fnUntraced(function* (): Effect.fn.Return<
  ReadonlyArray<string>,
  string,
  Scope.Scope
> {
  const server = Net.createServer((socket) => socket.destroy())
  yield* Effect.acquireRelease(
    Effect.callback<void, string>((resume) => {
      const failed = () => resume(Effect.fail("Could not bind the capture browser's refusing proxy."))
      server.once("error", failed)
      server.listen({ host: "127.0.0.1", port: 0, exclusive: true }, () => {
        server.off("error", failed)
        resume(Effect.void)
      })
    }),
    () =>
      Effect.callback<void>((resume) => {
        server.close(() => resume(Effect.void))
      })
  )
  const bound = server.address()
  if (bound === null || typeof bound === "string") return yield* Effect.fail("Missing capture proxy address.")
  return [
    "--proxy-server=http://127.0.0.1:" + bound.port,
    "--proxy-bypass-list=<-loopback>",
    "--disable-quic",
    "--force-webrtc-ip-handling-policy=disable_non_proxied_udp",
    "--webrtc-ip-handling-policy=disable_non_proxied_udp"
  ]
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
  /** Open a debugging port on 127.0.0.1 beside Playwright's pipe, so one driver can attach; read it with `driverEndpoint`. */
  readonly driverEndpoint?: boolean
  /** Capture delegates all admitted traffic to the owner process. */
  readonly ownerTransport?: boolean
  /** Launch settings read before this process's display was pinned (`recordDisplays`), in place of reading them now. */
  readonly display?: {
    readonly env: R.ReadonlyRecord<string, string | undefined>
    readonly args: ReadonlyArray<string>
  }
}): Effect.fn.Return<
  BrowserContext,
  string | ReadonlyArray<string> | PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | ChildProcessSpawner.ChildProcessSpawner | Scope.Scope
> {
  yield* refuseDebugMode()
  const fs = yield* FileSystem.FileSystem
  const paths = yield* Path.Path
  const executablePath = yield* findSystemChrome((file) => fs.exists(file).pipe(Effect.orElseSucceed(() => false)))
  const raw = yield* externalDirectory(input)
  const display =
    input.display ?? (yield* launchSettings({ headless: input.headless ?? true, onScreen: input.onScreen ?? false }))
  const lease = input.lease ?? (yield* sessionLock(input))
  yield* lease.beforeLaunch
  const restrictions = input.ownerTransport === true ? yield* denyBrowserTraffic() : []
  const context = yield* Effect.acquireRelease(
    Effect.tryPromise({
      try: () =>
        chromium.launchPersistentContext(paths.join(raw, profileFolder), {
          headless: input.headless ?? true,
          executablePath,
          env: display.env,
          args: launchArgs({ args: [...display.args, ...restrictions], driverEndpoint: input.driverEndpoint === true }),
          artifactsDir: raw,
          tracesDir: raw,
          serviceWorkers: "block",
          offline: input.offline
        }),
      catch: () => "Chrome could not start. Inspect the saved profile and the session lock receipt."
    }),
    (opened) => Effect.promise(() => opened.close())
  )
  yield* settleStartupPage({ context, offline: input.offline })
  const chrome = yield* browserProcess(context)
  yield* lease.registerBrowser(chrome.id)
  if (input.offline) yield* sealBrowser(context)
  return context
})

// Chrome's flags: the display's, and a debugging port on 127.0.0.1 when a driver is to attach. Port 0: Chrome picks a
// free port and writes it to the profile's DevToolsActivePort.
const launchArgs = (input: { readonly args: ReadonlyArray<string>; readonly driverEndpoint: boolean }) =>
  input.driverEndpoint ? [...input.args, "--remote-debugging-port=0"] : [...input.args]

// The blank page a persistent context opens with has run nothing. Launched offline, its sockets and peer connections
// are refused at once and it is named to the guard, which replaces it (a headed Chrome quits when its last window
// closes); launched online, it is closed, and the guard will not install on that browser.
const settleStartupPage = (input: {
  readonly context: BrowserContext
  readonly offline: boolean
}): Effect.Effect<void, string> =>
  input.offline
    ? nameLaunchedOffline(input.context)
    : Effect.forEach(
        A.filter(input.context.pages(), (page) => page.url() === "about:blank"),
        (page) =>
          Effect.tryPromise({
            try: () => page.close(),
            catch: () => "Could not close the browser's blank startup page."
          }),
        { discard: true, concurrency: 1 }
      )

// The owned browser's own process, as Chrome reports it, for the session lock to record.
const browserProcess = Effect.fnUntraced(function* (
  context: BrowserContext
): Effect.fn.Return<{ readonly id: number }, string> {
  const browser = context.browser()
  if (browser === null) return yield* Effect.fail("Could not identify the owned browser.")
  const session = yield* Effect.promise(() => browser.newBrowserCDPSession())
  const info = yield* Effect.promise(() => session.send("SystemInfo.getProcessInfo"))
  yield* Effect.promise(() => session.detach())
  const chrome = A.findFirst(info.processInfo, (entry) => isBrowserProcess(entry))
  if (O.isNone(chrome)) return yield* Effect.fail("Could not identify the owned browser.")
  return chrome.value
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
