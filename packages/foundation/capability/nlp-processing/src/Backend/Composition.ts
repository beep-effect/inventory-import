/**
 * Backend composition: combinators that wrap one NLP backend in another for fallback, caching and selection.
 *
 * **Details**
 *
 * - {@link withFallback}: try a primary backend, fall back to a secondary on failure (per operation); the composed
 *   capabilities are the union.
 * - {@link withCaching}: memoize each text-keyed operation behind an `effect/Cache` with a capacity bound and a
 *   time to live.
 * - {@link selectByCapability}: pick the first backend supporting a capability.
 *
 * `withCaching` keeps one `effect/Cache` per operation.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Bool from "effect/Boolean"
import * as Cache from "effect/Cache"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual, flow } from "effect/Function"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { PosInt } from "@beep/schema/PosInt"

import { $I } from "../internal/identity.ts"
import * as Obs from "../internal/observability.ts"
import type { BackendCapability, NLPBackendShape } from "./NLPBackend.ts"
import { BackendCapabilities } from "./NLPBackend.ts"

const fallbackOperation: {
  <A, E, R>(
    secondaryEffect: Effect.Effect<A, E, R>,
    operation: string
  ): (primaryEffect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>
  <A, E, R>(
    primaryEffect: Effect.Effect<A, E, R>,
    secondaryEffect: Effect.Effect<A, E, R>,
    operation: string
  ): Effect.Effect<A, E, R>
} = dual(
  3,
  <A, E, R>(
    primaryEffect: Effect.Effect<A, E, R>,
    secondaryEffect: Effect.Effect<A, E, R>,
    operation: string
  ): Effect.Effect<A, E, R> =>
    primaryEffect.pipe(
      Effect.catchCause(
        flow(Obs.recordNlpBackendFallback({ "app.nlp.operation": operation }), Effect.andThen(secondaryEffect))
      ),
      Obs.nlpStep(operation)
    )
)

const cachedGet: {
  (key: string, operation: string): <A, E, R>(cache: Cache.Cache<string, A, E, R>) => Effect.Effect<A, E, R>
  <A, E, R>(cache: Cache.Cache<string, A, E, R>, key: string, operation: string): Effect.Effect<A, E, R>
} = dual(3, <A, E, R>(cache: Cache.Cache<string, A, E, R>, key: string, operation: string): Effect.Effect<A, E, R> =>
  Cache.has(cache, key).pipe(
    Effect.flatMap(Obs.recordNlpCacheLookup),
    Effect.andThen(Cache.get(cache, key)),
    Obs.nlpStep(operation)
  )
)

/**
 * Compose two backends so each operation falls back to a secondary backend.
 *
 * **Details**
 *
 * The wrapper catches any failure from the primary operation and retries the same operation on the secondary
 * backend. Advertised capabilities are the boolean union of both inputs, so capability selection can see the composed
 * surface.
 *
 * @category combinators
 */
