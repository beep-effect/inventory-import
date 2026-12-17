/**
 * Stop uses only the signed cookies and never accepts a marked or mismatched returned account.
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"

import { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { stopImpersonating } from "@beep/better-auth/Operator"

it.effect(
  "posts no account choice and discards the restored session",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthRefused> {
    const result = yield* stopImpersonating((path, init) => {
      expect(path).toBe("/api/auth/admin/stop-impersonating")
      expect(init).toMatchObject({ method: "POST", credentials: "same-origin", redirect: "error", body: "{}" })
      return Effect.succeed(
        Response.json({ session: { userId: "operator", token: "private" }, user: { id: "operator" } })
      )
    })
    expect(result).toBeUndefined()
  })
)

it.effect(
  "refuses an unsuccessful, incomplete or still impersonated response",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const user = { id: "operator" }
    for (const response of [
      Response.json({ session: { userId: user.id }, user }, { status: 403 }),
      Response.json({}),
      Response.json({ session: { userId: "other" }, user }),
      Response.json({ session: { userId: user.id, impersonatorName: "Another operator" }, user }),
      Response.json({ session: { userId: user.id, impersonatedBy: "another" }, user })
    ]) {
      const result = yield* stopImpersonating(() => Effect.succeed(response)).pipe(Effect.result)
      assertFailure(result, BetterAuthRefused.unanswered())
    }
  })
)
