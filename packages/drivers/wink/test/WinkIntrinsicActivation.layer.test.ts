import { it } from "@effect/vitest"
import { assertTrue, strictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { vi } from "vitest"
import model from "wink-eng-lite-web-model"
import winkNlp from "wink-nlp"

import { WinkEngineLive } from "@beep/wink/Wink"
import { WinkIntrinsicNounActivationError, WinkIntrinsicNounActivationReason } from "@beep/wink/WinkIntrinsicNoun"

const observed = { constructorCalls: 0 }

vi.mock("wink-nlp", { spy: true })

it.effect(
  "the actual live engine layer preserves an uncaptured-core activation refusal",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const actual = yield* Effect.promise(() => vi.importActual<typeof import("wink-nlp")>("wink-nlp"))
    vi.mocked(winkNlp).mockImplementation(() => {
      observed.constructorCalls++
      return actual.default(model)
    })
    const result = yield* WinkEngineLive.pipe(Layer.build, Effect.result, Effect.scoped)
    strictEqual(
      observed.constructorCalls,
      1,
      "the protocol-negative SDK ignores the adapter, yet the pinned SDK and model construct once"
    )
    const refusedForTheCore = Result.getFailure(result).pipe(
      O.exists(
        (failure) =>
          S.is(WinkIntrinsicNounActivationError)(failure) &&
          WinkIntrinsicNounActivationReason.is.CoreOwner(failure.reason) &&
          failure.cause === "fixed engine did not construct exactly one core"
      )
    )
    assertTrue(refusedForTheCore)
  })
)
