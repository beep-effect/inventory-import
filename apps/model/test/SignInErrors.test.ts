/** Error mapping at the Alchemy and schema boundaries of the model's session adapter. */
import { expect, layer } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { vi } from "vitest"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuthOperation } from "@beep/better-auth/BetterAuthError"
import { authSessionOf } from "@beep/better-auth/BetterAuthSession"

import { modelAuth } from "./support/modelAuth.ts"

const { getSession } = vi.hoisted(() => ({
  getSession: vi.fn<() => Effect.Effect<unknown, Error>>()
}))

vi.mock("@alchemy.run/better-auth/BetterAuth", () => ({
  BetterAuth: () => Effect.succeed({ getSession })
}))

layer(modelAuth({}), { buildPerTest: true })("session failures", (it) => {
  it.effect(
    "retains the driver's original cause and the session operation",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BetterAuth> {
      const auth = yield* BetterAuth
      const cause = new Error("The session driver failed")
      getSession.mockReturnValueOnce(Effect.fail(cause))
      const error = yield* auth.session(new Headers()).pipe(Effect.flip)
      expect(error.operation).toBe(BetterAuthOperation.Enum.session)
      expect(error.cause).toBe(cause)
    })
  )

  it.effect(
    "retains the schema failure when the driver returns a malformed session",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, unknown, BetterAuth> {
      const auth = yield* BetterAuth
      const answer = { session: {}, user: {} }
      getSession.mockReturnValueOnce(Effect.succeed(answer))
      const error = yield* auth.session(new Headers()).pipe(Effect.flip)
      const expected = yield* authSessionOf(answer).pipe(Effect.flip)
      expect(error.operation).toBe(BetterAuthOperation.Enum.session)
      expect(error.cause).toBeInstanceOf(S.SchemaError)
      expect(error.cause).toEqual(expected)
    })
  )
})
