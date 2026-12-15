/**
 * A high-level facade over a pluggable NLP backend.
 *
 * **Details**
 *
 * The main entry point for NLP processing: {@link NLPServiceShape} builds an annotated text graph from a text and
 * surfaces its entities, relations and part-of-speech tags, hiding which backend answers. The service needs an
 * {@link Backend.NLPBackend}, provided by a layer.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { NLPBackendError, NLPBackendShape } from "./Backend/NLPBackend.ts"
import * as Backend from "./Backend/NLPBackend.ts"
import type { AnnotatedTextGraph } from "./Graph/AnnotatedTextGraph.ts"
import * as ATG from "./Graph/AnnotatedTextGraph.ts"
import type { EntityNode, POSNode, RelationNode } from "./Graph/Schema.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * The operations of the {@link NLPService}.
 *
 * @category services
 */
export interface NLPServiceShape {
  /** Extract named entities from text. */
  readonly extractEntities: (text: string) => Effect.Effect<ReadonlyArray<EntityNode>, NLPBackendError>
  /** Extract semantic relations from text. */
  readonly extractRelations: (text: string) => Effect.Effect<ReadonlyArray<RelationNode>, NLPBackendError>
  /** The backend the service asks. */
  readonly getBackend: Effect.Effect<NLPBackendShape>
  /** Process text into an annotated text graph. */
  readonly processText: (text: string) => Effect.Effect<AnnotatedTextGraph, NLPBackendError>
  /** Tag parts of speech. */
  readonly tagPartsOfSpeech: (text: string) => Effect.Effect<ReadonlyArray<POSNode>, NLPBackendError>
}

/**
 * The NLP facade: annotated graphs, entities, relations and part-of-speech tags from one backend.
 *
 * @category services
 */
export class NLPService extends Context.Service<NLPService, NLPServiceShape>()($I.id("NLPService")) {}

/**
 * The service over one backend.
 *
 * **Details**
 *
 * `processText` builds the annotated graph with the default passes (part of speech, lemmas and entities).
 *
 * **Example** (Read the backend back)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { BackendCapabilities } from "@beep/nlp-processing/Backend/NLPBackend"
 * import type { NLPBackendShape } from "@beep/nlp-processing/Backend/NLPBackend"
 * import { make } from "@beep/nlp-processing/NLPService"
 *
 * const backend: NLPBackendShape = {
 *   name: "minimal",
 *   capabilities: BackendCapabilities.make({
 *     constituencyParsing: false,
 *     coreferenceResolution: false,
 *     dependencyParsing: false,
 *     lemmatization: false,
 *     ner: false,
 *     posTagging: false,
 *     relationExtraction: false,
 *     sentencization: true,
 *     tokenization: true
 *   }),
 *   tokenize: (text) => Effect.succeed([text]),
 *   sentencize: (text) => Effect.succeed([text]),
 *   posTag: () => Effect.succeed([]),
 *   lemmatize: () => Effect.succeed([]),
 *   extractEntities: () => Effect.succeed([]),
 *   parseDependencies: () => Effect.succeed([]),
 *   extractRelations: () => Effect.succeed([])
 * }
 * Effect.runSync(make(backend).getBackend).name
 * // => "minimal"
 * ```
 *
 * @category constructors
 */
export const make = (backend: NLPBackendShape): NLPServiceShape => {
  const extractEntities: NLPServiceShape["extractEntities"] = (text) =>
    backend.extractEntities(text).pipe(Effect.withSpan("NLPService.extractEntities"))
  const extractRelations: NLPServiceShape["extractRelations"] = (text) =>
    backend.extractRelations(text).pipe(Effect.withSpan("NLPService.extractRelations"))
  const getBackend: NLPServiceShape["getBackend"] = Effect.succeed(backend)
  const processText: NLPServiceShape["processText"] = (text) =>
    ATG.fromDocumentAnnotated(text, {}).pipe(
      Effect.provideService(Backend.NLPBackend, backend),
      Effect.withSpan("NLPService.processText")
    )
  const tagPartsOfSpeech: NLPServiceShape["tagPartsOfSpeech"] = (text) =>
    backend.posTag(text).pipe(Effect.withSpan("NLPService.tagPartsOfSpeech"))
  return { extractEntities, extractRelations, getBackend, processText, tagPartsOfSpeech }
}

