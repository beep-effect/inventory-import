/**
 * When a deploy replaces the Better Auth client chunk, {@link auth} translates {@link BetterAuthClientNotLoaded}
 * into the app's {@link ChunkNotLoaded}. For the failed {@link createOrganization} request,
 * {@link refusalOf} supplies the newer-version message and {@link reloadOffered} signals that the page
 * should offer Reload instead of another attempt.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertFailure, assertSome, assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Scope from "effect/Scope"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import type { BetterAuthClient } from "@beep/better-auth/Client"
import { BetterAuthClientNotLoaded, Credentials } from "@beep/better-auth/ClientSchema"

import { auth } from "@inventory/access-web/Access/Auth.browser"
import { createOrganization } from "@inventory/access-web/SignIn/SignIn.atoms"
import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"

import { refusalOf, reloadOffered } from "../../src/SignIn/SignIn.rules.ts"
import { makeRegistry } from "../Fixtures.ts"

const missing = vi.hoisted(() => ({ cause: new TypeError("Failed to fetch dynamically imported module") }))
vi.mock("@beep/better-auth/Client", () => {
  const notLoaded = Effect.failSync(() => BetterAuthClientNotLoaded.make({ cause: missing.cause }))
  return {
    betterAuthClient: {
      preload: Effect.void,
      currentUsername: Effect.succeedNone,
      claimUsername: () => notLoaded,
      signInUsername: () => notLoaded,
      requestCode: () => notLoaded,
      redeemCode: () => notLoaded,
      requestVerification: () => notLoaded,
      verifyEmail: () => notLoaded,
      requestPasswordReset: () => notLoaded,
      resetPassword: () => notLoaded,
      requestEmailChange: () => notLoaded,
      changeEmail: () => notLoaded,
      signIn: () => notLoaded,
      verifySecondFactor: () => notLoaded,
      signUp: () => notLoaded,
      signOut: notLoaded,
      createOrganization: () => notLoaded,
      setActiveOrganization: () => notLoaded
    } satisfies BetterAuthClient
  }
})

describe("a Better Auth client that did not load", () => {
  it.effect(
    "fails each step as ChunkNotLoaded, with what the browser rejected",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const steps = [
        auth.signIn(
          Result.getOrThrow(
            Credentials.decodeResult({ email: "dana@example-works.test", password: "local-test-password" })
          )
        ),
        auth.signOut,
        auth.setActiveOrganization("org_north")
      ]
      const results = yield* Effect.forEach(steps, Effect.result, { concurrency: 1 })
      for (const result of results) assertFailure(result, ChunkNotLoaded.make({ cause: missing.cause }))
    })
  )

  it.effect(
    "on the page that creates an organization, says a newer version and offers Reload",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const registry = yield* makeRegistry()
      yield* AtomRegistry.mount(registry, createOrganization)
      registry.set(createOrganization, { name: "North Line", onCreated: () => {} })
      yield* Effect.result(AtomRegistry.getResult(registry, createOrganization, { suspendOnWaiting: true }))
      const result = registry.get(createOrganization)
      const said = refusalOf(result)
      const offered = reloadOffered(result)
      assertTrue(offered, "Reload takes the button's place")
      assertSome(said.pipe(O.map(({ sentence }) => sentence)), "A newer version is out. Reload to carry on.")
    })
  )
})
