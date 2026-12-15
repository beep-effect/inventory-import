/**
 * The `BagOfWords` tool: a bag-of-words term-frequency table of a text.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "../internal/identity.ts"
import { AiNGram, AiToolError } from "./_schemas.schema.ts"

class BagOfWordsParameters extends S.Opaque<BagOfWordsParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({
      description: "The text to compute a bag-of-words term-frequency table from",
      examples: ["the cat sat on the mat"]
    })
  }).pipe(
    $I.annotate("BagOfWordsParameters", {
      description: "Text input used to compute a bag-of-words term-frequency table."
    })
  )
) {}

class BagOfWordsSuccess extends S.Opaque<BagOfWordsSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    terms: S.Array(AiNGram).annotateKey({ description: "Each term with its count" }),
    totalTerms: S.Natural.annotateKey({ description: "Number of terms counted" }),
    uniqueTerms: S.Natural.annotateKey({ description: "Number of distinct terms" })
  }).pipe(
    $I.annotate("BagOfWordsSuccess", {
      description: "Bag-of-words term-frequency table with total and unique term counts."
    })
  )
) {}

/**
 * The agent-facing tool contract for computing a bag-of-words term-frequency table from text.
 *
 * **When to use**
 *
 * When a caller needs normalized term counts for matching, feature generation, or lightweight relevance scoring.
 *
 * @category constants
 */
export const BagOfWords = Tool.make("BagOfWords", {
  description: "Compute a bag-of-words term-frequency table from text.",
  failure: AiToolError,
  failureMode: "return",
  parameters: BagOfWordsParameters,
  success: S.toEncoded(BagOfWordsSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
