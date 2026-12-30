/**
 * One disposable Chromium profile for the offline journey. Its traffic totals outlive each browser process.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { Browser, BrowserContext, Page, Request } from "playwright-core"
import { chromium } from "playwright-core"

import { OfflineRequest } from "@inventory/access-contract/Session/OfflineAccess.payload"

import type { StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import { step } from "./Sample.task.ts"

const shell = "/offline-import/"
const staticFile = /^\/offline-import\/(?:assets\/[\w.-]+-[\w-]{8}\.(?:js|css|woff2|wasm|data)|shell-[a-f0-9]+\.js)$/

const isStaticRequest = ({ event, url }: { readonly event: Request; readonly url: URL }) =>
  event.method() === "GET" &&
  Str.isEmpty(url.search) &&
  (staticFile.test(url.pathname) || (event.isNavigationRequest() && url.pathname === shell))

const decodeRequest = S.decodeUnknownOption(S.fromJsonString(OfflineRequest), { onExcessProperty: "error" })

/**
 * After file selection only a recheck with the two opaque handles may reach the permission endpoint.
 * Extra fields would let a request carry draft data while still appearing to be a permission check.
 *
 * @category predicates
 */
export const onlyRecheck = (body: string | null) => O.exists(decodeRequest(body), OfflineRequest.guards.Recheck)

const isRecheck = ({ event, url }: { readonly event: Request; readonly url: URL }) =>
  event.method() === "POST" && url.href === url.origin + "/api/auth/offline-import" && onlyRecheck(event.postData())

// Count attempts, even when offline. Never retain URLs, headers, request bodies or failure messages.
const traffic = (origin: string) => {
  let recording = false
  let files = 0
  let access = 0
  let unexpected = 0
  let sockets = 0
  const request = (event: Request) => {
    if (!recording) return
    const url = new URL(event.url())
    if (url.origin !== origin) unexpected++
    else if (isRecheck({ event, url })) access++
    else if (isStaticRequest({ event, url })) files++
    else unexpected++
  }
  const tab = (page: Page) => {
    page.on("websocket", () => {
      if (recording) sockets++
    })
  }
  return {
    request,
    tab,
    start: Effect.sync(() => {
      recording = true
    }),
    counts: Effect.sync(() => ({ files, access, unexpected, sockets }))
  }
}

// Playwright serializes this browser callback. Only the page can read the origin's storage estimate.
const measure: StorageManager["estimate"] = () => navigator.storage.estimate()

/**
 * Read the same storage estimate the private page checks before each write.
 *
 * @category programs
 */
export const storageEstimate = (page: Page) => step(() => page.evaluate(measure))

// Linux renderer RSS includes dedicated workers, Wasm and shared pages (possibly counted twice).
// Keep the largest observed process high-water mark separate. Peaks on different processes are not simultaneous.
const rendererMemory = ({ browser, page }: { readonly browser: Browser; readonly page: Page }) =>
  Effect.scoped(
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const session = yield* Effect.acquireRelease(
        step(() => browser.newBrowserCDPSession()),
        (cdp) => Effect.promise(() => cdp.detach())
      )
      const { processInfo } = yield* step(() => session.send("SystemInfo.getProcessInfo"))
      const renderers = A.filter(processInfo, (process) => process.type === "renderer")
      if (A.isReadonlyArrayEmpty(renderers)) return yield* JourneyFailed.make({ message: "No renderer to measure." })
      let rendererRssKiB = 0
      let largestRendererPeakKiB = 0
      for (const renderer of renderers) {
        const status = yield* fs.readFileString(`/proc/${renderer.id}/status`).pipe(JourneyFailed.mapError())
        const rss = Str.match(/^VmRSS:\s+(\d+) kB$/m)(status).pipe(O.flatMap(A.get(1)))
        const peak = Str.match(/^VmHWM:\s+(\d+) kB$/m)(status).pipe(O.flatMap(A.get(1)))
        if (O.isNone(rss) || O.isNone(peak))
          return yield* JourneyFailed.make({ message: "Renderer memory was unavailable." })
        rendererRssKiB += Number(rss.value)
        largestRendererPeakKiB = Num.max(largestRendererPeakKiB, Number(peak.value))
      }
      const { usage } = yield* storageEstimate(page)
      if (usage === undefined) return yield* JourneyFailed.make({ message: "Origin usage was unavailable." })
      return { rendererRssKiB, largestRendererPeakKiB, renderers: renderers.length, originUsageBytes: usage }
    })
  )

