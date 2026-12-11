import { describe, expect, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"

import type { PreimageMintError } from "@beep/jsonc/Mint"
import { QuoteKey, QuoteNormalization, mintQuoteKey, normalizeQuote } from "@beep/text/QuoteKey"

import { citationQuoteKey } from "./support/goldens.ts"

const normalization: QuoteNormalization = "nfkc-dehyphenate/v1"
const keyOf = (quote: string) => mintQuoteKey(quote, normalization)

describe("@beep/text QuoteKey", () => {
  it("normalizes a quote with NFKC, then removes in-word hyphen breaks", () => {
    expect(normalizeQuote("ﬁ-\nnal", normalization)).toBe("final")
    expect(normalizeQuote(normalization)("①")).toBe("1")
    expect(normalizeQuote("Claim-\nOne", normalization)).toBe("Claim-\nOne")
    assertTrue(S.is(QuoteNormalization)("nfkc-dehyphenate/v1"))
    assertFalse(S.is(QuoteNormalization)("Nfkc"))
  })
})

it.layer(Digest.layerWebCrypto)("@beep/text QuoteKey minting", (it) => {
  it.effect(
    "mints the golden key and one key for spellings that normalize alike",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PreimageMintError, Digest.Digest> {
      const golden = yield* keyOf("1 U.S. 1")
      expect(golden).toBe(citationQuoteKey)
      const spellings = yield* Effect.forEach(["final", "ﬁnal", "fi-\nnal", "ﬁ-\r\nnal"], keyOf, { concurrency: 1 })
      expect(HashSet.size(HashSet.fromIterable(spellings))).toBe(1)
      expect(A.every(spellings, S.is(QuoteKey))).toBe(true)
      const capitalized = yield* keyOf("Final")
      expect(
        HashSet.has(HashSet.fromIterable(spellings), capitalized),
        "case is not folded: another passage, another key"
      ).toBe(false)
    })
  )

  it.effect(
    "fails with a schema error on a quote that holds a lone surrogate",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, QuoteKey, Digest.Digest> {
      const error = yield* Effect.flip(keyOf("a\udc00"))
      assertTrue(S.isSchemaError(error))
    })
  )
})
