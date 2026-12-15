/**
 * The `CreateCorpus` tool: a new stateful BM25-style corpus session, learned incrementally across tool calls.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { UnitInterval } from "@beep/schema/UnitInterval"

import { BM25Norm, PositiveNumber } from "../Core/Vectorization.schema.ts"
import { $I } from "../internal/identity.ts"
import { AiCorpusSummary, AiToolError } from "./_schemas.schema.ts"

class CreateCorpusBM25Config extends S.Opaque<CreateCorpusBM25Config, { readonly brand: unique symbol }>()(
  S.Struct({
    b: S.optionalKey(UnitInterval).annotateKey({
      description: "Document length normalization parameter in the inclusive range [0, 1]."
    }),
    k: S.optionalKey(PositiveNumber).annotateKey({
      description: "Inverse-document-frequency saturation parameter. Must be greater than 0."
    }),
    k1: S.optionalKey(PositiveNumber).annotateKey({
      description: "Term-frequency saturation parameter. Must be greater than 0."
    }),
    norm: S.optionalKey(BM25Norm).annotateKey({ description: "Optional vector normalization mode override." })
  }).pipe($I.annotate("CreateCorpusBM25Config", { description: "Optional BM25 overrides for a new corpus session." }))
) {}

class CreateCorpusParameters extends S.Opaque<CreateCorpusParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    bm25Config: S.optionalKey(CreateCorpusBM25Config).annotateKey({
      description: "Optional BM25 overrides. Omitted fields use defaults."
    }),
    corpusId: S.optionalKey(S.String.check(S.isMinLength(1))).annotateKey({
      description: "Optional stable corpus identifier. If omitted, a generated id is returned."
    })
  }).pipe(
    $I.annotate("CreateCorpusParameters", {
      description: "Inputs required to create a new stateful BM25-style corpus session."
    })
  )
) {}

/**
 * The agent-facing tool contract for creating a stateful BM25-style corpus session.
 *
 * **When to use**
 *
 * Before `LearnCorpus`, `QueryCorpus`, or `CorpusStats`, when the caller needs a reusable in-memory corpus with
 * optional BM25 parameter overrides.
 *
 * @category constants
 */
export const CreateCorpus = Tool.make("CreateCorpus", {
  description: "Create a stateful BM25-style corpus session that can be learned incrementally across tool calls.",
  failure: AiToolError,
  failureMode: "return",
  parameters: CreateCorpusParameters,
  success: S.toEncoded(AiCorpusSummary)
}).annotateMerge(
  Context.make(Tool.Readonly, false).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, false),
    Context.add(Tool.OpenWorld, false)
  )
)