/**
 * One launch of the disposable profile, including a real browser exit.
 *
 * @category models
 */
export interface Session {
  readonly page: Page
  readonly context: BrowserContext
  readonly version: string
  readonly navigate: Effect.Effect<
    { readonly navigationMs: number; readonly fromServiceWorker: boolean; readonly strictPolicy: boolean },
    StepThrew
  >
  readonly memory: ReturnType<typeof rendererMemory>
  readonly reconnect: Effect.Effect<void, StepThrew>
  readonly close: Effect.Effect<void, StepThrew>
}

/**
 * Start traffic observation once. Closing Chromium does not reset the totals.
 *
 * @category models
 */
export interface Profile {
  readonly open: (offline: boolean) => Effect.Effect<Session, JourneyFailed | StepThrew, Scope.Scope>
  readonly start: Effect.Effect<void>
  readonly counts: ReturnType<typeof traffic>["counts"]
}

/**
 * Allocate once per rehearsal. Open in a nested scope or close explicitly before reopening. Start counting
 * immediately before selecting the file and read counts after reconnecting. Opening leaves navigation to
 * the caller so an unprepared profile's failed navigation can be tested separately.
 *
 * @category programs
 */
export const offlineProfile = Effect.fn("journey.offlineProfile")(function* ({
  origin,
  executablePath
}: {
  readonly origin: string
  readonly executablePath: string
}): Effect.fn.Return<Profile, JourneyFailed, FileSystem.FileSystem | Scope.Scope> {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))
    return yield* JourneyFailed.make({ message: "The offline journey needs the local preview origin." })
  const fs = yield* FileSystem.FileSystem
  const directory = yield* fs.makeTempDirectoryScoped({ prefix: "offline-import-" }).pipe(JourneyFailed.mapError())
  const monitor = traffic(origin)
  const open = Effect.fn("journey.open")(function* (
    offline: boolean
  ): Effect.fn.Return<Session, JourneyFailed | StepThrew, Scope.Scope> {
    const context = yield* Effect.acquireRelease(
      step(() =>
        chromium.launchPersistentContext(directory, {
          executablePath,
          offline,
          headless: true,
          // Playwright's own handler ends this process before the scope has deleted the run's folders.
          handleSIGINT: false,
          viewport: { width: 1440, height: 900 },
          args: ["--no-sandbox", "--disable-features=StaticStorageQuota,kStaticStorageQuota"]
        })
      ),
      (opened) => Effect.promise(() => opened.close())
    )
    context.on("request", monitor.request)
    context.on("page", monitor.tab)
    const tabs = context.pages()
    A.forEach(tabs, monitor.tab)
    const page = yield* O.match(A.head(tabs), {
      onSome: Effect.succeed,
      onNone: () => step(() => context.newPage())
    })
    const browser = context.browser()
    if (browser === null) return yield* JourneyFailed.make({ message: "Chromium did not expose its browser process." })
    const cdp = yield* step(() => context.newCDPSession(page))
    yield* step(() => cdp.send("Network.clearBrowserCache"))
    yield* step(() => cdp.detach())
    const navigate = Effect.gen(function* () {
      const start = yield* Clock.currentTimeMillis
      const response = yield* step(() => page.goto(origin + shell))
      const policy = response?.headers()["content-security-policy"] ?? ""
      return {
        strictPolicy: /script-src 'self'/.test(policy) && !/unsafe-eval|script-src[^;]*unsafe-inline/.test(policy),
        navigationMs: (yield* Clock.currentTimeMillis) - start,
        fromServiceWorker: response?.fromServiceWorker() === true
      }
    })
    return {
      page,
      context,
      version: browser.version(),
      navigate,
      memory: rendererMemory({ browser, page }),
      reconnect: step(() => context.setOffline(false)),
      close: step(() => context.close())
    }
  })
  return { open, start: monitor.start, counts: monitor.counts }
})
