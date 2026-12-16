import { expect, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import { rangeIn } from "@beep/text/Arbitrary"
import { Anchored } from "@beep/text/Occurrence"
import { OffsetUnit, Position, convertPosition, slicePosition } from "@beep/text/OffsetUnit"
import type { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
import { TextAnchor } from "@beep/text/TextAnchor"
import type { VerifiedTextAnchor, VerifiedTextAnchorError } from "@beep/text/VerifiedTextAnchor"
import { VerifyTextAnchorInput, verifyTextAnchor } from "@beep/text/VerifiedTextAnchor"

import { fcRuns } from "./support/fcRuns.ts"
import { anchoredCase } from "./support/generators.ts"
import { citationSource, citationText, firstCitation } from "./support/goldens.ts"

const runs = { arbitrary: fcRuns(100) }

const verify: {
  (source: SourceTextIdentity, sourceText: string): (anchor: TextAnchor) => ReturnType<typeof verifyTextAnchor>
  (anchor: TextAnchor, source: SourceTextIdentity, sourceText: string): ReturnType<typeof verifyTextAnchor>
} = dual(3, (anchor: TextAnchor, source: SourceTextIdentity, sourceText: string) =>
  verifyTextAnchor(VerifyTextAnchorInput.make({ anchor, expectedSource: source, source, sourceText }))
)

const sameWidthOtherQuote = (quote: string): string => {
  const width = Str.length(quote)
  const xs = Str.repeat(width)("x")
  return xs === quote ? Str.repeat(width)("y") : xs
}

it.layer(Digest.layerWebCrypto, { timeout: "10 seconds" })("@beep/text TextAnchor laws", (it) => {
  it.effect.prop(
    "L1-1 slicing the text at a position yields the quote",
    [anchoredCase],
    Effect.fnUntraced(function* ([{ text, boundaries, range, source, anchored }]): Effect.fn.Return<
      void,
      VerifiedTextAnchorError,
      Digest.Digest
    > {
      const verified = yield* verify(anchored.receipt.anchor, source, text)
      expect(verified.anchor).toEqual(anchored.receipt.anchor)
      const quote = Anchored.quote(anchored)
      assertSuccess(slicePosition(Anchored.range(anchored), text), quote)
      for (const unit of OffsetUnit.literals) {
        const sameRangeFromGeneratorBoundaries = Position.make({ unit, ...rangeIn(boundaries[unit])(range) })
        assertSuccess(slicePosition(sameRangeFromGeneratorBoundaries, text), quote)
        assertSuccess(convertPosition(Anchored.range(anchored), unit, text), sameRangeFromGeneratorBoundaries)
      }
    }),
    runs
  )

  it.effect.prop(
    "L1-1 a quote of the right width and the wrong text is refused as a quote mismatch",
    [anchoredCase],
    Effect.fnUntraced(function* ([{ text, source, anchored }]): Effect.fn.Return<
      void,
      VerifiedTextAnchor,
      Digest.Digest
    > {
      const { startChar, endChar, quote } = anchored.receipt.anchor
      const forged = TextAnchor.make({ startChar, endChar, quote: sameWidthOtherQuote(quote) })
      const error = yield* Effect.flip(verify(forged, source, text))
      expect(error.reason).toBe("QuoteMismatch")
    }),
    runs
  )

  it.effect(
    "L1-1 the golden anchor after an astral character slices to its quote in every unit",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      VerifiedTextAnchor | VerifiedTextAnchorError,
      Digest.Digest
    > {
      const text = citationText
      const source = citationSource
      yield* verify(firstCitation.receipt.anchor, source, text)
      assertSuccess(slicePosition(Anchored.range(firstCitation), text), "1 U.S. 1")
      assertSuccess(slicePosition(Position.make({ unit: "UnicodeCodePoint", start: 2, end: 10 }), text), "1 U.S. 1")
      assertSuccess(slicePosition(Position.make({ unit: "Utf8Byte", start: 5, end: 13 }), text), "1 U.S. 1")
      const forged = TextAnchor.make({ startChar: 3, endChar: 11, quote: "1 U.S. 2" })
      expect((yield* Effect.flip(verify(forged, source, text))).reason).toBe("QuoteMismatch")
    })
  )
})
