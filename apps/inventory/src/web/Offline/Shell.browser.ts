/**
 * Prepare the static rehearsal from the online page. Cache.addAll atomically installs one build with the
 * browser checking each digest. Register only afterwards, leaving any existing worker and cache intact on
 * failure. The new worker waits for earlier rehearsal tabs to close before it can take over.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { browserWindow } from "@beep/browser/Window"

import { $I } from "../../internal/identity.ts"

/**
 * The complete static rehearsal could not be prepared.
 *
 * @see {@link ShellUnavailable.Encoded} for the tag a caller supplies.
 * @category errors
 */
export class ShellUnavailable extends S.TaggedError<ShellUnavailable, { readonly brand: unique symbol }>(
  $I.id("ShellUnavailable")
)("ShellUnavailable", {}, { description: "The complete static rehearsal could not be prepared." }) {}

export declare namespace ShellUnavailable {
  /**
   * The failure carries no account or request details.
   *
   * @see {@link ShellUnavailable} for the schema that reads this tag.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ShellUnavailable"
  }
}

const unavailable = () => ShellUnavailable.make({})

const assetRequest = (file: HTMLMetaElement) => {
  const parts = Str.split(file.content, " ")
  const path = A.headNonEmpty(parts)
  const integrity = A.get(parts, 1)
  if (
    !/^\/offline-import\/(?:assets\/[\w.-]+-[\w-]{8}\.(?:js|css|woff2|wasm|data))?$/.test(path) ||
    O.isNone(integrity) ||
    !/^sha256-[\w+/]{43}=$/.test(integrity.value)
  )
    return Effect.fail(unavailable())
  return Effect.try({
    try: () =>
      new Request(path, {
        integrity: integrity.value,
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        mode: "same-origin"
      }),
    catch: unavailable
  })
}

const manifest = Effect.fnUntraced(function* (
  page: Window
): Effect.fn.Return<{ readonly name: string; readonly requests: ReadonlyArray<Request> }, ShellUnavailable> {
  const worker = O.fromNullOr(page.document.querySelector<HTMLMetaElement>('meta[name="offline-worker"]'))
  const files = A.fromIterable(page.document.querySelectorAll<HTMLMetaElement>('meta[name="offline-file"]'))
  if (
    O.isNone(worker) ||
    !/^\/offline-import\/shell-[a-f0-9]{64}\.js$/.test(worker.value.content) ||
    worker.value.dataset["count"] !== String(files.length) ||
    !A.isReadonlyArrayNonEmpty(files)
  )
    return yield* unavailable()
  const name = worker.value.content
  const requests = yield* Effect.forEach(files, assetRequest, { concurrency: 1 })
  return { name, requests }
})

const pendingInstallation = (registration: ServiceWorkerRegistration) =>
  O.isSome(O.fromNullOr(registration.installing)) || O.isSome(O.fromNullOr(registration.waiting))

const activate = Effect.fnUntraced(function* ({
  page,
  name
}: {
  readonly page: Window
  readonly name: string
}): Effect.fn.Return<void, ShellUnavailable> {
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
  const { name, requests } = yield* manifest(page)
  const cache = yield* Effect.tryPromise({ try: () => page.caches.open(name), catch: unavailable })
  yield* Effect.tryPromise({ try: () => cache.addAll(requests), catch: unavailable })
  const stored = yield* Effect.tryPromise({ try: () => cache.keys(), catch: unavailable })
  if (!A.every(requests, (request) => A.some(stored, (key) => key.url === request.url))) return yield* unavailable()
  yield* activate({ page, name })
}).pipe(Effect.timeout("60 seconds"), Effect.mapError(unavailable), Effect.withSpan("Offline.prepareShell"))
