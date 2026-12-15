import { it } from "@effect/vitest"
import { assertTrue, strictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { vi } from "vitest"

import { WinkEngineLive } from "@beep/wink/Wink"
import { WinkIntrinsicNounActivationError, WinkIntrinsicNounActivationReason } from "@beep/wink/WinkIntrinsicNoun"

const observed = vi.hoisted(() => ({ constructorCalls: 0 }))

vi.mock("wink-nlp", (importOriginal) =>
  Promise.all([importOriginal<typeof import("wink-nlp")>(), import("wink-eng-lite-web-model")]).then(
    ([actual, { default: model }]) => ({
      ...actual,
      default: () => {
        observed.constructorCalls++
        return actual.default(model)
      }
    })
  )
)

it.effect(
  "the actual live engine layer preserves an uncaptured-core activation refusal",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const result = yield* WinkEngineLive.pipe(Layer.build, Effect.result, Effect.scoped)
    strictEqual(
      observed.constructorCalls,
      1,
      "the protocol-negative SDK ignores the adapter, yet the pinned SDK and model construct once"
    )
    const refusedForTheCore = O.exists(
      Result.getFailure(result),
      (failure) =>
        failure instanceof WinkIntrinsicNounActivationError &&
        WinkIntrinsicNounActivationReason.is.CoreOwner(failure.reason) &&
        failure.cause === "fixed engine did not construct exactly one core"
    )
    assertTrue(refusedForTheCore)
  })
)
