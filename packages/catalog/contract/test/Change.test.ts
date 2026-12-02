import { describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as TestSchema from "effect/testing/TestSchema"

import { ChangeHowWords } from "@inventory/catalog-contract/Import/values/Change.value"

describe("how a stored change came to stand", () => {
  it.effect(
    "reads the three sentences importChange.how holds, and nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const decoding = new TestSchema.Asserts(ChangeHowWords).decoding()
      yield* decoding.succeedEffect("applied by a rule")
      yield* decoding.succeedEffect("accepted a proposal")
      yield* decoding.succeedEffect("typed or chose a value")
      yield* decoding.failEffect("appliedByRule", "Expected ChangeHowWords")
    })
  )
})
