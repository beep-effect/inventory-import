/**
 * Prepare the offline page from the online one, from the list the build published. The browser checks each file's
 * digest as it enters the build's own cache. Register only once every file is there, leaving any existing worker and
 * its cache intact on failure. The new worker waits for earlier offline tabs to close before it can take over.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { browserWindow } from "@beep/browser/Window"

import { request } from "@inventory/client/Http.browser"

import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"
import type { ShellFile } from "./values/ShellFiles.value.ts"
import { ShellFiles } from "./values/ShellFiles.value.ts"

const unavailable = OfflineRefusal.because("Storage")
const openElsewhere = OfflineRefusal.because("OpenElsewhere")

/** The list and the worker's start are small. The files are many megabytes, which a slow line needs longer for. */
const limits = { step: "60 seconds", download: "10 minutes" } as const

/** How often a new worker is looked at, and how long it may wait. An older page that is being closed lets go sooner. */
const patience = { every: "50 millis", nanos: 3_000_000_000n } as const

/** How many files are asked for at once. */
const lanes = 4

const assetRequest = ({ path, integrity }: ShellFile) =>
  Effect.try({
    try: () =>
      new Request(path, {
        integrity,
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        mode: "same-origin"
      }),
    catch: unavailable
  })

// A site built without the list answers with its own page, which is no list and fails here too.
const published = Effect.fnUntraced(
  function* (page: Window): Effect.fn.Return<ShellFiles, OfflineRefusal> {
    const response = yield* request(new URL(`/${ShellFiles.path}`, page.location.origin), {
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      mode: "same-origin"
    }).pipe(Effect.mapError(unavailable))
    const text = yield* Effect.tryPromise({ try: () => response.text(), catch: unavailable })
    return yield* ShellFiles.FromJson.decodeEffect(text).pipe(Effect.mapError(unavailable))
  },
  Effect.timeoutOrElse({ duration: limits.step, orElse: unavailable })
)

const pendingInstallation = (registration: ServiceWorkerRegistration) =>
  O.isSome(O.fromNullOr(registration.installing)) || O.isSome(O.fromNullOr(registration.waiting))

/** The worker of the build that is being prepared, in the browser's record of the offline page. */
interface Wanted {
  readonly registration: ServiceWorkerRegistration
  readonly url: string
}

const isActive = ({ registration, url }: Wanted) =>
  O.exists(O.fromNullOr(registration.active), ({ scriptURL, state }) => scriptURL === url && state === "activated")

const isWaiting = ({ registration, url }: Wanted) =>
  O.exists(O.fromNullOr(registration.waiting), ({ scriptURL }) => scriptURL === url)

const isLost = ({ registration, url }: Wanted) =>
  !pendingInstallation(registration) && registration.active?.scriptURL !== url

// The time is taken from a clock: the browser stretches each pause of a tab in the background.
const untilActive = Effect.fnUntraced(function* (wanted: Wanted): Effect.fn.Return<void, OfflineRefusal> {
  let since = O.none<bigint>()
  while (!isActive(wanted)) {
    if (isLost(wanted)) return yield* unavailable()
    const now = yield* Clock.monotonicTimeNanos
    since = isWaiting(wanted) ? O.orElseSome(since, () => now) : O.none()
    if (O.exists(since, (from) => now - from > patience.nanos)) return yield* openElsewhere()
    yield* Effect.sleep(patience.every)
  }
})

/** What is there when the time is up. A pause may have been so long that nobody looked for most of it. */
const lastLook = (wanted: Wanted) =>
  Effect.suspend(() => {
    if (isActive(wanted)) return Effect.void
    return Effect.fail(isWaiting(wanted) ? openElsewhere() : unavailable())
  })

// The browser holds a new worker back for as long as a page of the older one is open.
const activate = Effect.fnUntraced(function* ({
  page,
  name
}: {
  readonly page: Window
  readonly name: string
}): Effect.fn.Return<void, OfflineRefusal> {
  const registration = yield* Effect.tryPromise({
    try: () =>
      page.navigator.serviceWorker.register(name, {
        type: "module",
        scope: "/offline-import/",
        updateViaCache: "none"
      }),
    catch: unavailable
  }).pipe(Effect.timeoutOrElse({ duration: limits.step, orElse: unavailable }))
  const wanted = { registration, url: new URL(name, page.location.origin).href }
  yield* untilActive(wanted).pipe(Effect.timeoutOrElse({ duration: limits.step, orElse: () => lastLook(wanted) }))
})

// The cache is named by the build's digest and kept only files that matched their own, so what it holds is not asked for
// again: a retry after another tab was closed downloads nothing, and one after a lost connection only the rest.
const download = Effect.fnUntraced(
  function* (input: {
    readonly page: Window
    readonly name: string
    readonly requests: ReadonlyArray<Request>
  }): Effect.fn.Return<void, OfflineRefusal> {
    const { name, page, requests } = input
    const cache = yield* Effect.tryPromise({ try: () => page.caches.open(name), catch: unavailable })
    const missing = Effect.tryPromise({ try: () => cache.keys(), catch: unavailable }).pipe(
      Effect.map((stored) => A.filter(requests, (asset) => !A.some(stored, (key) => key.url === asset.url)))
    )
    const wanted = yield* missing
    if (A.isReadonlyArrayEmpty(wanted)) return
    yield* Effect.forEach(wanted, (asset) => Effect.tryPromise({ try: () => cache.add(asset), catch: unavailable }), {
      concurrency: lanes,
      discard: true
    })
    const lost = yield* missing
    if (A.isReadonlyArrayNonEmpty(lost)) return yield* unavailable()
  },
  Effect.timeoutOrElse({ duration: limits.download, orElse: unavailable })
)

/**
 * Install the offline page and wait until its own worker answers the next visit to it. It refuses with `OpenElsewhere`
 * where an open page of an earlier copy keeps that worker waiting.
 *
 * @category programs
 */
export const prepareShell = Effect.gen(function* () {
  const window = browserWindow()
  if (O.isNone(window)) return yield* unavailable()
  const page = window.value
  const { worker: name, files } = yield* published(page)
  const requests = yield* Effect.forEach(files, assetRequest, { concurrency: 1 })
  yield* download({ page, name, requests })
  yield* activate({ page, name })
  return name
}).pipe(Effect.withSpan("Offline.prepareShell"))

/**
 * Remove the copies of the offline page that earlier builds left, each with a database engine of its own.
 *
 * **Details**
 *
 * They take the room the draft needs. Run it only once a preparation has fully succeeded: the worker that then controls
 * the offline page reads `current` alone, and no tab of an earlier copy is open. A copy that cannot be removed stays,
 * and the preparation still counts.
 *
 * @category programs
 */
export const forgetOlderShells = Effect.fn("Offline.forgetOlderShells")(function* (
  current: string
): Effect.fn.Return<void> {
  const page = browserWindow()
  if (O.isNone(page)) return
  const { caches } = page.value
  const removal = Effect.tryPromise({ try: () => caches.keys(), catch: unavailable }).pipe(
    Effect.map(A.filter((name) => Str.startsWith("/offline-import/shell-")(name) && name !== current)),
    Effect.flatMap(
      Effect.forEach((name) => Effect.tryPromise({ try: () => caches.delete(name), catch: unavailable }), {
        concurrency: 1
      })
    )
  )
  yield* removal.pipe(
    Effect.ignore({ log: "Warn", message: "An earlier copy of the offline page could not be removed." })
  )
})
