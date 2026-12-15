/**
 * The `TextSimilarity` tool: score how alike two texts are with BM25 vectors and cosine similarity.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { UnitInterval } from "@beep/schema/UnitInterval"

import { SimilarityMethod } from "../Core/Similarity.schema.ts"
import { $I } from "../internal/identity.ts"
import { AiToolError } from "./_schemas.schema.ts"

class TextSimilarityParameters extends S.Opaque<TextSimilarityParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    text1: S.String.annotateKey({
      description: "First text to compare",
      examples: ["Cats are wonderful pets."]
    }),
    text2: S.String.annotateKey({
      description: "Second text to compare",
      examples: ["Felines make great companions."]
    })
  }).pipe(
    $I.annotate("TextSimilarityParameters", {
      description: "Inputs required to compute cosine similarity between two texts."
    })
  )
) {}

class TextSimilaritySuccess extends S.Opaque<TextSimilaritySuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    method: S.tag(SimilarityMethod.Enum.VectorCosine).annotateKey({
      description: "The similarity method used"
    }),
    score: UnitInterval.annotateKey({
      description: "Similarity score from 0 (unrelated) to 1 (identical)"
    })
  }).pipe(
    $I.annotate("TextSimilaritySuccess", {
      description: "Cosine similarity score for two text inputs."
    })
  )
) {}

/**
 * The agent-facing tool contract for scoring two texts with BM25 vectorization and cosine similarity.
 *
 * **Details**
 *
 * The score runs from 0 (unrelated) to 1 (identical).
 *
 * @category constants
 */
export const TextSimilarity = Tool.make("TextSimilarity", {
  description:
    "Compute similarity between two texts using BM25 vectorization and cosine similarity. Returns a score from 0 (unrelated) to 1 (identical).",
  failure: AiToolError,
  failureMode: "return",
  parameters: TextSimilarityParameters,
  success: S.toEncoded(TextSimilaritySuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
