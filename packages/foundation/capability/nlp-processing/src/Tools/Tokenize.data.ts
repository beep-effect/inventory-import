/**
 * The `Tokenize` tool: split text into annotated linguistic tokens.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "../internal/identity.ts"
import { AiToken, AiToolError } from "./_schemas.schema.ts"

class TokenizeParameters extends S.Opaque<TokenizeParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({
      description: "The text to tokenize",
      examples: ["The quick brown fox jumps over the lazy dog."]
    })
  }).pipe(
    $I.annotate("TokenizeParameters", {
      description: "Text input used to produce annotated linguistic tokens."
    })
  )
) {}

class TokenizeSuccess extends S.Opaque<TokenizeSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    tokenCount: S.Natural,
    tokens: S.Array(AiToken)
  }).pipe(
    $I.annotate("TokenizeSuccess", {
      description: "Annotated token stream and total token count for an input text."
    })
  )
) {}

/**
 * The agent-facing tool contract for tokenizing text into annotated linguistic tokens.
 *
 * **When to use**
 *
 * When a caller needs token text, lemmas, stems, part-of-speech tags, stop-word flags, punctuation flags, and
 * character offsets for each token in a document.
 *
 * @category constants
 */
export const Tokenize = Tool.make("Tokenize", {
  description: "Tokenize text into linguistic tokens with part-of-speech tags, lemmas, and character positions.",
  failure: AiToolError,
  failureMode: "return",
  parameters: TokenizeParameters,
  success: S.toEncoded(TokenizeSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