export const withFallback: {
  /**
   * Data-last: the secondary backend first, the primary applied last.
   *
   * **Example** (Fall back from a primary that cannot tokenize)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { withFallback } from "@beep/nlp-processing/Backend/Composition"
   * import { BackendCapabilities, notSupported } from "@beep/nlp-processing/Backend/NLPBackend"
   * import type { NLPBackendShape } from "@beep/nlp-processing/Backend/NLPBackend"
   *
   * const primary: NLPBackendShape = {
   *   name: "primary",
   *   capabilities: BackendCapabilities.make({
   *     constituencyParsing: false,
   *     coreferenceResolution: false,
   *     dependencyParsing: false,
   *     lemmatization: false,
   *     ner: false,
   *     posTagging: false,
   *     relationExtraction: false,
   *     sentencization: false,
   *     tokenization: true
   *   }),
   *   tokenize: () => Effect.fail(notSupported("primary", "tokenize")),
   *   sentencize: () => Effect.succeed([]),
   *   posTag: () => Effect.succeed([]),
   *   lemmatize: () => Effect.succeed([]),
   *   extractEntities: () => Effect.succeed([]),
   *   parseDependencies: () => Effect.succeed([]),
   *   extractRelations: () => Effect.succeed([])
   * }
   * const secondary: NLPBackendShape = { ...primary, name: "secondary", tokenize: (text) => Effect.succeed([text]) }
   * withFallback(secondary)(primary).name
   * // => "primary+secondary"
   * ```
   */
  (secondary: NLPBackendShape): (primary: NLPBackendShape) => NLPBackendShape
  /**
   * Data-first: the primary backend, then the secondary.
   *
   * **Example** (Tokenize through the secondary when the primary fails)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { withFallback } from "@beep/nlp-processing/Backend/Composition"
   * import { BackendCapabilities, notSupported } from "@beep/nlp-processing/Backend/NLPBackend"
   * import type { NLPBackendShape } from "@beep/nlp-processing/Backend/NLPBackend"
   *
   * const primary: NLPBackendShape = {
   *   name: "primary",
   *   capabilities: BackendCapabilities.make({
   *     constituencyParsing: false,
   *     coreferenceResolution: false,
   *     dependencyParsing: false,
   *     lemmatization: false,
   *     ner: false,
   *     posTagging: false,
   *     relationExtraction: false,
   *     sentencization: false,
   *     tokenization: true
   *   }),
   *   tokenize: () => Effect.fail(notSupported("primary", "tokenize")),
   *   sentencize: () => Effect.succeed([]),
   *   posTag: () => Effect.succeed([]),
   *   lemmatize: () => Effect.succeed([]),
   *   extractEntities: () => Effect.succeed([]),
   *   parseDependencies: () => Effect.succeed([]),
   *   extractRelations: () => Effect.succeed([])
   * }
   * const secondary: NLPBackendShape = { ...primary, name: "secondary", tokenize: (text) => Effect.succeed([text]) }
   * Effect.runSync(withFallback(primary, secondary).tokenize("hello"))
   * // => ["hello"]
   * ```
   */
  (primary: NLPBackendShape, secondary: NLPBackendShape): NLPBackendShape
} = dual(2, (primary: NLPBackendShape, secondary: NLPBackendShape): NLPBackendShape => {
  const either = (capability: BackendCapability): boolean =>
    Bool.or(primary.capabilities[capability], secondary.capabilities[capability])
  const capabilities: NLPBackendShape["capabilities"] = BackendCapabilities.make({
    constituencyParsing: either("constituencyParsing"),
    coreferenceResolution: either("coreferenceResolution"),
    dependencyParsing: either("dependencyParsing"),
    lemmatization: either("lemmatization"),
    ner: either("ner"),
    posTagging: either("posTagging"),
    relationExtraction: either("relationExtraction"),
    sentencization: either("sentencization"),
    tokenization: either("tokenization")
  })

  const name: NLPBackendShape["name"] = `${primary.name}+${secondary.name}`
  const tokenize: NLPBackendShape["tokenize"] = (text) =>
    primary
      .tokenize(text)
      .pipe(fallbackOperation(secondary.tokenize(text), "tokenize"), Effect.withSpan("FallbackBackend.tokenize"))
  const sentencize: NLPBackendShape["sentencize"] = (text) =>
    primary
      .sentencize(text)
      .pipe(fallbackOperation(secondary.sentencize(text), "sentencize"), Effect.withSpan("FallbackBackend.sentencize"))
  const posTag: NLPBackendShape["posTag"] = (text) =>
    primary
      .posTag(text)
      .pipe(fallbackOperation(secondary.posTag(text), "posTag"), Effect.withSpan("FallbackBackend.posTag"))
  const lemmatize: NLPBackendShape["lemmatize"] = (text) =>
    primary
      .lemmatize(text)
      .pipe(fallbackOperation(secondary.lemmatize(text), "lemmatize"), Effect.withSpan("FallbackBackend.lemmatize"))
  const extractEntities: NLPBackendShape["extractEntities"] = (text) =>
    primary
      .extractEntities(text)
      .pipe(
        fallbackOperation(secondary.extractEntities(text), "extractEntities"),
        Effect.withSpan("FallbackBackend.extractEntities")
      )
  const parseDependencies: NLPBackendShape["parseDependencies"] = (sentence) =>
    primary
      .parseDependencies(sentence)
      .pipe(
        fallbackOperation(secondary.parseDependencies(sentence), "parseDependencies"),
        Effect.withSpan("FallbackBackend.parseDependencies")
      )
  const extractRelations: NLPBackendShape["extractRelations"] = (text) =>
    primary
      .extractRelations(text)
      .pipe(
        fallbackOperation(secondary.extractRelations(text), "extractRelations"),
        Effect.withSpan("FallbackBackend.extractRelations")
      )

  return {
    capabilities,
    extractEntities,
    extractRelations,
    lemmatize,
    name,
    parseDependencies,
    posTag,
    sentencize,
    tokenize
  }
})

const cachingOptionsCapacityDefault = PosInt.make(1024)
const cachingOptionsTimeToLiveDefault = Duration.minutes(10)

/**
 * Cache settings for memoized backend composition
 *
 * **Details**
 *
 * The capacity defaults to 1024 entries per operation and the time to live to ten minutes.
 *
 * **Example** (Set the capacity and the time to live)
 *
 * ```ts
 * import * as Duration from "effect/Duration"
 * import { CachingOptions } from "@beep/nlp-processing/Backend/Composition"
 *
 * const options = CachingOptions.make({ capacity: 64, timeToLive: Duration.minutes(5) })
 * options.capacity
 * // => 64
 * ```
 *
 * @see {@link CachingOptions.Encoded} for the `capacity` and `timeToLive` fields
 * @category models
 */
