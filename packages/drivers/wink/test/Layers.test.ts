import { describe, it } from "@effect/vitest"
import { assertTrue, strictEqual } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"

import type { Tokenization, TokenizationError } from "@beep/nlp-processing/Core/Tokenization"
import { tokenCount } from "@beep/nlp-processing/Core/Tokenization"
import { WinkEngine } from "@beep/wink/Wink"
import type { WinkEngineError } from "@beep/wink/WinkError"
import { WinkLayerAllLive } from "@beep/wink/WinkLayer"

describe("Layers", () => {
  it.layer(WinkLayerAllLive, { timeout: "30 seconds" })(
    "provides the wink driver bundle with engine and tokenization access",
    (it) => {
      it.effect(
        "provides the wink driver bundle with engine and tokenization access",
        Effect.fnUntraced(function* (): Effect.fn.Return<
          void,
          TokenizationError | WinkEngineError,
          Tokenization | WinkEngine
        > {
          const engine = yield* WinkEngine
          const count = yield* tokenCount("Ada wrote code.")
          const its = yield* engine.its
          strictEqual(count, 4)
          assertTrue(P.isObject(its))
        })
      )
    }
  )
})
