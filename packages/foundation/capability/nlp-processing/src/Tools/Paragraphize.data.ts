/**
 * The `Paragraphize` tool: split text into paragraphs on blank-line boundaries.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "../internal/identity.ts"
import { AiToolError } from "./_schemas.schema.ts"

class ParagraphizeParameters extends S.Opaque<ParagraphizeParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({
      description: "The text to split into paragraphs",
      examples: ["First paragraph.\n\nSecond paragraph."]
    })
  }).pipe(
    $I.annotate("ParagraphizeParameters", {
      description: "Text input used to split content into paragraph segments."
    })
  )
) {}

class ParagraphizeSuccess extends S.Opaque<ParagraphizeSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    count: S.Natural,
    paragraphs: S.Array(S.String)
  }).pipe(
    $I.annotate("ParagraphizeSuccess", {
      description: "Split text into paragraphs on blank-line boundaries."
    })
  )
) {}

/**
 * The agent-facing tool contract for splitting text into paragraphs on blank-line boundaries.
 *
 * **When to use**
 *
 * Before chunking or summarization workflows that need paragraph-level segments rather than raw sentences or tokens.
 *
 * @category constants
 */
export const Paragraphize = Tool.make("Paragraphize", {
  description: "Split text into paragraphs on blank-line boundaries.",
  failure: AiToolError,
  failureMode: "return",
  parameters: ParagraphizeParameters,
  success: S.toEncoded(ParagraphizeSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