export class CachingOptions extends S.Opaque<CachingOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    capacity: PosInt.pipe(
      S.withConstructorDefault(Effect.succeed(cachingOptionsCapacityDefault)),
      S.withDecodingDefaultTypeKey(Effect.succeed(cachingOptionsCapacityDefault)),
      S.annotateKey({ description: "How many entries each operation's cache holds." })
    ),
    timeToLive: S.Duration.pipe(
      S.withConstructorDefault(Effect.succeed(cachingOptionsTimeToLiveDefault)),
      S.withDecodingDefaultTypeKey(Effect.succeed(cachingOptionsTimeToLiveDefault)),
      S.annotateKey({ description: "How long a cached entry stays." })
    )
  }).pipe($I.annotate("CachingOptions", { description: "Cache settings for memoized backend composition" }))
) {}

export declare namespace CachingOptions {
  /**
   * Wire shape of {@link CachingOptions}.
   *
   * @see {@link CachingOptions} for the schema that checks the `capacity` and `timeToLive` fields
   * @category models
   */
  export interface Encoded {
    readonly capacity?: number
    readonly timeToLive?: Duration.Duration
  }
}

/**
 * What {@link withCaching} takes: each setting optional, the defaults of {@link CachingOptions} filling the rest.
 *
 * @category models
 */
export type CachingOptionsInput = (typeof CachingOptions)["~type.make.in"]

/**
 * Wrap a backend with per-operation `effect/Cache` memoization.
 *
 * **Details**
 *
 * Each backend operation gets its own cache keyed by the input text or sentence. The wrapper keeps the backend's
 * capabilities and renames it `cached(<name>)`. The caches are allocated when the returned effect runs; each lookup
 * writes on the caller's span whether it found its entry.
 *
 * @category combinators
 */
export const withCaching: {
  /**
   * Data-last: the options first, the backend applied last.
   *
   * **Example** (Memoize a backend in a pipe)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Str from "effect/String"
   * import { withCaching } from "@beep/nlp-processing/Backend/Composition"
   * import { BackendCapabilities } from "@beep/nlp-processing/Backend/NLPBackend"
   * import type { NLPBackendShape } from "@beep/nlp-processing/Backend/NLPBackend"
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
   *   tokenize: (text) => Effect.succeed(Str.split(" ")(text)),
   *   sentencize: (text) => Effect.succeed([text]),
   *   posTag: () => Effect.succeed([]),
   *   lemmatize: () => Effect.succeed([]),
   *   extractEntities: () => Effect.succeed([]),
   *   parseDependencies: () => Effect.succeed([]),
   *   extractRelations: () => Effect.succeed([])
   * }
   * const program = Effect.flatMap(withCaching({ capacity: 16 })(backend), (cached) => cached.tokenize("a a"))
   * Effect.runSync(program)
   * // => ["a", "a"]
   * ```
   */
  (options: CachingOptionsInput): (backend: NLPBackendShape) => Effect.Effect<NLPBackendShape>
  /**
   * Data-first: the backend, then the options.
   *
   * **Example** (Memoize a backend's tokenizer)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Str from "effect/String"
   * import { withCaching } from "@beep/nlp-processing/Backend/Composition"
   * import { BackendCapabilities } from "@beep/nlp-processing/Backend/NLPBackend"
   * import type { NLPBackendShape } from "@beep/nlp-processing/Backend/NLPBackend"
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
   *   tokenize: (text) => Effect.succeed(Str.split(" ")(text)),
   *   sentencize: (text) => Effect.succeed([text]),
   *   posTag: () => Effect.succeed([]),
   *   lemmatize: () => Effect.succeed([]),
   *   extractEntities: () => Effect.succeed([]),
   *   parseDependencies: () => Effect.succeed([]),
   *   extractRelations: () => Effect.succeed([])
   * }
   * const program = Effect.flatMap(withCaching(backend, { capacity: 16 }), (cached) => cached.tokenize("typed effects"))
   * Effect.runSync(program)
   * // => ["typed", "effects"]
   * ```
   */
  (backend: NLPBackendShape, options: CachingOptionsInput): Effect.Effect<NLPBackendShape>
} = dual(
  2,
  Effect.fn("withCaching")(function* (
    backend: NLPBackendShape,
    options: CachingOptionsInput
  ): Effect.fn.Return<NLPBackendShape> {
    const { capacity, timeToLive } = CachingOptions.make(options)
    const tokenizeCache = yield* Cache.make({ capacity, lookup: backend.tokenize, timeToLive })
    const sentencizeCache = yield* Cache.make({ capacity, lookup: backend.sentencize, timeToLive })
    const posTagCache = yield* Cache.make({ capacity, lookup: backend.posTag, timeToLive })
    const lemmatizeCache = yield* Cache.make({ capacity, lookup: backend.lemmatize, timeToLive })
    const entitiesCache = yield* Cache.make({ capacity, lookup: backend.extractEntities, timeToLive })
    const dependenciesCache = yield* Cache.make({ capacity, lookup: backend.parseDependencies, timeToLive })
    const relationsCache = yield* Cache.make({ capacity, lookup: backend.extractRelations, timeToLive })
    const capabilities: NLPBackendShape["capabilities"] = backend.capabilities
    const name: NLPBackendShape["name"] = `cached(${backend.name})`
    const tokenize: NLPBackendShape["tokenize"] = (text) =>
      cachedGet(tokenizeCache, text, "tokenize").pipe(Effect.withSpan("CachedBackend.tokenize"))
    const sentencize: NLPBackendShape["sentencize"] = (text) =>
      cachedGet(sentencizeCache, text, "sentencize").pipe(Effect.withSpan("CachedBackend.sentencize"))
    const posTag: NLPBackendShape["posTag"] = (text) =>
      cachedGet(posTagCache, text, "posTag").pipe(Effect.withSpan("CachedBackend.posTag"))
    const lemmatize: NLPBackendShape["lemmatize"] = (text) =>
      cachedGet(lemmatizeCache, text, "lemmatize").pipe(Effect.withSpan("CachedBackend.lemmatize"))
    const extractEntities: NLPBackendShape["extractEntities"] = (text) =>
      cachedGet(entitiesCache, text, "extractEntities").pipe(Effect.withSpan("CachedBackend.extractEntities"))
    const parseDependencies: NLPBackendShape["parseDependencies"] = (sentence) =>
      cachedGet(dependenciesCache, sentence, "parseDependencies").pipe(
        Effect.withSpan("CachedBackend.parseDependencies")
      )
    const extractRelations: NLPBackendShape["extractRelations"] = (text) =>
      cachedGet(relationsCache, text, "extractRelations").pipe(Effect.withSpan("CachedBackend.extractRelations"))

    return {
      capabilities,
      extractEntities,
      extractRelations,
      lemmatize,
      name,
      parseDependencies,
      posTag,
      sentencize,
      tokenize
    }
  })
)

