/**
 * The `Stem` tool: reduce the word tokens of a text to their stems.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "../internal/identity.ts"
import { AiToolError } from "./_schemas.schema.ts"

class StemParameters extends S.Opaque<StemParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({
      description: "The text whose word tokens should be reduced to stems",
      examples: ["running runners ran"]
    })
  }).pipe(
    $I.annotate("StemParameters", {
      description: "Text input used to reduce word tokens to their stems."
    })
  )
) {}

class StemSuccess extends S.Opaque<StemSuccess, { readonly brand: unique symbol }>()(
  S.Struct({
    count: S.Natural,
    stems: S.Array(S.String)
  }).pipe(
    $I.annotate("StemSuccess", {
      description: "Reduce word tokens to their stems."
    })
  )
) {}

/**
 * The agent-facing tool contract for reducing word tokens to their stems.
 *
 * **When to use**
 *
 * When a caller compares word families rather than exact spellings, such as matching "running" with "runs".
 *
 * @category constants
 */
export const Stem = Tool.make("Stem", {
  description: "Reduce word tokens to their stems.",
  failure: AiToolError,
  failureMode: "return",
  parameters: StemParameters,
  success: S.toEncoded(StemSuccess)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
