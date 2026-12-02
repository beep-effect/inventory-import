/**
 * Confirm's digest fails only when our own code is wrong, so each failure is a defect named at its stage, never an
 * error a caller is asked to handle: `digestOf` and `prepareConfirm` carry no `Invariant` in their error channel
 * (goals/package-quality-loop/held.md, `ConfirmDigest.rules.ts:150`; shortlist answer 24).
 *
 * @packageDocumentation
 */

import { describe, it, vi } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"

import { digestOf } from "@inventory/catalog-domain/Confirm/ConfirmDigest.rules"
import type { Digest } from "@inventory/catalog-domain/Import/values/Digest.value"
import { Invariant } from "@inventory/kernel/Invariant"

describe("Confirm's digest", () => {
  it.effect(
    "dies naming the hashing stage when the hash fails, and asks no caller to handle it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, void> {
      // The type says it: a digest that cannot fail as an error.
      const digest: Effect.Effect<Digest> = digestOf([])
      const refused = vi.spyOn(crypto.subtle, "digest").mockRejectedValueOnce("refused")
      const failed = yield* digest.pipe(Effect.asVoid, Effect.sandbox, Effect.flip)
      refused.mockRestore()
      assertSuccess(
        Cause.findDefect(failed),
        Invariant.make({ message: "Confirm.digestOf: the confirm picture could not be hashed" })
      )
    })
  )
})
