/**
 * A hook written as an Effect answers Better Auth with its value, and its refusal is the `APIError` Better Auth turns
 * into a 403 with the same sentence: any other rejection would reach the person as a 500.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as References from "effect/References"
import * as S from "effect/Schema"

import { APIError } from "better-auth/api"

import { HookRefused, hookWith, makeHook } from "@beep/better-auth/Hooks"

import { $BetterAuthId } from "../src/internal/identity.ts"

const $I = $BetterAuthId.create("BetterAuthHooksTest")

class HookRejection extends S.TaggedError<HookRejection, { readonly brand: unique symbol }>()(
  "HookRejection",
  { cause: S.Defect({ includeStack: true }).pipe(S.annotateKey({ description: "The original rejected value" })) },
  $I.annoteError<HookRejection>("HookRejection", { description: "The rejection captured from a Better Auth hook" })
) {}

describe("a Better Auth hook as an Effect", () => {
  it.effect(
    "answers with the Effect's value",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const answer = yield* Effect.promise(() => hookWith(Context.empty())(Effect.succeed({ data: { name: "Dana" } })))
      expect(answer).toEqual({ data: { name: "Dana" } })
    })
  )

  it.effect(
    "rejects a refusal as Better Auth's FORBIDDEN with the sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const refusal = HookRefused.make({ message: "New accounts are closed." })
      const { cause: rejected } = yield* Effect.flip(
        Effect.tryPromise({
          try: () => hookWith(Context.empty())(refusal.pipe(Effect.fail)),
          catch: (cause) => HookRejection.make({ cause })
        })
      )
      expect(rejected).toBeInstanceOf(APIError)
      expect(rejected).toMatchObject({ status: "FORBIDDEN", statusCode: 403, message: "New accounts are closed." })
    })
  )

  it.effect(
    "runs each hook on the services of the construction that made it, not Effect's default runtime",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const level = Effect.service(References.MinimumLogLevel)
      const hook = yield* makeHook.pipe(Effect.provideService(References.MinimumLogLevel, "Error"))
      const captured = yield* Effect.promise(() => hook(level))
      const bare = yield* Effect.promise(() => hookWith(Context.empty())(level))
      expect(captured).toBe("Error")
      expect(bare).toBe("Info")
    })
  )
})