/**
 * Select the first backend whose capabilities enable a requested feature.
 *
 * **Details**
 *
 * The input order is the preference order: useful before building a layer when a caller has several engines but
 * only one operation needs a specialized capability.
 *
 * @category getters
 */
export const selectByCapability: {
  /**
   * Data-last: the capability first, the backends applied last.
   *
   * **Example** (Pick a tokenizer from no backends)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { selectByCapability } from "@beep/nlp-processing/Backend/Composition"
   *
   * O.isNone(selectByCapability("tokenization")([]))
   * // => true
   * ```
   */
  (capability: BackendCapability): (backends: ReadonlyArray<NLPBackendShape>) => O.Option<NLPBackendShape>
  /**
   * Data-first: the backends in preference order, then the capability.
   *
   * **Example** (Pick the first backend that tokenizes)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as O from "effect/Option"
   * import * as Str from "effect/String"
   * import { selectByCapability } from "@beep/nlp-processing/Backend/Composition"
   * import { BackendCapabilities } from "@beep/nlp-processing/Backend/NLPBackend"
   * import type { NLPBackendShape } from "@beep/nlp-processing/Backend/NLPBackend"
   *
   * const backend: NLPBackendShape = {
   *   name: "tokenizer",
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
   *   tokenize: (text) => Effect.succeed(Str.split(" ")(text)),
   *   sentencize: (text) => Effect.succeed([text]),
   *   posTag: () => Effect.succeed([]),
   *   lemmatize: () => Effect.succeed([]),
   *   extractEntities: () => Effect.succeed([]),
   *   parseDependencies: () => Effect.succeed([]),
   *   extractRelations: () => Effect.succeed([])
   * }
   * O.map(selectByCapability([backend], "tokenization"), (selected) => selected.name)
   * // => O.some("tokenizer")
   * ```
   */
  (backends: ReadonlyArray<NLPBackendShape>, capability: BackendCapability): O.Option<NLPBackendShape>
} = dual(2, (backends: ReadonlyArray<NLPBackendShape>, capability: BackendCapability): O.Option<NLPBackendShape> =>
  A.findFirst(backends, (backend) => backend.capabilities[capability])
)
