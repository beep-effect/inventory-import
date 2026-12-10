import { assert, describe, expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { TextAnchor, isInternallyConsistent, isUtf16Boundary } from "@beep/text/TextAnchor"

import { fcRuns } from "./support/fcRuns.ts"

const TextAnchorArbitrary = Arbitrary.schema(TextAnchor)

describe("@beep/text TextAnchor", () => {
  it.effect(
    "decodes a well-formed anchor and re-slices the source text to the quote",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const source = "a claimed fact appears here"
      const anchor = yield* TextAnchor.decodeEffect({
        startChar: 0,
        endChar: 14,
        quote: "a claimed fact"
      })

      expect(anchor.quote).toBe("a claimed fact")
      expect(Str.slice(anchor.startChar, anchor.endChar)(source)).toBe(anchor.quote)
    })
  )

  it("recognizes zero, end, BMP, and whole-pair UTF-16 boundaries", () => {
    const sourceText = "A😀B"

    expect(isUtf16Boundary(sourceText, 0)).toBe(true)
    expect(isUtf16Boundary(sourceText, 1)).toBe(true)
    expect(isUtf16Boundary(sourceText, 3)).toBe(true)
    expect(isUtf16Boundary(sourceText, 4)).toBe(true)
    expect(isUtf16Boundary(sourceText, 2)).toBe(false)
    expect(isUtf16Boundary(sourceText, -1)).toBe(false)
    expect(isUtf16Boundary(sourceText, 5)).toBe(false)
    expect(isUtf16Boundary(sourceText, 1.5)).toBe(false)
  })

  it("rejects empty quotes and inconsistent widths at construction and decode", () => {
    expect(TextAnchor.is({ startChar: 0, endChar: 0, quote: "" })).toBe(false)
    expect(isInternallyConsistent({ startChar: 0, endChar: 4, quote: "fact" })).toBe(true)
    expect(isInternallyConsistent({ startChar: 0, endChar: 1, quote: "fabricated" })).toBe(false)
    expect(isInternallyConsistent({ startChar: 4, endChar: 0, quote: "fact" })).toBe(false)

    const mismatch = TextAnchor.decodeResult({ startChar: 0, endChar: 1, quote: "fabricated" })
    assertFailure(
      mismatch.pipe(
        Result.mapError((error) => {
          assert.instanceOf(error, S.SchemaError)
          return error.message
        })
      ),
      "Expected endChar - startChar to equal the non-empty quote's UTF-16 code-unit length."
    )

    const inverted = TextAnchor.decodeResult({ startChar: 4, endChar: 0, quote: "fact" })
    assertFailure(
      inverted.pipe(
        Result.mapError((error) => {
          assert.instanceOf(error, S.SchemaError)
          return error.message
        })
      ),
      "Expected endChar - startChar to equal the non-empty quote's UTF-16 code-unit length."
    )
  })

  it.prop(
    "round-trips schema-derived anchors through the encoded wire shape",
    [TextAnchorArbitrary],
    ([anchor]) => {
      const encoded = Result.getOrThrow(TextAnchor.encodeUnknownResult(anchor))
      const decoded = Result.getOrThrow(TextAnchor.decodeResult(encoded))

      expect(encoded).toEqual({
        startChar: anchor.startChar,
        endChar: anchor.endChar,
        quote: anchor.quote
      })
      expect(TextAnchor.isInternallyConsistent(anchor)).toBe(true)
      expect(TextAnchor.equivalence(decoded, anchor)).toBe(true)

      return true
    },
    { arbitrary: fcRuns(50) }
  )
})
