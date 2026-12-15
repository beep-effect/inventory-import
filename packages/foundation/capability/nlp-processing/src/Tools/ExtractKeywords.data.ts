/**
 * The `ExtractKeywords` tool: a text's keywords ranked by TF-IDF-style importance.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "../internal/identity.ts"
import { PosInt } from "../internal/posInt.ts"
import { AiKeyword, AiToolError } from "./_schemas.schema.ts"

class ExtractKeywordsParameters extends S.Opaque<ExtractKeywordsParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({
      description: "The text to extract keywords from",
      examples: ["Machine learning algorithms process data efficiently."]
    }),
    topN: S.optionalKey(PosInt).annotateKey({
      default: PosInt.make(10),
      description: "Maximum number of keywords to return (default: 10)",
      examples: [PosInt.make(5), PosInt.make(10), PosInt.make(20)]
    })
  }).pipe(
    $I.annotate("ExtractKeywordsParameters", {
      description: "Inputs required to extract ranked keywords from a text document."
    })
  )
) {}

class ExtractKeywordsSuccess extends S.Opaque<ExtractKeywordsSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    keywords: S.Array(AiKeyword).annotateKey({ description: "Keywords, most important first" })
  }).pipe(
    $I.annotate("ExtractKeywordsSuccess", { description: "Ranked keyword entries extracted from the input text." })
  )
) {}

/**
 * The agent-facing tool contract for extracting ranked keyword terms from a text.
 *
 * **When to use**
 *
 * When a caller needs compact topical terms for tagging, routing, search facets, or retrieval hints.
 *
 * @category constants
 */
export const ExtractKeywords = Tool.make("ExtractKeywords", {
  description: "Extract keywords from text ranked by TF-IDF-style importance.",
  failure: AiToolError,
  failureMode: "return",
  parameters: ExtractKeywordsParameters,
  success: S.toEncoded(ExtractKeywordsSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
