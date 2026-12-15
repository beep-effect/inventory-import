/**
 * The `TverskySimilarity` tool: score the asymmetric set similarity of two texts with the Tversky index.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { UnitInterval } from "@beep/schema/UnitInterval"

import { SimilarityMethod } from "../Core/Similarity.schema.ts"
import { $I } from "../internal/identity.ts"
import { AiToolError } from "./_schemas.schema.ts"

const alphaDefault = UnitInterval.make(0.5)
const betaDefault = UnitInterval.make(0.5)

class TverskySimilarityParameters extends S.Opaque<TverskySimilarityParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    alpha: UnitInterval.pipe(
      S.annotateKey({
        description: "Weight for terms present in text1 but absent in text2 (default: 0.5)"
      }),
      S.withConstructorDefault(Effect.succeed(alphaDefault)),
      S.withDecodingDefaultTypeKey(Effect.succeed(alphaDefault))
    ),
    beta: UnitInterval.pipe(
      S.annotateKey({
        description: "Weight for terms present in text2 but absent in text1 (default: 0.5)"
      }),
      S.withConstructorDefault(Effect.succeed(betaDefault)),
      S.withDecodingDefaultTypeKey(Effect.succeed(betaDefault))
    ),
    text1: S.String.annotateKey({
      description: "First text to compare",
      examples: ["alpha beta gamma"]
    }),
    text2: S.String.annotateKey({
      description: "Second text to compare",
      examples: ["alpha beta"]
    })
  }).pipe(
    $I.annotate("TverskySimilarityParameters", {
      description: "Inputs required to compute asymmetric set similarity between two texts."
    })
  )
) {}

class TverskySimilaritySuccess extends S.Opaque<TverskySimilaritySuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    alpha: UnitInterval.annotateKey({
      description: "Applied alpha parameter"
    }),
    beta: UnitInterval.annotateKey({
      description: "Applied beta parameter"
    }),
    method: S.tag(SimilarityMethod.Enum.SetTversky).annotateKey({
      description: "The similarity method used"
    }),
    score: UnitInterval.annotateKey({
      description: "Similarity score from 0 (no overlap) to 1 (identical sets)"
    })
  }).pipe(
    $I.annotate("TverskySimilaritySuccess", {
      description: "Asymmetric Tversky similarity score and applied parameter values."
    })
  )
) {}

/**
 * The agent-facing tool contract for the asymmetric Tversky set similarity of two texts.
 *
 * **When to use**
 *
 * For containment-style comparisons, where the terms of one text matter more than the other's (`alpha` and `beta`
 * weigh the terms only one side holds; both default to 0.5).
 *
 * @category constants
 */
export const TverskySimilarity = Tool.make("TverskySimilarity", {
  description:
    "Compute asymmetric set similarity between two texts using the Tversky index. Useful for containment-style comparisons.",
  failure: AiToolError,
  failureMode: "return",
  parameters: TverskySimilarityParameters,
  success: S.toEncoded(TverskySimilaritySuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
