/**
 * Importing the public client leaves the browser SDK deferred until preload runs.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import { vi } from "vitest"

const sdkLoaded = vi.hoisted(() => vi.fn())

vi.mock("better-auth/client", () => {
  sdkLoaded()
  return { createAuthClient: () => ({}) }
})

it.effect(
  "loads the production browser SDK on preload",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const { betterAuthClient } = yield* Effect.promise(() => import("@beep/better-auth/Client"))
    expect(sdkLoaded).not.toHaveBeenCalled()
    yield* betterAuthClient.preload
    expect(sdkLoaded).toHaveBeenCalledOnce()
  })
)
