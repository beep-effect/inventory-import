import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as TestSchema from "effect/testing/TestSchema"

import { SearchText } from "../src/values/SearchText.value.ts"

describe("search text", () => {
  it.effect(
    "reads text as it is, a finite number as its digits, and anything else as no text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const decoding = new TestSchema.Asserts(SearchText).decoding()
      yield* decoding.succeedEffect("Oak foam", "Oak foam")
      yield* decoding.succeedEffect(12.5, "12.5")
      yield* decoding.succeedEffect(null, "")
    })
  )

  it("reads a cell or a search that is neither text nor a number as no text", () => {
    expect(SearchText.fromUnknown("SHH-9574")).toBe("SHH-9574")
    expect(SearchText.fromUnknown(40)).toBe("40")
    expect(SearchText.fromUnknown(Number.NaN)).toBe("")
    expect(SearchText.fromUnknown(undefined)).toBe("")
    expect(SearchText.fromUnknown({ text: "x" })).toBe("")
  })
})
