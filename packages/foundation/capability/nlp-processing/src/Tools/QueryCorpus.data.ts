/**
 * The `QueryCorpus` tool: rank the documents of a learned corpus session against a query, without relearning them.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { SimilarityMethod } from "../Core/Similarity.schema.ts"
import { $I } from "../internal/identity.ts"
import { PosInt } from "../internal/posInt.ts"
import { AiCorpusRankedDocument, AiToolError } from "./_schemas.schema.ts"

class QueryCorpusParameters extends S.Opaque<QueryCorpusParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    corpusId: S.String.check(S.isMinLength(1)).annotateKey({
      description: "Corpus identifier returned by CreateCorpus"
    }),
    includeText: S.optionalKey(S.Boolean).annotateKey({
      description: "Include source document text for each ranked result"
    }),
    query: S.String.annotateKey({
      description: "Query text to rank corpus documents against"
    }),
    topN: S.optionalKey(PosInt).annotateKey({
      description: "Maximum ranked results to return (default: all documents)"
    })
  }).pipe(
    $I.annotate("QueryCorpusParameters", {
      description: "Inputs required to query a previously learned corpus session."
    })
  )
) {}

class QueryCorpusSuccess extends S.Opaque<QueryCorpusSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    corpusId: S.String.annotateKey({
      description: "Corpus identifier used for the query."
    }),
    method: S.tag(SimilarityMethod.Enum.VectorCosine).annotateKey({
      description: "Similarity method used to rank corpus documents."
    }),
    query: S.String.annotateKey({
      description: "Original query text used for ranking."
    }),
    ranked: S.Array(AiCorpusRankedDocument).annotateKey({
      description: "Ranked documents returned from the corpus query."
    }),
    returned: S.Natural.annotateKey({
      description: "Number of ranked documents returned in this response."
    }),
    totalDocuments: S.Natural.annotateKey({
      description: "Total number of learned documents available in the corpus."
    })
  }).pipe(
    $I.annotate("QueryCorpusSuccess", {
      description: "Ranked corpus query results and result-count metadata."
    })
  )
) {}

/**
 * The agent-facing tool contract for querying a learned corpus session without relearning its documents.
 *
 * **When to use**
 *
 * After `LearnCorpus`, when the caller needs vector-ranked corpus results, optionally with each matched document's
 * source text.
 *
 * @category constants
 */
export const QueryCorpus = Tool.make("QueryCorpus", {
  description: "Query a learned corpus session and return vector-ranked results without relearning.",
  failure: AiToolError,
  failureMode: "return",
  parameters: QueryCorpusParameters,
  success: S.toEncoded(QueryCorpusSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
