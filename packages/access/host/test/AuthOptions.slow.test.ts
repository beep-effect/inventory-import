/**
 * Real sign-in uses the earliest membership and keeps Better Auth's session fields.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"

import { betterAuth } from "better-auth"
import { memoryAdapter } from "better-auth/adapters/memory"

import { authOptions } from "@inventory/access-host/AuthOptions"

import type { AuthCallFailed } from "./support/authOptions.ts"
import { choices, rejectedAuthCall, secret } from "./support/authOptions.ts"

it.effect(
  "selects the earliest membership on real sign-in and retains Better Auth's session fields",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, AuthCallFailed> {
    const store: Record<string, Array<Record<string, unknown>>> = {
      user: [],
      session: [],
      account: [],
      verification: [],
      member: [],
      organization: []
    }
    const auth = betterAuth(authOptions({ ...choices, database: memoryAdapter(store), secret, rateLimit: false }))
    const signedUp = yield* Effect.tryPromise({
      try: () =>
        auth.api.signUpEmail({ body: { name: "Ada", email: "ada@example.test", password: "my-long-password" } }),
      catch: rejectedAuthCall
    })
    expect(store["session"]).toEqual([expect.not.objectContaining({ activeOrganizationId: expect.anything() })])
    store["member"] = [
      {
        id: "late",
        userId: signedUp.user.id,
        organizationId: "org_late",
        role: "viewer",
        createdAt: DateTime.makeUnsafe(2000).pipe(DateTime.toDateUtc)
      },
      {
        id: "first",
        userId: signedUp.user.id,
        organizationId: "org_first",
        role: "admin",
        createdAt: DateTime.makeUnsafe(1000).pipe(DateTime.toDateUtc)
      }
    ]
    const signedIn = yield* Effect.tryPromise({
      try: () =>
        auth.api.signInEmail({
          body: { email: "ada@example.test", password: "my-long-password" },
          headers: new Headers({ "user-agent": "session-parity-test" })
        }),
      catch: rejectedAuthCall
    })
    expect(store["session"]).toContainEqual(
      expect.objectContaining({
        userId: signedUp.user.id,
        token: signedIn.token,
        activeOrganizationId: "org_first",
        id: expect.any(String),
        expiresAt: expect.any(Date),
        createdAt: expect.any(Date),
        updatedAt: expect.any(Date),
        userAgent: "session-parity-test"
      })
    )
  })
)