/**
 * The service's layer over a backend's layer.
 *
 * **Example** (Describe the layer)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as Layer from "effect/Layer"
 * import { BackendCapabilities, NLPBackend } from "@beep/nlp-processing/Backend/NLPBackend"
 * import type { NLPBackendShape } from "@beep/nlp-processing/Backend/NLPBackend"
 * import { layer } from "@beep/nlp-processing/NLPService"
 *
 * const backend: NLPBackendShape = {
 *   name: "minimal",
 *   capabilities: BackendCapabilities.make({
 *     constituencyParsing: false,
 *     coreferenceResolution: false,
 *     dependencyParsing: false,
 *     lemmatization: false,
 *     ner: false,
 *     posTagging: false,
 *     relationExtraction: false,
 *     sentencization: true,
 *     tokenization: true
 *   }),
 *   tokenize: (text) => Effect.succeed([text]),
 *   sentencize: (text) => Effect.succeed([text]),
 *   posTag: () => Effect.succeed([]),
 *   lemmatize: () => Effect.succeed([]),
 *   extractEntities: () => Effect.succeed([]),
 *   parseDependencies: () => Effect.succeed([]),
 *   extractRelations: () => Effect.succeed([])
 * }
 * const backendLayer = Layer.succeed(NLPBackend, backend)
 * backendLayer.pipe(layer, Layer.isLayer)
 * // => true
 * ```
 *
 * @category layers
 */
export const layer = <E, R>(backendLayer: Layer.Layer<Backend.NLPBackend, E, R>): Layer.Layer<NLPService, E, R> =>
  Layer.effect(NLPService, Backend.NLPBackend.pipe(Effect.map(make))).pipe(Layer.provide(backendLayer))

/**
 * Process text into an annotated text graph with the service in the context.
 *
 * **Example** (Describe a processing run)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { processText } from "@beep/nlp-processing/NLPService"
 *
 * Effect.isEffect(processText("Apple makes phones."))
 * // => true
 * ```
 *
 * @category programs
 */
export const processText = (text: string): Effect.Effect<AnnotatedTextGraph, NLPBackendError, NLPService> =>
  Effect.flatMap(NLPService, (service) => service.processText(text))

/**
 * Extract named entities with the service in the context.
 *
 * **Example** (Describe an entity run)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { extractEntities } from "@beep/nlp-processing/NLPService"
 *
 * Effect.isEffect(extractEntities("Apple makes phones."))
 * // => true
 * ```
 *
 * @category programs
 */
export const extractEntities = (text: string): Effect.Effect<ReadonlyArray<EntityNode>, NLPBackendError, NLPService> =>
  Effect.flatMap(NLPService, (service) => service.extractEntities(text))

/**
 * Extract semantic relations with the service in the context.
 *
 * **Example** (Describe a relation run)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { extractRelations } from "@beep/nlp-processing/NLPService"
 *
 * Effect.isEffect(extractRelations("Acme acquired Globex."))
 * // => true
 * ```
 *
 * @category programs
 */
export const extractRelations = (
  text: string
): Effect.Effect<ReadonlyArray<RelationNode>, NLPBackendError, NLPService> =>
  Effect.flatMap(NLPService, (service) => service.extractRelations(text))

/**
 * Tag parts of speech with the service in the context.
 *
 * **Example** (Describe a tagging run)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { tagPartsOfSpeech } from "@beep/nlp-processing/NLPService"
 *
 * Effect.isEffect(tagPartsOfSpeech("Apple makes phones."))
 * // => true
 * ```
 *
 * @category programs
 */
export const tagPartsOfSpeech = (text: string): Effect.Effect<ReadonlyArray<POSNode>, NLPBackendError, NLPService> =>
  Effect.flatMap(NLPService, (service) => service.tagPartsOfSpeech(text))
