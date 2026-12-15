/**
 * Model-output parsing behavior for the extraction boundary.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils/withStatics"
import { UnknownValue } from "@beep/schema/Wire"

import { $I } from "../internal/identity.ts"
import { LangExtractError } from "./Extraction.errors.ts"
import { MAX_EXTRACTION_CANDIDATES } from "./ExtractionConfig.data.ts"
import { ExtractionCandidate } from "./ExtractionModel.schema.ts"

const ModelOutputCandidates = S.Array(ExtractionCandidate)
  .check(
    S.isMaxLength(MAX_EXTRACTION_CANDIDATES, {
      description: "Checks that one language-model response stays within the bounded extraction-candidate limit.",
      message: `Language model output must contain at most ${MAX_EXTRACTION_CANDIDATES} extraction candidates.`
    })
  )
  .pipe(
    $I.annotate("ModelOutputCandidates", {
      description: "Bounded extraction candidates accepted from one language-model response."
    })
  )

class ModelOutputObject extends S.Opaque<ModelOutputObject, { readonly brand: unique symbol }>()(
  S.Struct({
    extractions: ModelOutputCandidates
  }).pipe(
    $I.annotate("ModelOutputObject", {
      description: "Internal JSON object shape returned by a language model."
    })
  )
) {}

const ModelOutputEnvelope = ModelOutputObject.pipe(
  S.decodeTo(
    S.toType(ModelOutputCandidates),
    SchemaTransformation.transform({
      decode: (envelope: ModelOutputObject) => envelope.extractions,
      encode: (extractions) => ModelOutputObject.make({ extractions })
    })
  ),
  $I.annotate("ModelOutputEnvelope", {
    description: "The object envelope of a language-model response, read as its extraction candidates."
  })
)

const ModelOutput = S.Union([ModelOutputCandidates, ModelOutputEnvelope]).pipe(
  $I.annotate("ModelOutput", {
    description: "Accepted array or object-envelope shape for one language-model extraction response."
  }),
  withStatics((schema) => ({ decodeUnknownEffect: S.decodeUnknownEffect(schema) }))
)

// A fenced reply keeps only the text inside its fence; the JSON reader skips the whitespace around unfenced text.
const stripJsonFence: (text: string) => string = Str.replace(/^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/iu, "$1")

/**
 * Decode a model text response into extraction candidates.
 *
 * **Details**
 *
 * Accepts a JSON array of candidates or an object with an `extractions` array, optionally inside a Markdown code
 * fence. Malformed JSON fails with `ModelOutputParseFailed`; JSON of the wrong shape with `ModelOutputSchemaInvalid`.
 *
 * **Example** (Parse model JSON output)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { parseModelOutput } from "@beep/langextract/Extraction/ExtractionBehavior"
 *
 * const candidates = Effect.runSync(parseModelOutput('{"extractions":[{"label":"person","text":"Ada Lovelace"}]}'))
 * candidates.length // => 1
 * ```
 *
 * @category programs
 */
export const parseModelOutput: (text: string) => Effect.Effect<ReadonlyArray<ExtractionCandidate>, LangExtractError> =
  flow(
    stripJsonFence,
    UnknownValue.FromJson.decodeEffect,
    Effect.mapError(() =>
      LangExtractError.fromReason("ModelOutputParseFailed", {
        details: { cause: "json-parse-failed" },
        message: "Language model output was not valid JSON."
      })
    ),
    Effect.flatMap(ModelOutput.decodeUnknownEffect),
    Effect.catchTag("SchemaError", () =>
      Effect.fail(
        LangExtractError.fromReason("ModelOutputSchemaInvalid", {
          details: { cause: "schema-decode-failed" },
          message: "Language model output did not match the LangExtract response schema."
        })
      )
    ),
    Effect.withSpan("LangExtract.parseModelOutput")
  )
