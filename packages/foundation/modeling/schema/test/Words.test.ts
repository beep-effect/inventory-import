/**
 * `Words`: a setting's text read as its words, split at commas and white space and lower-cased, so a list typed
 * with stray spaces, a trailing comma or capitals reads as the words a person meant, in the order they wrote them.
 *
 * @packageDocumentation
 */

import { Words } from "@beep/schema/Words"
import { describe, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as TestSchema from "effect/testing/TestSchema"

const asserts = new TestSchema.Asserts(Words)

describe("Words", () => {
  it.effect(
    "splits at every run of commas and white space, lower-cased, with no empty word",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const decoding = asserts.decoding()
      yield* decoding.succeedEffect("", [])
      yield* decoding.succeedEffect(" ,\t\n ", [])
      yield* decoding.succeedEffect("OPEN", ["open"])
      yield* decoding.succeedEffect(" Ana@Example.test,, ben@example.test ", ["ana@example.test", "ben@example.test"])
      yield* decoding.succeedEffect("a@x.test b@x.test c@x.test,d", ["a@x.test", "b@x.test", "c@x.test", "d"])
    })
  )

  it.effect("writes the words back joined by commas", () =>
    asserts.encoding().succeedEffect(["ana@example.test", "open"], "ana@example.test,open")
  )

  it("generates only valid values", () => {
    asserts.arbitrary().verifyGeneration()
  })

  it.effect("reads back the words it wrote", () => asserts.verifyRoundTripEffect())
})
