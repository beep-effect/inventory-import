/**
 * The `Analyze` tool: a composite linguistic analysis (counts, sentences, annotated tokens) of a text.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "../internal/identity.ts"
import { AiAnalysis, AiToolError } from "./_schemas.schema.ts"

class AnalyzeParameters extends S.Opaque<AnalyzeParameters, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.String.annotateKey({
      description: "The text to analyze",
      examples: ["The quick brown fox jumps over the lazy dog. It was fast."]
    })
  }).pipe($I.annotate("AnalyzeParameters", { description: "Text input used to run a composite linguistic analysis." }))
) {}

/**
 * The agent-facing tool contract for running a composite linguistic analysis over text.
 *
 * **When to use**
 *
 * When a caller needs counts, sentence texts, and annotated tokens from a single pass instead of invoking
 * tokenization, sentence, and statistics tools separately.
 *
 * **Example** (Reading the tool's hints)
 *
 * ```ts
 * import * as Tool from "effect/ai/Tool"
 * import * as Context from "effect/Context"
 * import { Analyze } from "@beep/nlp-processing/Tools/Analyze"
 *
 * Context.get(Analyze.annotations, Tool.Readonly) // => true
 * ```
 *
 * @category constants
 */
export const Analyze = Tool.make("Analyze", {
  description: "Run a composite linguistic analysis (counts, sentences, annotated tokens) over text.",
  failure: AiToolError,
  failureMode: "return",
  parameters: AnalyzeParameters,
  success: S.toEncoded(AiAnalysis)
}).annotateMerge(
  Context.make(Tool.Readonly, true).pipe(
    Context.add(Tool.Destructive, false),
    Context.add(Tool.Idempotent, true),
    Context.add(Tool.OpenWorld, false)
  )
)
