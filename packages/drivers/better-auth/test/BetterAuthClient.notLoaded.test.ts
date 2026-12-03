/**
 * Better Auth's browser client that cannot be fetched (a deploy replaced its chunk) fails each call with
 * `BetterAuthClientNotLoaded`, a typed failure the screen says as a newer version with Reload, never a defect; preload
 * still never fails.
 *
 * @packageDocumentation
 */

import { it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { vi } from "vitest"

import { BetterAuthClientNotLoaded, Credentials } from "@beep/better-auth/ClientSchema"
import { throwInTest } from "@beep/test-throw"

vi.mock("better-auth/client", () => throwInTest(new TypeError("Failed to fetch dynamically imported module")))

it.effect(
  "fails a sign-in with BetterAuthClientNotLoaded, and preload with nothing, when the client cannot be fetched",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
    const { betterAuthClient } = yield* Effect.promise(() => import("@beep/better-auth/Client"))
    yield* betterAuthClient.preload
    const error = yield* Effect.flip(
      betterAuthClient.signIn(
        Result.getOrThrow(S.decodeResult(Credentials)({ email: "dana@example-works.test", password: "typed" }))
      )
    )
    assertTrue(S.is(BetterAuthClientNotLoaded)(error))
  })
)
