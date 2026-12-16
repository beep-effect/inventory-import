/**
 * The `RankByRelevance` tool: rank candidate texts by their relevance to a query.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { PosInt } from "@beep/schema/PosInt"

import { $I } from "../internal/identity.ts"
import { readOnlyToolHints } from "../internal/toolHints.ts"
import { AiRankedText, AiToolError } from "./_schemas.schema.ts"

const RankByRelevanceCandidateText = S.String.pipe(
  $I.annotate("RankByRelevanceCandidateText", {
    description: "Candidate text to rank against a query."
  })
)

class RankByRelevanceParameters extends S.Opaque<RankByRelevanceParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    query: S.String.annotateKey({
      description: "Query to rank texts against",
      examples: ["cats and kittens"]
    }),
    texts: S.Array(RankByRelevanceCandidateText).annotateKey({
      description: "Candidate texts",
      examples: [["Cats are playful", "Quantum computing advances"]]
    }),
    topN: S.optionalKey(PosInt).annotateKey({
      description: "Maximum number of ranked results to return (default: all texts)",
      examples: [PosInt.make(3), PosInt.make(5), PosInt.make(10)]
    })
  }).pipe(
    $I.annotate("RankByRelevanceParameters", {
      description: "Inputs required to rank multiple candidate texts against a query."
    })
  )
) {}

class RankByRelevanceSuccess extends S.Opaque<RankByRelevanceSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    ranked: S.Array(AiRankedText),
    returned: S.Natural,
    totalTexts: S.Natural
  }).pipe(
    $I.annotate("RankByRelevanceSuccess", {
      description: "Ranked relevance results and source-text count metadata."
    })
  )
) {}

/**
 * The agent-facing tool contract for ranking candidate texts by relevance to a query.
 *
 * **When to use**
 *
 * For one-shot retrieval over an in-memory candidate list when a persistent corpus is unnecessary.
 *
 * @category constants
 */
export const RankByRelevance = Tool.make("RankByRelevance", {
  description: "Rank an array of texts by relevance to a query using vectorized similarity.",
  failure: AiToolError,
  failureMode: "return",
  parameters: RankByRelevanceParameters,
  success: S.toEncoded(RankByRelevanceSuccess)
}).annotateMerge(readOnlyToolHints)
