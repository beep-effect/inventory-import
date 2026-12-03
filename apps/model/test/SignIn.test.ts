import { expect, layer } from "@effect/vitest"
import { assertNone, assertSuccess } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as O from "effect/Option"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { BetterAuthError } from "@beep/better-auth/BetterAuthError"
import { BetterAuthConfigError } from "@beep/better-auth/BetterAuthError"

import { Invariant } from "@inventory/kernel/Invariant"

import { modelAuth } from "./support/modelAuth.ts"
import { siteSecret, withWorkerSettings } from "./support/signIn.ts"

layer(modelAuth({ BETTER_AUTH_SECURE_COOKIES: "false" }), { buildPerTest: true })(
  "the model's sign-in adapter",
  (it) => {
    it.effect(
      "reads nobody from a request with no cookie",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError, BetterAuth> {
        const auth = yield* BetterAuth
        const session = yield* auth.session(new Headers()).pipe(withWorkerSettings(O.some(siteSecret)))
        assertNone(session)
      }, Effect.scoped)
    )

    it.effect(
      "distinguishes missing and short secrets from a valid secret",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError, BetterAuth> {
        const auth = yield* BetterAuth
        const read = auth.session(new Headers())
        const missing = yield* read.pipe(withWorkerSettings(O.none()), Effect.scoped, Effect.exit)
        assertSuccess(
          Exit.findDefect(missing),
          Invariant.make({ message: BetterAuthConfigError.make({ problem: "MissingSecret" }).message })
        )
        const short = yield* read.pipe(withWorkerSettings(O.some("short")), Effect.scoped, Effect.exit)
        assertSuccess(
          Exit.findDefect(short),
          Invariant.make({ message: BetterAuthConfigError.make({ problem: "ShortSecret" }).message })
        )
        const valid = yield* read.pipe(withWorkerSettings(O.some(siteSecret)), Effect.scoped)
        assertNone(valid)
      })
    )

    it.effect(
      "answers every sign-in request of its own with 404",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, BetterAuthError, BetterAuth> {
        const auth = yield* BetterAuth
        const response = yield* auth.handle(new Request("http://model/api/auth/sign-in/email", { method: "POST" }))
        expect(response.status).toBe(404)
      })
    )
  }
)
