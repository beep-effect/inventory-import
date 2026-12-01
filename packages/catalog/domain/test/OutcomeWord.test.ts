import { describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as TestSchema from "effect/testing/TestSchema"

import { OutcomeWord } from "@inventory/catalog-domain/Import/values/OutcomeWord.value"

describe("the five outcome words the spans and the metric count rows by", () => {
  it.effect(
    "reads each of the five, and nothing else",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const decoding = new TestSchema.Asserts(OutcomeWord).decoding()
      for (const word of ["ready", "needs_a_decision", "cannot_import", "left_out", "already_there"]) {
        yield* decoding.succeedEffect(word)
      }
      yield* decoding.failEffect("needs a decision", "Expected OutcomeWord")
    })
  )
})
