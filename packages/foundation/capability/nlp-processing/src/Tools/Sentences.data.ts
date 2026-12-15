/**
 * The `Sentences` tool: split text into sentence records with offsets and token counts.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "../internal/identity.ts"
import { AiSentence, AiToolError } from "./_schemas.schema.ts"

class SentencesParameters extends S.Opaque<SentencesParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({
      description: "The text to split into sentences",
      examples: ["Hello world. How are you? I am fine."]
    })
  }).pipe(
    $I.annotate("SentencesParameters", {
      description: "Text input used to split content into sentence segments."
    })
  )
) {}

class SentencesSuccess extends S.Opaque<SentencesSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    sentenceCount: S.Natural,
    sentences: S.Array(AiSentence)
  }).pipe(
    $I.annotate("SentencesSuccess", {
      description: "Sentence segmentation result and the total number of detected sentences."
    })
  )
) {}

/**
 * The agent-facing tool contract for splitting text into sentence records with offsets and token counts.
 *
 * **When to use**
 *
 * Before chunking, summarization, or citation workflows that need stable sentence boundaries rather than raw token
 * streams.
 *
 * @category constants
 */
export const Sentences = Tool.make("Sentences", {
  description: "Split text into sentences with token counts and character positions.",
  failure: AiToolError,
  failureMode: "return",
  parameters: SentencesParameters,
  success: S.toEncoded(SentencesSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
