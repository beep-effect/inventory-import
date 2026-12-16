import { describe, it } from "@effect/vitest"
import { assertSome, assertTrue, notDeepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"

import { WinkEngine, WinkEngineLive } from "@beep/wink/Wink"
import { WinkEngineRef, WinkEngineRefLive } from "@beep/wink/WinkEngineRef"
import type { WinkEngineError, WinkEntityError, WinkTokenizationError } from "@beep/wink/WinkError"
import type { WinkIntrinsicNounActivationError } from "@beep/wink/WinkIntrinsicNoun"
import { CustomEntityExample, EntityGroupName, WinkEngineCustomEntities } from "@beep/wink/WinkModels"

const WinkEngineRefBundleLive = WinkEngineRefLive.pipe(Layer.provideMerge(WinkEngineLive))

const moneyEntities = WinkEngineCustomEntities.make({
  name: EntityGroupName.make("money"),
  patterns: [
    CustomEntityExample.make({
      mark: O.none(),
      name: "MONEY_PATTERN",
      patterns: ["[$]", "[100|200]"]
    })
  ]
})

describe("WinkEngineRef", () => {
  it.layer(WinkEngineRefBundleLive, { timeout: "30 seconds" })(
    "returns one shared ref instance per provided live layer",
    (it) => {
      it.effect(
        "returns one shared ref instance per provided live layer",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, never, WinkEngineRef> {
          const refService1 = yield* WinkEngineRef
          const refService2 = yield* WinkEngineRef
          const ref1 = refService1.getRef()
          const ref2 = refService2.getRef()

          strictEqual(ref1, ref2)

          const state1 = yield* Ref.get(ref1)
          const state2 = yield* Ref.get(ref2)

          strictEqual(state1.instanceId, state2.instanceId)
        })
      )
    }
  )

  it.layer(WinkEngineRefBundleLive, { timeout: "30 seconds" })(
    "tracks engine updates through the shared runtime ref",
    (it) => {
      it.effect(
        "tracks engine updates through the shared runtime ref",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          WinkEngineError | WinkEntityError | WinkIntrinsicNounActivationError | WinkTokenizationError,
          WinkEngine | WinkEngineRef
        > {
          const engine = yield* WinkEngine
          const refService = yield* WinkEngineRef
          const stateRef = refService.getRef()
          const initialState = yield* Ref.get(stateRef)

          yield* engine.learnCustomEntities(moneyEntities)

          const updatedState = yield* Ref.get(stateRef)
          const tokens = yield* engine.getWinkTokens("I have $100 today.")
          const tokenTexts = A.map(tokens, (token) => token.out())

          notDeepStrictEqual(updatedState.instanceId, initialState.instanceId)
          assertSome(updatedState.customEntities, moneyEntities)
          assertTrue(A.contains(tokenTexts, "$"))
        })
      )
    }
  )
})
