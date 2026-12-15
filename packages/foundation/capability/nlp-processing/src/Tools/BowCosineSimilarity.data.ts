/**
 * The `BowCosineSimilarity` tool: the cosine similarity of two texts' bag-of-words term frequencies.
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

class BowCosineSimilarityParameters extends S.Opaque<
  BowCosineSimilarityParameters,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    text1: S.String.annotateKey({ description: "First text to compare", examples: ["Cats are wonderful pets."] }),
    text2: S.String.annotateKey({
      description: "Second text to compare",
      examples: ["Felines make great companions."]
    })
  }).pipe(
    $I.annotate("BowCosineSimilarityParameters", {
      description: "Inputs required to compute bag-of-words cosine similarity between two texts."
    })
  )
) {}

class BowCosineSimilaritySuccess extends S.Opaque<BowCosineSimilaritySuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    method: S.tag(SimilarityMethod.Enum.BowCosine).annotateKey({ description: "The similarity method used" }),
    score: UnitInterval.annotateKey({ description: "Similarity score from 0 (unrelated) to 1 (identical)" })
  }).pipe(
    $I.annotate("BowCosineSimilaritySuccess", {
      description: "Bag-of-words cosine similarity score for two text inputs."
    })
  )
) {}

/**
 * The agent-facing tool contract for comparing two texts by bag-of-words cosine similarity.
 *
 * **When to use**
 *
 * When exact lexical overlap matters more than corpus-weighted BM25 similarity, such as duplicate detection or
 * keyword-overlap checks.
 *
 * @category constants
 */
export const BowCosineSimilarity = Tool.make("BowCosineSimilarity", {
  description:
    "Compute cosine similarity using bag-of-words term frequencies. Returns a score from 0 (unrelated) to 1 (identical token distribution).",
  failure: AiToolError,
  failureMode: "return",
  parameters: BowCosineSimilarityParameters,
  success: S.toEncoded(BowCosineSimilaritySuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
