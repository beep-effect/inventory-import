/**
 * A hook written as an Effect answers Better Auth with its value, and its refusal is the `APIError` Better Auth turns
 * into a 403 with the same sentence: any other rejection would reach the person as a 500.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { APIError } from "better-auth/api"

import { HookRefused, hook } from "@beep/better-auth/Hooks"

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
      const answer = yield* Effect.promise(() => hook(Effect.succeed({ data: { name: "Dana" } })))
      expect(answer).toEqual({ data: { name: "Dana" } })
    })
  )

  it.effect(
    "rejects a refusal as Better Auth's FORBIDDEN with the sentence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const refusal = HookRefused.make({ message: "New accounts are closed." })
      const { cause: rejected } = yield* Effect.flip(
        Effect.tryPromise({
          try: () => hook(refusal.pipe(Effect.fail)),
          catch: (cause) => HookRejection.make({ cause })
        })
      )
      expect(rejected).toBeInstanceOf(APIError)
      expect(rejected).toMatchObject({ status: "FORBIDDEN", statusCode: 403, message: "New accounts are closed." })
    })
  )
})
