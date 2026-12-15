/**
 * The `ChunkBySentences` tool: a text split into chunks that keep sentence boundaries.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "../internal/identity.ts"
import { PosInt } from "../internal/posInt.ts"
import { AiSentenceChunk, AiToolError } from "./_schemas.schema.ts"

class ChunkBySentencesParameters extends S.Opaque<ChunkBySentencesParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    maxChunkChars: PosInt.annotateKey({
      description:
        "Target maximum number of characters per chunk. If a single sentence exceeds this, it is returned as its own chunk.",
      examples: [PosInt.make(500), PosInt.make(1200), PosInt.make(2000)]
    }),
    text: S.String.annotateKey({
      description: "The text to chunk",
      examples: ["First sentence. Second sentence. Third sentence. Fourth sentence."]
    })
  }).pipe(
    $I.annotate("ChunkBySentencesParameters", {
      description: "Inputs required to split text into sentence-aligned chunks."
    })
  )
) {}

class ChunkBySentencesSuccess extends S.Opaque<ChunkBySentencesSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    chunkCount: S.Natural.annotateKey({ description: "Number of chunks" }),
    chunks: S.Array(AiSentenceChunk).annotateKey({ description: "The chunks in document order" }),
    originalSentenceCount: S.Natural.annotateKey({ description: "Number of sentences in the source text" })
  }).pipe(
    $I.annotate("ChunkBySentencesSuccess", {
      description: "Sentence-aligned text chunks and their source sentence counts."
    })
  )
) {}

/**
 * The agent-facing tool contract for splitting text into chunks that preserve sentence boundaries.
 *
 * **When to use**
 *
 * For retrieval, summarization, or prompt-packing workflows that need bounded chunks without cutting through
 * detected sentences.
 *
 * @category constants
 */
export const ChunkBySentences = Tool.make("ChunkBySentences", {
  description: "Split text into sentence-aligned chunks, targeting a maximum character size per chunk.",
  failure: AiToolError,
  failureMode: "return",
  parameters: ChunkBySentencesParameters,
  success: S.toEncoded(ChunkBySentencesSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
