/**
 * The `CorpusStats` tool: a learned corpus's vocabulary, IDF values and optional document-term matrix.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "../internal/identity.ts"
import { PosInt } from "../internal/posInt.ts"
import { AiCorpusStats, AiToolError } from "./_schemas.schema.ts"

class CorpusStatsParameters extends S.Opaque<CorpusStatsParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    corpusId: S.String.check(S.isMinLength(1)).annotateKey({
      description: "Corpus identifier returned by CreateCorpus"
    }),
    includeIdf: S.optionalKey(S.Boolean).annotateKey({ description: "Include sorted IDF values in the output" }),
    includeMatrix: S.optionalKey(S.Boolean).annotateKey({
      description: "Include the document-term matrix in the output"
    }),
    topIdfTerms: S.optionalKey(PosInt).annotateKey({
      description: "When includeIdf=true, maximum number of top-IDF terms to return"
    })
  }).pipe(
    $I.annotate("CorpusStatsParameters", {
      description: "Inputs used to inspect corpus internals and optional matrix details."
    })
  )
) {}

/**
 * The agent-facing tool contract for inspecting a learned corpus' vocabulary and vector statistics.
 *
 * **When to use**
 *
 * For diagnostics, explainability, or retrieval tuning when a caller needs IDF values, vocabulary size, and optional
 * matrix details.
 *
 * @category constants
 */
export const CorpusStats = Tool.make("CorpusStats", {
  description: "Inspect corpus internals such as vocabulary, IDF values, and optional document-term matrix.",
  failure: AiToolError,
  failureMode: "return",
  parameters: CorpusStatsParameters,
  success: S.toEncoded(AiCorpusStats)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
