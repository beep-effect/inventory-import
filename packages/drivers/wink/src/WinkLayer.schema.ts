/**
 * The wink driver's composed layers: tokenization over one engine, and the whole bundle of engine, tokenization,
 * vectorizer, similarity, utilities, engine ref and corpus manager over one shared engine.
 *
 * @packageDocumentation
 */

import * as Layer from "effect/Layer"

import { WinkEngineLive } from "./Wink.service.ts"
import { WinkCorpusManagerLive } from "./WinkCorpus.service.ts"
import { WinkEngineRefLive } from "./WinkEngineRef.service.ts"
import { WinkSimilarityLive } from "./WinkSimilarity.service.ts"
import { WinkTokenization } from "./WinkTokenization.service.ts"
import { WinkUtilsLive } from "./WinkUtils.service.ts"
import { WinkVectorizerLive } from "./WinkVectorizer.service.ts"

/**
 * Tokenization and the engine it reads, both provided.
 *
 * **Example** (Counting tokens with the engine at hand)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { tokenCount } from "@beep/nlp-processing/Core/Tokenization"
 * import { WinkLayerLive } from "@beep/wink/WinkLayer"
 *
 * const work = tokenCount("Ada wrote code.")
 *
 * const program = Effect.gen(function* () {
 *   const services = yield* Layer.build(WinkLayerLive)
 *   return yield* work.pipe(Effect.provideContext(services))
 * }).pipe(Effect.scoped)
 *
 * Effect.isEffect(program) // => true
 * ```
 *
 * @category layers
 */
export const WinkLayerLive = WinkTokenization.pipe(Layer.provideMerge(WinkEngineLive))

const WinkEngineBackedLive = Layer.mergeAll(WinkTokenization, WinkVectorizerLive).pipe(
  Layer.provideMerge(WinkEngineLive)
)

const WinkLayerCoreLive = Layer.mergeAll(WinkEngineBackedLive, WinkSimilarityLive, WinkUtilsLive)

const WinkLayerSharedLive = WinkEngineRefLive.pipe(Layer.provideMerge(WinkLayerCoreLive))

/**
 * Every wink service over one shared engine: the engine, tokenization, the vectorizer, similarity, the utilities,
 * the engine ref and the corpus manager.
 *
 * @category layers
 */
export const WinkLayerAllLive = WinkCorpusManagerLive.pipe(Layer.provideMerge(WinkLayerSharedLive))
