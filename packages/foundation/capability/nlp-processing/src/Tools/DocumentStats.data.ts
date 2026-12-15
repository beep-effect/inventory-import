/**
 * The `DocumentStats` tool: word, sentence and character counts and the average sentence length of a text.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "../internal/identity.ts"
import { AiDocumentStats, AiToolError } from "./_schemas.schema.ts"

class DocumentStatsParameters extends S.Opaque<DocumentStatsParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({
      description: "The text to analyze",
      examples: ["Hello world. This is a short example document."]
    })
  }).pipe(
    $I.annotate("DocumentStatsParameters", {
      description: "Text input used to compute high-level document statistics."
    })
  )
) {}

/**
 * The agent-facing tool contract for computing document-level text statistics.
 *
 * **When to use**
 *
 * When a caller needs quick counts for characters, words, sentences, or average sentence length before deciding how
 * to chunk or route a document.
 *
 * @category constants
 */
export const DocumentStats = Tool.make("DocumentStats", {
  description:
    "Compute fast document statistics including word count, sentence count, average sentence length, and character count.",
  failure: AiToolError,
  failureMode: "return",
  parameters: DocumentStatsParameters,
  success: S.toEncoded(AiDocumentStats)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
