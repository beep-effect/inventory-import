/**
 * Prepare the offline page from the online one, from the list the build published. Cache.addAll atomically
 * installs one build with the browser checking each digest. Register only afterwards, leaving any existing worker
 * and cache intact on failure. The new worker waits for earlier offline tabs to close before it can take over.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { browserWindow } from "@beep/browser/Window"

import { request } from "@inventory/client/Http.browser"

import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"
import type { ShellFile } from "./values/ShellFiles.value.ts"
import { ShellFiles } from "./values/ShellFiles.value.ts"

const unavailable = OfflineRefusal.because("Storage")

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
const published = Effect.fnUntraced(function* (page: Window): Effect.fn.Return<ShellFiles, OfflineRefusal> {
  const response = yield* request(new URL(`/${ShellFiles.path}`, page.location.origin), {
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    mode: "same-origin"
  }).pipe(Effect.mapError(unavailable))
  const text = yield* Effect.tryPromise({ try: () => response.text(), catch: unavailable })
  return yield* ShellFiles.FromJson.decodeEffect(text).pipe(Effect.mapError(unavailable))
})

const pendingInstallation = (registration: ServiceWorkerRegistration) =>
  O.isSome(O.fromNullOr(registration.installing)) || O.isSome(O.fromNullOr(registration.waiting))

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
  })
  const url = new URL(name, page.location.origin).href
  while (registration.active?.scriptURL !== url || registration.active.state !== "activated") {
    if (!pendingInstallation(registration) && registration.active?.scriptURL !== url) {
      return yield* unavailable()
    }
    yield* Effect.sleep("50 millis")
  }
})

/**
 * Install the loopback build and wait for its own worker to control the next rehearsal navigation.
 *
 * @category programs
 */
export const prepareShell = Effect.gen(function* () {
  const window = browserWindow()
  if (
    import.meta.env.MODE !== "offline-rehearsal" ||
    O.isNone(window) ||
    window.value.location.hostname !== "127.0.0.1"
  ) {
    return yield* unavailable()
  }
  const page = window.value
  const { worker: name, files } = yield* published(page)
  const requests = yield* Effect.forEach(files, assetRequest, { concurrency: 1 })
  const cache = yield* Effect.tryPromise({ try: () => page.caches.open(name), catch: unavailable })
  yield* Effect.tryPromise({ try: () => cache.addAll(requests), catch: unavailable })
  const stored = yield* Effect.tryPromise({ try: () => cache.keys(), catch: unavailable })
  if (!A.every(requests, (asset) => A.some(stored, (key) => key.url === asset.url))) return yield* unavailable()
  yield* activate({ page, name })
  return name
}).pipe(Effect.timeout("60 seconds"), Effect.mapError(unavailable), Effect.withSpan("Offline.prepareShell"))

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
