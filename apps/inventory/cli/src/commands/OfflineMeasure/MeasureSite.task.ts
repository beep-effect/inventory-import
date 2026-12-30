/**
 * The measuring page, built from the app's own offline modules into a folder of the run and served on the loopback
 * address. Nothing is deployed and nothing outlives the scope.
 *
 * @packageDocumentation
 */

import * as BunHttpServer from "@effect/platform-bun/BunHttpServer"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"
import * as HttpServer from "effect/http/HttpServer"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { App } from "../../App.service.ts"
import { JourneyFailed } from "../Journey/Journey.errors.ts"
import { Journey } from "../Journey/Journey.service.ts"
import { step } from "../Journey/Sample.task.ts"
import type { SyntheticInventory } from "./SyntheticInventory.task.ts"

const contentTypeOf = (path: string): string =>
  Str.endsWith(".js")(path)
    ? "text/javascript"
    : Str.endsWith(".wasm")(path)
      ? "application/wasm"
      : "application/octet-stream"

/** The app keeps only files its page names by size and digest. Naming the synthetic file lets it through that door. */
const pageFor = Effect.fnUntraced(function* (bytes: Uint8Array): Effect.fn.Return<string, never, Digest.Digest> {
  const digest = yield* Digest.Digest
  const hash = yield* digest.digestHex(Digest.sha256, bytes)
  return `<!doctype html><html lang="en"><head><title>Offline measure</title>
<meta name="offline-sample" content="${bytes.length}-${hash}">
<script type="module" src="/page.js"></script></head><body><input type="file" aria-label="File"></body></html>`
})

/**
 * Build the page and serve it with the file it may open and the inventory it may copy. Gives the origin.
 *
 * @category programs
 */
export const measureSite = Effect.fn("OfflineMeasure.site")(function* (input: {
  readonly folder: string
  readonly file: Uint8Array
  readonly inventory: SyntheticInventory
}): Effect.fn.Return<string, JourneyFailed, App | Digest.Digest | Journey | FileSystem.FileSystem | Scope.Scope> {
  const { file, folder, inventory } = input
  const app = yield* App
  const fs = yield* FileSystem.FileSystem
  const site = `${folder}/site`
  // Loaded here, so that the app's other commands start without Vite.
  const { build } = yield* step(() => import("vite")).pipe(
    Effect.mapError(() => JourneyFailed.make({ message: "Vite did not load." }))
  )
  yield* step(() =>
    build({
      configFile: false,
      root: app.dir,
      // The app's offline modules refuse to run in any other build.
      mode: "offline-rehearsal",
      logLevel: "error",
      publicDir: false,
      build: {
        outDir: site,
        emptyOutDir: true,
        rolldownOptions: {
          input: app.file("cli/src/commands/OfflineMeasure/MeasurePage.main.ts"),
          output: { entryFileNames: "page.js" }
        }
      },
      worker: { format: "es" }
    })
  ).pipe(Effect.mapError(() => JourneyFailed.make({ message: "The measuring page did not build." })))
  const page = yield* pageFor(file)
  const port = yield* (yield* Journey).freePort.pipe(
    Effect.mapError(() => JourneyFailed.make({ message: "The system gave no port." }))
  )
  const server = yield* BunHttpServer.make({ hostname: "127.0.0.1", port, idleTimeout: 60 }).pipe(
    JourneyFailed.mapError()
  )
  const missing = HttpServerResponse.empty({ status: 404 })
  yield* Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest
    const url = HttpServerRequest.toURL(request)
    if (O.isNone(url)) return missing
    const { pathname } = url.value
    if (pathname === "/offline-import/") return HttpServerResponse.html(page)
    if (pathname === "/api/inventory-comparison/shape") return yield* inventory.shape(url.value)
    if (pathname === "/api/inventory-comparison/head") return yield* inventory.head
    if (Str.includes("..")(pathname)) return missing
    return yield* fs.readFile(site + pathname).pipe(
      Effect.map((body) => HttpServerResponse.uint8Array(body, { contentType: contentTypeOf(pathname) })),
      Effect.orElseSucceed(() => missing)
    )
  }).pipe(HttpServer.serveEffect(), Effect.provideService(HttpServer.HttpServer, server), JourneyFailed.mapError())
  return `http://127.0.0.1:${port}`
})
