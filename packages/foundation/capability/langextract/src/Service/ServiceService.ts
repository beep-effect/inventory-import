/**
 * The contracts of provider-neutral LangExtract extraction: the service, the remote policy and the generation
 * deadline.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Duration from "effect/Duration"
import type * as Effect from "effect/Effect"

import type { LangExtractError } from "../Extraction/Extraction.errors.ts"
import type { LangExtractRequest } from "../Extraction/ExtractionModel.schema.ts"
import type { LangExtractResult } from "../Extraction/ExtractionResult.schema.ts"
import { $I } from "../internal/identity.ts"

/**
 * Contract implemented by the provider-neutral LangExtract service.
 *
 * **Example** (Type a service implementation)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { LangExtractService } from "@beep/langextract/Service/ServiceService"
 *
 * const extract = Effect.fnUntraced(function* (): Effect.fn.Return<never> {
 *   return yield* Effect.die("No model configured")
 * })
 * const unavailable = Layer.succeed(LangExtractService, LangExtractService.of({ extract }))
 * Layer.isLayer(unavailable) // => true
 * ```
 *
 * @category services
 */
export interface LangExtractServiceShape {
  readonly extract: (request: LangExtractRequest) => Effect.Effect<LangExtractResult, LangExtractError>
}

/**
 * Contract consulted before source text is sent to a remote language model.
 *
 * **Example** (Type a policy implementation)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import type { LangExtractRemotePolicyShape } from "@beep/langextract/Service/ServiceService"
 *
 * const deny: LangExtractRemotePolicyShape = { allowRemoteExtraction: () => Effect.succeed(false) }
 * typeof deny.allowRemoteExtraction // => "function"
 * ```
 *
 * @category services
 */
export interface LangExtractRemotePolicyShape {
  readonly allowRemoteExtraction: (request: LangExtractRequest) => Effect.Effect<boolean>
}

/**
 * Provider-neutral LangExtract service tag.
 *
 * **Example** (Mock service extract layer)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { LangExtractService } from "@beep/langextract/Service/ServiceService"
 *
 * const extract = Effect.fnUntraced(function* (): Effect.fn.Return<never> {
 *   return yield* Effect.die("No model configured")
 * })
 * const unavailable = Layer.succeed(LangExtractService, LangExtractService.of({ extract }))
 * Layer.isLayer(unavailable) // => true
 * ```
 *
 * @category services
 */
export class LangExtractService extends Context.Service<LangExtractService, LangExtractServiceShape>()(
  $I.id("LangExtractService")
) {}

/**
 * Policy consulted before source text is sent to the injected language model. Absence of this service denies remote
 * extraction.
 *
 * **Example** (Allow remote policy layer)
 *
 * ```ts
 * import * as Layer from "effect/Layer"
 * import { allowRemoteExtractionPolicy } from "@beep/langextract/Service/ServicePolicy"
 * import { LangExtractRemotePolicy } from "@beep/langextract/Service/ServiceService"
 *
 * const PolicyLayer = Layer.succeed(LangExtractRemotePolicy, allowRemoteExtractionPolicy)
 * Layer.isLayer(PolicyLayer) // => true
 * ```
 *
 * @category services
 */
export class LangExtractRemotePolicy extends Context.Service<LangExtractRemotePolicy, LangExtractRemotePolicyShape>()(
  $I.id("LangExtractRemotePolicy")
) {}

/**
 * The deadline for one language-model generation inside {@link LangExtractService}, thirty seconds unless provided.
 *
 * **Details**
 *
 * Thirty seconds suits short passages. A caller extracting from a whole document provides a longer deadline; the
 * timeout still fails typed as `ModelGenerationTimeout`.
 *
 * **Example** (Provide a document-scale generation deadline)
 *
 * ```ts
 * import * as Duration from "effect/Duration"
 * import * as Layer from "effect/Layer"
 * import { LangExtractGenerationTimeout } from "@beep/langextract/Service/ServiceService"
 *
 * const TimeoutLayer = Layer.succeed(LangExtractGenerationTimeout, Duration.minutes(15))
 * Layer.isLayer(TimeoutLayer) // => true
 * ```
 *
 * @category services
 */
export const LangExtractGenerationTimeout = Context.Reference<Duration.Duration>(
  $I.id("LangExtractGenerationTimeout"),
  { defaultValue: () => Duration.seconds(30) }
)
