/**
 * The live LangExtract service and its layer.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as LanguageModel from "effect/ai/LanguageModel"
import * as Model from "effect/ai/Model"
import * as Digest from "effect/crypto/Digest"

import * as Span from "@beep/observability/Span"
import { VerifySourceTextIdentityInput, verifySourceTextIdentity } from "@beep/text/VerifiedTextAnchor"

import { alignCandidates } from "../Alignment/AlignmentBehavior.ts"
import { AlignmentSource } from "../Alignment/AlignmentModel.ts"
import { ExtractionInvariant, LangExtractError } from "../Extraction/Extraction.errors.ts"
import { parseModelOutput } from "../Extraction/ExtractionBehavior.ts"
import type { LangExtractRequest } from "../Extraction/ExtractionModel.schema.ts"
import { GroundedExtraction, LangExtractDiagnostics } from "../Extraction/ExtractionModel.schema.ts"
import { LangExtractResult } from "../Extraction/ExtractionResult.schema.ts"
import { handoff, startExtraction } from "../Handoff/HandoffBehavior.ts"
import { ensureRemoteExtractionAllowed } from "./ServicePolicy.ts"
import { buildPrompt } from "./ServicePrompt.ts"
import type { LangExtractServiceShape } from "./ServiceService.ts"
import { LangExtractGenerationTimeout, LangExtractRemotePolicy, LangExtractService } from "./ServiceService.ts"

const isAligned = GroundedExtraction.isAnyOf(["MatchExact", "MatchLesser", "MatchMinimalFold", "MatchFuzzy"])

/**
 * Constructs the service implementation from an injected language model.
 *
 * **Details**
 *
 * Reads the language model, the digest, the provider and model names, the optional remote policy and the generation
 * deadline once, when the layer is built. Each extraction is refused unless the policy allows it and the text matches
 * its source capture.
 *
 * **Example** (Construct service from model)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { make } from "@beep/langextract/Service/ServiceLayer"
 *
 * Effect.isEffect(make()) // => true
 * ```
 *
 * @category constructors
 */
export const make = Effect.fn("LangExtractService.make")(function* (): Effect.fn.Return<
  LangExtractService["Service"],
  never,
  LanguageModel.LanguageModel | Model.ProviderName | Model.ModelName | Digest.Digest
> {
  const languageModel = yield* LanguageModel.LanguageModel
  const digest = yield* Digest.Digest
  const providerName = yield* Model.ProviderName
  const modelName = yield* Model.ModelName
  const remotePolicy = yield* Effect.serviceOption(LangExtractRemotePolicy)
  const generationTimeout = yield* LangExtractGenerationTimeout

  const extract: LangExtractServiceShape["extract"] = Effect.fn("LangExtractService.extract")(function* (
    request: LangExtractRequest
  ): Effect.fn.Return<LangExtractResult, LangExtractError> {
    yield* ensureRemoteExtractionAllowed(remotePolicy, request)
    const verified = yield* verifySourceTextIdentity(
      VerifySourceTextIdentityInput.make({
        expectedSource: request.source,
        source: request.source,
        sourceText: request.text
      })
    ).pipe(
      Effect.provideService(Digest.Digest, digest),
      Effect.mapError(() =>
        LangExtractError.fromReason("SourceTextMismatch", { message: "Text does not match the source capture." })
      )
    )
    const started = yield* Clock.currentTimeMillis
    const prompt = yield* buildPrompt(request)
    const activity = yield* startExtraction({ prompt, source: request.source, started }).pipe(
      Effect.provideService(Digest.Digest, digest),
      Effect.provideService(Model.ProviderName, providerName),
      Effect.provideService(Model.ModelName, modelName),
      Effect.catch(() => Effect.die(ExtractionInvariant.make({ step: "activity start" })))
    )
    const response = yield* languageModel.generateText({ prompt }).pipe(
      Effect.tapCause(() =>
        Effect.logWarning("LangExtract language-model generation failed.").pipe(
          Span.logAnnotations({ "app.activity.id": activity.id, "app.step": "LangExtractService.generateText" })
        )
      ),
      Effect.mapError(() =>
        LangExtractError.fromReason("ModelGenerationFailed", {
          details: { cause: "language-model-generate-text-failed" },
          message: "Language model generation failed."
        })
      ),
      Effect.timeoutOrElse({
        duration: generationTimeout,
        orElse: () =>
          Effect.fail(
            LangExtractError.fromReason("ModelGenerationTimeout", {
              details: { cause: "language-model-generate-text-timeout" },
              message: "Language model generation timed out."
            })
          )
      })
    )
    const candidates = yield* parseModelOutput(response.text)
    const extractions = alignCandidates(candidates, AlignmentSource.fromRequest(request))
    const timestamp = yield* Clock.currentTimeMillis
    const extractionHandoff = yield* handoff({
      targets: request.targets,
      verified,
      candidates: extractions,
      overCap: A.drop(candidates, extractions.length),
      activity,
      at: DateTime.makeUnsafe(timestamp)
    }).pipe(Effect.provideService(Digest.Digest, digest))
    const alignedCount = A.length(A.filter(extractions, isAligned))

    return LangExtractResult.make({
      handoff: extractionHandoff,
      diagnostics: LangExtractDiagnostics.make({
        alignedCount: S.Natural.make(alignedCount),
        candidateCount: S.Natural.make(A.length(candidates)),
        promptChars: S.Natural.make(Str.length(prompt)),
        unalignedCount: S.Natural.make(A.length(extractions) - alignedCount)
      })
    })
  })

  return LangExtractService.of({ extract })
})

/**
 * Layer that provides {@link LangExtractService} from an injected language model.
 *
 * **Example** (Provide service with test model)
 *
 * ```ts
 * import type * as LanguageModel from "effect/ai/LanguageModel"
 * import type * as Model from "effect/ai/Model"
 * import * as Digest from "effect/crypto/Digest"
 * import * as Layer from "effect/Layer"
 * import { layer } from "@beep/langextract/Service/ServiceLayer"
 *
 * const withModel = (model: Layer.Layer<LanguageModel.LanguageModel | Model.ProviderName | Model.ModelName>) =>
 *   layer.pipe(Layer.provide(Layer.merge(model, Digest.layerWebCrypto)))
 * typeof withModel // => "function"
 * ```
 *
 * @category layers
 */
export const layer: Layer.Layer<
  LangExtractService,
  never,
  LanguageModel.LanguageModel | Model.ProviderName | Model.ModelName | Digest.Digest
> = Layer.effect(LangExtractService, make())
