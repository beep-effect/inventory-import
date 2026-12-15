/**
 * The `TransformText` tool: apply text normalization operations in order.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"
import { AiToolError } from "./_schemas.schema.ts"

const TransformOperation = LiteralKit([
  "Lowercase",
  "Uppercase",
  "Trim",
  "RemoveHtml",
  "RemovePunctuation",
  "RemoveExtraSpaces",
  "RemoveSpecialChars",
  "RetainAlphaNums",
  "RemoveElisions"
]).pipe(
  $I.annotate("TransformOperation", {
    description: "Supported text transformation operation."
  })
)

class TransformTextParameters extends S.Opaque<TransformTextParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    operations: S.Array(TransformOperation).annotateKey({
      description: "Ordered list of transformations to apply",
      examples: [["RemoveHtml", "Lowercase", "Trim"]]
    }),
    text: S.String.annotateKey({
      description: "The text to transform",
      examples: ["<b>Hello</b>  WORLD!! "]
    })
  }).pipe(
    $I.annotate("TransformTextParameters", {
      description: "Inputs required to apply a sequence of text normalization operations."
    })
  )
) {}

class TransformTextSuccess extends S.Opaque<TransformTextSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    operationsApplied: S.Array(S.String).annotateKey({
      description: "List of operations that were applied"
    }),
    result: S.String.annotateKey({
      description: "The transformed text"
    })
  }).pipe(
    $I.annotate("TransformTextSuccess", {
      description: "Transformed text and the ordered operations that were applied."
    })
  )
) {}

/**
 * The agent-facing tool contract for applying ordered text normalization operations.
 *
 * **When to use**
 *
 * When a caller needs deterministic cleanup, such as lowercasing, trimming, whitespace normalization or punctuation
 * removal, before another NLP operation.
 *
 * @category constants
 */
export const TransformText = Tool.make("TransformText", {
  description: "Apply text transformation operations in sequence for cleaning and normalization.",
  failure: AiToolError,
  failureMode: "return",
  parameters: TransformTextParameters,
  success: S.toEncoded(TransformTextSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
