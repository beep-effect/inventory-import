/**
 * The rehearsal service worker. The build supplies only the exact static paths that the preparing page saved.
 * No install-time requests, cache writes, client takeover or replay happen here.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as R from "effect/Record"

import { pageRuntime } from "@beep/browser/PageRuntime"

declare const offlinePaths: R.ReadonlyRecord<string, true>

// This entry shares the app's DOM project. Only the service worker receives a FetchEvent.
declare function addEventListener(
  type: "fetch",
  listen: (event: { readonly request: Request; readonly respondWith: (response: Promise<Response>) => void }) => void
): void

addEventListener("fetch", (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (
    location.hostname === "127.0.0.1" &&
    request.method === "GET" &&
    url.origin === location.origin &&
    url.href === url.origin + url.pathname &&
    (request.mode === "navigate" ? url.pathname === "/offline-import/" : offlinePaths[url.pathname] === true)
  ) {
    // respondWith must be called before the listener returns. Never fall through to a network read on a miss.
    const cached = Effect.promise(() => caches.match(request, { cacheName: location.pathname })).pipe(
      Effect.flatMap((response) =>
        O.match(O.fromUndefinedOr(response), {
          onNone: () => Effect.sync(() => Response.error()),
          onSome: Effect.succeed
        })
      )
    )
    event.respondWith(pageRuntime().runPromise(cached))
  }
})
