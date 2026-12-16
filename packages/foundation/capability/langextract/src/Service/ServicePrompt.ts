/**
 * Deterministic provider-neutral prompt construction.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { LangExtractError } from "../Extraction/Extraction.errors.ts"
import type { LangExtractRequest } from "../Extraction/ExtractionModel.schema.ts"
import type { ExtractionExample, ExtractionTarget } from "../Target/TargetModel.schema.ts"
import { ExtractionExampleItem } from "../Target/TargetModel.schema.ts"
import { $I } from "../internal/identity.ts"

class PromptExampleEnvelope extends S.Opaque<PromptExampleEnvelope, { readonly brand: unique symbol }>()(
  S.Struct({
    extractions: S.Array(ExtractionExampleItem)
  }).pipe(
    $I.annotate("PromptExampleEnvelope", {
      description: "JSON envelope containing expected extractions for one few-shot LangExtract prompt example."
    })
  )
) {
  static readonly FromJson = S.fromJsonString(PromptExampleEnvelope).pipe(
    withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec) }))
  )
}

const renderTarget = (target: ExtractionTarget): string => {
  const attributes = A.match(target.attributes, {
    onEmpty: () => "",
    onNonEmpty: (names) => ` attributes=${A.join(names, ",")}`
  })
  const description = target.description.pipe(
    O.match({
      onNone: () => "",
      onSome: (text) => ` description=${text}`
    })
  )
  return `- ${target.name} kind=${target.kind}${attributes}${description}`
}

const renderExample = Effect.fnUntraced(function* (
  example: ExtractionExample
): Effect.fn.Return<string, LangExtractError> {
  const encoded = yield* PromptExampleEnvelope.FromJson.encodeEffect(
    PromptExampleEnvelope.make({ extractions: example.extractions })
  ).pipe(
    Effect.mapError(() =>
      LangExtractError.fromReason("PromptEncodingFailed", {
        message: "Could not encode a LangExtract prompt example."
      })
    )
  )
  return `${example.text}\n${encoded}`
})

const renderExamples = (examples: LangExtractRequest["examples"]): Effect.Effect<string, LangExtractError> =>
  A.match(examples, {
    onEmpty: () => Effect.succeed(""),
    onNonEmpty: (nonEmpty) =>
      Effect.forEach(nonEmpty, renderExample, { concurrency: 1 }).pipe(
        Effect.map((rendered) => `\nExamples:\n${A.join(rendered, "\n\n")}`)
      )
  })

/**
 * Builds the deterministic provider-neutral extraction prompt.
 *
 * **Details**
 *
 * The prompt names each target with its kind, attributes and description, renders each few-shot example as its text
 * followed by its expected extractions as JSON, and ends with the source text.
 *
 * **Example** (Build extraction prompt)
 *
 * ```ts
 * import type { LangExtractRequest } from "@beep/langextract/Extraction/ExtractionModel"
 * import { buildPrompt } from "@beep/langextract/Service/ServicePrompt"
 *
 * const render = (request: LangExtractRequest) => buildPrompt(request)
 * typeof render // => "function"
 * ```
 *
 * @category formatting
 */
export const buildPrompt = Effect.fn("LangExtractService.buildPrompt")(function* (
  request: LangExtractRequest
): Effect.fn.Return<string, LangExtractError> {
  const examples = yield* renderExamples(request.examples)
  return `Extract structured information from the source text.
Return only JSON using this shape: {"extractions":[{"label":"target-name","text":"source text","attributes":{},"confidence":0.0}]}.
Use exact text copied from the source whenever possible. Do not invent offsets.

Targets:
${pipe(request.targets, A.map(renderTarget), A.join("\n"))}${examples}

Source:
${request.text}`
})
