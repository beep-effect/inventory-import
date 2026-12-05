/**
 * A loopback HTTP server owned by the scope of a browser trial.
 *
 * @packageDocumentation
 */

import type { RequestListener } from "node:http"
import { createServer } from "node:http"

import * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"

/** Bind an ephemeral port and close its connections when the fixture exits. */
export const originFor = Effect.fn("Loopback.originFor")(function* (
  respond: RequestListener
): Effect.fn.Return<string, Error, Scope.Scope> {
  const server = createServer(respond)
  yield* Effect.addFinalizer(() =>
    Effect.promise(
      () =>
        new Promise<void>((resolve) => {
          server.close(() => resolve())
          server.closeAllConnections()
        })
    )
  )
  yield* Effect.tryPromise(
    () =>
      new Promise<void>((resolve, reject) => {
        server.once("error", reject)
        server.listen(0, "127.0.0.1", () => {
          server.removeListener("error", reject)
          resolve()
        })
      })
  )
  const address = server.address()
  if (address === null || typeof address === "string") return yield* Effect.fail(new Error("Missing fixture port"))
  return "http://127.0.0.1:" + address.port
})
