import { describe, it } from "@effect/vitest"
import { assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { Tokenization, TokenizationError } from "@beep/nlp-processing/Core/Tokenization"
import { sentences, tokenCount, tokenize, tokenizeToDocument } from "@beep/nlp-processing/Core/Tokenization"
import { Position } from "@beep/text/OffsetUnit"
import { WinkTokenizationLive } from "@beep/wink/WinkTokenization"

const sample = "Ada wrote code. Grace debugged it."

describe("WinkTokenization", () => {
  it.layer(WinkTokenizationLive, { timeout: "30 seconds" })("tokenizes text with lemma and position metadata", (it) => {
    it.effect(
      "tokenizes text with lemma and position metadata",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, TokenizationError, Tokenization> {
        const tokens = yield* tokenize("Ada Lovelace wrote the first algorithm.")
        const first = A.head(tokens)

        strictEqual(A.length(tokens), 7)
        assertSome(
          O.map(first, (token) => token.text),
          "Ada"
        )
        first.pipe(
          O.exists((token) => O.isSome(token.pos)),
          assertTrue
        )
        assertSome(
          O.map(first, (token) => token.span),
          Position.make({ end: 3, start: 0, unit: "Utf16CodeUnit" })
        )
        assertSome(
          O.map(A.get(tokens, 6), (token) => token.text),
          "."
        )
      })
    )
  })

  it.layer(WinkTokenizationLive, { timeout: "30 seconds" })(
    "builds sentences and documents from the live layer",
    (it) => {
      it.effect(
        "builds sentences and documents from the live layer",
        Effect.fnUntraced(function* (): Effect.fn.Return<void, TokenizationError, Tokenization> {
          const [sentenceList, count, document] = yield* Effect.all(
            [sentences(sample), tokenCount(sample), tokenizeToDocument(sample)],
            { concurrency: 1 }
          )
          const sentenceTexts = A.map(sentenceList, (sentence) => sentence.text)

          deepStrictEqual(sentenceTexts, ["Ada wrote code.", "Grace debugged it."])
          strictEqual(count, 8)
          assertTrue(Str.startsWith("doc-")(document.id))
          strictEqual(document.sentenceCount, 2)
          strictEqual(document.tokenCount, 8)
          strictEqual(document.text, sample)
        })
      )
    }
  )

  it.layer(WinkTokenizationLive, { timeout: "30 seconds" })("takes token offsets from the original text", (it) => {
    it.effect(
      "takes token offsets from the original text",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, TokenizationError, Tokenization> {
        const text = `${Str.repeat(65_535)(" ")}Ada`
        const tokens = yield* tokenize(text)
        const located = A.map(tokens, (token): readonly [string, number, number] => [
          token.text,
          token.span.start,
          token.span.end
        ])

        deepStrictEqual(
          located,
          [["Ada", 65_535, 65_538]],
          "wink caps stored preceding spaces at 65,534, so offsets rebuilt from them would drift"
        )
      })
    )
  })
})
