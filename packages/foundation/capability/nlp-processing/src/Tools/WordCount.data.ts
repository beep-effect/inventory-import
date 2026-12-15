/**
 * The `WordCount` tool: count the word-like tokens and the characters of a text.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "../internal/identity.ts"
import { AiToolError } from "./_schemas.schema.ts"

class WordCountParameters extends S.Opaque<WordCountParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({
      description: "The text to count words and characters in",
      examples: ["Hello brave new world."]
    })
  }).pipe(
    $I.annotate("WordCountParameters", {
      description: "Text input used to count word-like tokens and characters."
    })
  )
) {}

class WordCountSuccess extends S.Opaque<WordCountSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    characterCount: S.Natural,
    wordCount: S.Natural
  }).pipe(
    $I.annotate("WordCountSuccess", {
      description: "Count word-like tokens and characters in text."
    })
  )
) {}

/**
 * The agent-facing tool contract for counting word-like tokens and characters.
 *
 * **When to use**
 *
 * For a quick size measure of a text before choosing a chunk size or a model budget.
 *
 * @category constants
 */
export const WordCount = Tool.make("WordCount", {
  description: "Count word-like tokens and characters in text.",
  failure: AiToolError,
  failureMode: "return",
  parameters: WordCountParameters,
  success: S.toEncoded(WordCountSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
