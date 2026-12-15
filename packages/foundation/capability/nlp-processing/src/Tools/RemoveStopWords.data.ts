/**
 * The `RemoveStopWords` tool: drop stop words from text and return the remaining word tokens.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "../internal/identity.ts"
import { AiToolError } from "./_schemas.schema.ts"

class RemoveStopWordsParameters extends S.Opaque<RemoveStopWordsParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({
      description: "The text to filter stop words from",
      examples: ["the quick brown fox jumps over the lazy dog"]
    })
  }).pipe(
    $I.annotate("RemoveStopWordsParameters", {
      description: "Text input used to drop stop words and keep meaningful word tokens."
    })
  )
) {}

class RemoveStopWordsSuccess extends S.Opaque<RemoveStopWordsSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    count: S.Natural,
    removedCount: S.Natural,
    tokens: S.Array(S.String)
  }).pipe(
    $I.annotate("RemoveStopWordsSuccess", {
      description: "Remove stop words from text, returning the remaining word tokens."
    })
  )
) {}

/**
 * The agent-facing tool contract for removing stop words from text and returning the remaining word tokens.
 *
 * **When to use**
 *
 * When a caller needs content-bearing tokens for keyword extraction, matching, or compact feature generation.
 *
 * @category constants
 */
export const RemoveStopWords = Tool.make("RemoveStopWords", {
  description: "Remove stop words from text, returning the remaining word tokens.",
  failure: AiToolError,
  failureMode: "return",
  parameters: RemoveStopWordsParameters,
  success: S.toEncoded(RemoveStopWordsSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
