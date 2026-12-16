/**
 * Discovery of the optional exercise on this website. A preview without the binding keeps its usual screens.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { cancelBody, request } from "./Http.browser.ts"

const capability = Atom.make(
  request("/api/purchasing/available", { method: "GET", redirect: "error" }).pipe(
    Effect.tap((response) =>
      response.body ? cancelBody("Purchasing availability closed")(response.body) : Effect.void
    ),
    Effect.map((response) => response.status === 204 && response.headers.get("x-purchasing") === "available"),
    Effect.catch(() => Effect.succeed(false))
  )
)

/**
 * Offer the exercise only when the website advertises its private binding.
 *
 * @category getters
 */
export const purchasingAvailable = Atom.readable((get) => {
  const state = get(capability)
  return AsyncResult.isSuccess(state) && state.value
})
