/**
 * The contract every NLP backend (wink-nlp, CoreNLP, spaCy, a model adapter) meets, so the capability can swap
 * engines behind one API.
 *
 * **Details**
 *
 * A backend names itself, advertises its capabilities and answers each operation or fails with one of the three
 * backend failures. The combinators of `Backend/Composition` wrap one backend in another for fallback and caching.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import type * as Effect from "effect/Effect"
import { dual, pipe } from "effect/Function"
import * as Inspectable from "effect/Inspectable"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { alwaysEquivalent } from "@beep/schema/SchemaUtils/toEquivalence"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import type * as GraphSchema from "../Graph/Schema.schema.ts"
import { $I } from "../internal/identity.ts"

const renderCause = (cause: unknown): string => Inspectable.toStringUnknown(cause)

type BackendNotSupportedOptions = {
  readonly message?: string
}

type BackendOperationErrorOptions = {
  readonly cause: unknown
}

const isBackendNotSupportedDataFirst = (args: IArguments): boolean => args.length >= 3 || P.isString(args[1])

const isBackendOperationErrorDataFirst = (args: IArguments): boolean => args.length >= 3

/**
 * Failure raised when an NLP backend does not support a requested operation
 *
 * **Example** (Name the unsupported operation)
 *
 * ```ts
 * import { BackendNotSupported } from "@beep/nlp-processing/Backend/NLPBackend"
 *
 * const error = BackendNotSupported.make({
 *   backend: "minimal",
 *   operation: "parseDependencies",
 *   message: "Dependency parsing is unavailable"
 * })
 * error._tag
 * // => "BackendNotSupported"
 * ```
 *
 * @see {@link BackendNotSupported.Encoded} for fields such as `_tag` and `backend`
 * @category errors
 */
export class BackendNotSupported extends S.TaggedError<BackendNotSupported, { readonly brand: unique symbol }>(
  $I.id("BackendNotSupported")
)(
  "BackendNotSupported",
  {
    backend: S.String.pipe(S.annotateKey({ description: "The backend that was asked" })),
    message: S.String.pipe(S.annotateKey({ description: "What the backend cannot do" })),
    operation: S.String.pipe(S.annotateKey({ description: "The operation it does not support" }))
  },
  { description: "Failure raised when an NLP backend does not support a requested operation" }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)

  /** The failure for one operation, with a default message unless `options.message` gives one. */
  static readonly forOperation: {
    /**
     * Data-first: the backend, the operation and the options.
     *
     * **Example** (Name an unsupported parse)
     *
     * ```ts
     * import { BackendNotSupported } from "@beep/nlp-processing/Backend/NLPBackend"
     *
     * BackendNotSupported.forOperation("minimal", "parseDependencies", {}).message
     * // => "Backend minimal does not support parseDependencies"
     * ```
     */
    (backend: string, operation: string, options?: BackendNotSupportedOptions): BackendNotSupported
    /**
     * Data-last: the operation and options first, the backend applied last.
     *
     * **Example** (Name the backend last)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { BackendNotSupported } from "@beep/nlp-processing/Backend/NLPBackend"
     *
     * pipe("minimal", BackendNotSupported.forOperation("parseDependencies", { message: "No parser" })).message
     * // => "No parser"
     * ```
     */
    (operation: string, options?: BackendNotSupportedOptions): (backend: string) => BackendNotSupported
  } = dual(
    isBackendNotSupportedDataFirst,
    (backend: string, operation: string, options?: BackendNotSupportedOptions): BackendNotSupported =>
      BackendNotSupported.make({
        backend,
        operation,
        message: `Backend ${backend} does not support ${operation}`,
        ...options
      })
  )
}

export declare namespace BackendNotSupported {
  /**
   * Wire shape of a {@link BackendNotSupported} failure.
   *
   * @see {@link BackendNotSupported} for the schema that checks fields such as `_tag` and `backend`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BackendNotSupported"
    readonly backend: string
    readonly message: string
    readonly operation: string
  }
}

/**
 * Failure raised when an NLP backend fails to initialize
 *
 * **Details**
 *
 * The cause travels with the failure but takes no part in its equivalence.
 *
 * **Example** (Name the backend that failed to start)
 *
 * ```ts
 * import { BackendInitError } from "@beep/nlp-processing/Backend/NLPBackend"
 *
 * const error = BackendInitError.make({
 *   backend: "wink-nlp",
 *   cause: { reason: "model load failed" },
 *   message: "Backend wink-nlp failed to initialize"
 * })
 * error.backend
 * // => "wink-nlp"
 * ```
 *
 * @see {@link BackendInitError.Encoded} for fields such as `_tag` and `backend`
 * @category errors
 */
export class BackendInitError extends S.TaggedError<BackendInitError, { readonly brand: unique symbol }>(
  $I.id("BackendInitError")
)(
  "BackendInitError",
  {
    backend: S.String.pipe(S.annotateKey({ description: "The backend that failed to start" })),
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({ description: "The failure the backend raised while starting" }),
      S.overrideToEquivalence(alwaysEquivalent)
    ),
    message: S.String.pipe(S.annotateKey({ description: "What failed, with the cause rendered" }))
  },
  { description: "Failure raised when an NLP backend fails to initialize" }
) {
  static readonly equivalence = S.toEquivalence(this)

  /** The failure for a backend that did not start, its message rendering the cause. */
  static readonly fromCause: {
    /**
     * Data-first: the backend, then the cause it raised.
     *
     * **Example** (A backend whose model is missing)
     *
     * ```ts
     * import { BackendInitError } from "@beep/nlp-processing/Backend/NLPBackend"
     *
     * BackendInitError.fromCause("wink-nlp", "missing model").message
     * // => "Backend wink-nlp failed to initialize: missing model"
     * ```
     */
    (backend: string, raised: unknown): BackendInitError
    /**
     * Data-last: the cause first, the backend applied last.
     *
     * **Example** (Name the backend last)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { BackendInitError } from "@beep/nlp-processing/Backend/NLPBackend"
     *
     * pipe("wink-nlp", BackendInitError.fromCause("missing model")).backend
     * // => "wink-nlp"
     * ```
     */
    (raised: unknown): (backend: string) => BackendInitError
  } = dual(2, (backend: string, raised: unknown): BackendInitError =>
    BackendInitError.make({
      backend,
      cause: raised,
      message: `Backend ${backend} failed to initialize: ${renderCause(raised)}`
    })
  )
}

export declare namespace BackendInitError {
  /**
   * Wire shape of a {@link BackendInitError} failure.
   *
   * @see {@link BackendInitError} for the schema that checks fields such as `_tag` and `backend`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BackendInitError"
    readonly backend: string
    readonly cause: S.Json
    readonly message: string
  }
}

/**
 * Failure raised when an NLP backend operation fails at runtime
 *
 * **Details**
 *
 * The cause travels with the failure but takes no part in its equivalence.
 *
 * **Example** (Name the operation that failed)
 *
 * ```ts
 * import { BackendOperationError } from "@beep/nlp-processing/Backend/NLPBackend"
 *
 * const error = BackendOperationError.make({
 *   backend: "wink-nlp",
 *   operation: "posTag",
 *   cause: { reason: "tokenizer failed" },
 *   message: "Backend wink-nlp operation posTag failed"
 * })
 * error.operation
 * // => "posTag"
 * ```
 *
 * @see {@link BackendOperationError.Encoded} for fields such as `_tag` and `backend`
 * @category errors
 */
export class BackendOperationError extends S.TaggedError<BackendOperationError, { readonly brand: unique symbol }>(
  $I.id("BackendOperationError")
)(
  "BackendOperationError",
  {
    backend: S.String.pipe(S.annotateKey({ description: "The backend that was asked" })),
    cause: S.Defect({ includeStack: true }).pipe(
      S.annotateKey({ description: "The failure the operation raised" }),
      S.overrideToEquivalence(alwaysEquivalent)
    ),
    message: S.String.pipe(S.annotateKey({ description: "What failed, with the cause rendered" })),
    operation: S.String.pipe(S.annotateKey({ description: "The operation that failed" }))
  },
  { description: "Failure raised when an NLP backend operation fails at runtime" }
) {
  static readonly equivalence = S.toEquivalence(this)

  /** The failure for one operation, its message rendering the cause. */
  static readonly fromCause: {
    /**
     * Data-first: the backend, the operation and the cause.
     *
     * **Example** (A tagger that failed)
     *
     * ```ts
     * import { BackendOperationError } from "@beep/nlp-processing/Backend/NLPBackend"
     *
     * BackendOperationError.fromCause("wink-nlp", "posTag", { cause: "bad input" }).message
     * // => "Backend wink-nlp operation posTag failed: bad input"
     * ```
     */
    (backend: string, operation: string, options: BackendOperationErrorOptions): BackendOperationError
    /**
     * Data-last: the operation and the cause first, the backend applied last.
     *
     * **Example** (Name the backend last)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { BackendOperationError } from "@beep/nlp-processing/Backend/NLPBackend"
     *
     * pipe("wink-nlp", BackendOperationError.fromCause("posTag", { cause: "bad input" })).operation
     * // => "posTag"
     * ```
     */
    (operation: string, options: BackendOperationErrorOptions): (backend: string) => BackendOperationError
  } = dual(
    isBackendOperationErrorDataFirst,
    (backend: string, operation: string, options: BackendOperationErrorOptions): BackendOperationError =>
      BackendOperationError.make({
        backend,
        cause: options.cause,
        message: `Backend ${backend} operation ${operation} failed: ${renderCause(options.cause)}`,
        operation
      })
  )
}

export declare namespace BackendOperationError {
  /**
   * Wire shape of a {@link BackendOperationError} failure.
   *
   * @see {@link BackendOperationError} for the schema that checks fields such as `_tag` and `backend`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "BackendOperationError"
    readonly backend: string
    readonly cause: S.Json
    readonly message: string
    readonly operation: string
  }
}

/**
 * A backend failure
 *
 * **Details**
 *
 * The three recoverable backend failures, branched by `_tag`.
 *
 * **Example** (Recognize a backend failure)
 *
 * ```ts
 * import { NLPBackendError, notSupported } from "@beep/nlp-processing/Backend/NLPBackend"
 *
 * NLPBackendError.is(notSupported("minimal", "ner"))
 * // => true
 * ```
 *
 * @see {@link NLPBackendError.Encoded} for the input alternatives including `BackendNotSupported.Encoded` and `BackendInitError.Encoded`
 * @see {@link BackendOperationError} for failures during an operation
 * @see {@link BackendInitError} for failures during initialization
 * @see {@link BackendNotSupported} for the error for an unsupported backend
 * @category models
 */
export const NLPBackendError = S.Union([BackendNotSupported, BackendInitError, BackendOperationError]).pipe(
  S.toTaggedUnion("_tag"),
  $I.annotate("NLPBackendError", { description: "A backend failure" }),
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

export type NLPBackendError = typeof NLPBackendError.Type

export declare namespace NLPBackendError {
  /**
   * Wire shape of any {@link NLPBackendError}.
   *
   * @see {@link NLPBackendError} for the schema that distinguishes the cases including `BackendNotSupported.Encoded` and `BackendInitError.Encoded`
   * @category models
   */
  export type Encoded = BackendNotSupported.Encoded | BackendInitError.Encoded | BackendOperationError.Encoded
}

/**
 * Capabilities of an NLP backend service
 *
 * **Details**
 *
 * One flag per operation family, so a caller can choose a backend before it asks for an operation.
 *
 * **Example** (Declare what a backend can do)
 *
 * ```ts
 * import { BackendCapabilities } from "@beep/nlp-processing/Backend/NLPBackend"
 *
 * const capabilities = BackendCapabilities.make({
 *   constituencyParsing: false,
 *   coreferenceResolution: false,
 *   dependencyParsing: false,
 *   lemmatization: true,
 *   ner: true,
 *   posTagging: true,
 *   relationExtraction: false,
 *   sentencization: true,
 *   tokenization: true
 * })
 * capabilities.tokenization
 * // => true
 * ```
 *
 * @see {@link BackendCapabilities.Encoded} for fields such as `constituencyParsing` and `coreferenceResolution`
 * @category models
 */
export class BackendCapabilities extends S.Opaque<BackendCapabilities, { readonly brand: unique symbol }>()(
  S.Struct({
    constituencyParsing: S.Boolean.pipe(S.annotateKey({ description: "Constituency parsing (phrase structure)." })),
    coreferenceResolution: S.Boolean.pipe(
      S.annotateKey({ description: "Coreference resolution (entity mention linking)." })
    ),
    dependencyParsing: S.Boolean.pipe(S.annotateKey({ description: "Dependency parsing (syntactic structure)." })),
    lemmatization: S.Boolean.pipe(S.annotateKey({ description: "Lemmatization (morphological normalization)." })),
    ner: S.Boolean.pipe(S.annotateKey({ description: "Named entity recognition (PERSON, ORG, LOC, ...)." })),
    posTagging: S.Boolean.pipe(S.annotateKey({ description: "Part-of-speech tagging." })),
    relationExtraction: S.Boolean.pipe(S.annotateKey({ description: "Semantic relation extraction." })),
    sentencization: S.Boolean.pipe(S.annotateKey({ description: "Sentence boundary detection." })),
    tokenization: S.Boolean.pipe(S.annotateKey({ description: "Basic tokenization (word segmentation)." }))
  }).pipe($I.annotate("BackendCapabilities", { description: "Capabilities of an NLP backend service" }))
) {}

export declare namespace BackendCapabilities {
  /**
   * Wire shape of {@link BackendCapabilities}.
   *
   * @see {@link BackendCapabilities} for the schema that checks fields such as `constituencyParsing` and `coreferenceResolution`
   * @category models
   */
  export interface Encoded {
    readonly constituencyParsing: boolean
    readonly coreferenceResolution: boolean
    readonly dependencyParsing: boolean
    readonly lemmatization: boolean
    readonly ner: boolean
    readonly posTagging: boolean
    readonly relationExtraction: boolean
    readonly sentencization: boolean
    readonly tokenization: boolean
  }
}

/**
 * One capability flag of {@link BackendCapabilities}, by its field name.
 *
 * @category models
 */
export type BackendCapability = keyof typeof BackendCapabilities.fields

/**
 * The operations of the {@link NLPBackend} service.
 *
 * **Details**
 *
 * An operation a backend does not support fails with {@link BackendNotSupported}. `posTag` and `lemmatize` keep one
 * result per token; `extractEntities` and `extractRelations` surface semantic spans.
 *
 * @category services
 */
export interface NLPBackendShape {
  readonly capabilities: BackendCapabilities
  readonly extractEntities: (text: string) => Effect.Effect<ReadonlyArray<GraphSchema.EntityNode>, NLPBackendError>
  readonly extractRelations: (text: string) => Effect.Effect<ReadonlyArray<GraphSchema.RelationNode>, NLPBackendError>
  readonly lemmatize: (text: string) => Effect.Effect<ReadonlyArray<GraphSchema.LemmaNode>, NLPBackendError>
  readonly name: string
  readonly parseDependencies: (
    sentence: string
  ) => Effect.Effect<ReadonlyArray<GraphSchema.DependencyNode>, NLPBackendError>
  readonly posTag: (text: string) => Effect.Effect<ReadonlyArray<GraphSchema.POSNode>, NLPBackendError>
  readonly sentencize: (text: string) => Effect.Effect<ReadonlyArray<string>, NLPBackendError>
  readonly tokenize: (text: string) => Effect.Effect<ReadonlyArray<string>, NLPBackendError>
}

/**
 * The pluggable NLP backend a graph builder or the NLP service asks.
 *
 * @category services
 */
export class NLPBackend extends Context.Service<NLPBackend, NLPBackendShape>()($I.id("NLPBackend")) {}

/**
 * Whether a backend advertises one capability.
 *
 * @category predicates
 */
export const supportsCapability: {
  /**
   * Data-last: the capability first, for a filter over backends.
   *
   * **Example** (Keep the backends that tokenize)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { BackendCapabilities, supportsCapability } from "@beep/nlp-processing/Backend/NLPBackend"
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
   *   tokenize: (text) => Effect.succeed([text]),
   *   sentencize: (text) => Effect.succeed([text]),
   *   posTag: () => Effect.succeed([]),
   *   lemmatize: () => Effect.succeed([]),
   *   extractEntities: () => Effect.succeed([]),
   *   parseDependencies: () => Effect.succeed([]),
   *   extractRelations: () => Effect.succeed([])
   * }
   * supportsCapability("tokenization")(backend)
   * // => true
   * ```
   */
  (capability: BackendCapability): (backend: NLPBackendShape) => boolean
  /**
   * Data-first: the backend and the capability.
   *
   * **Example** (Ask a backend whether it parses dependencies)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import { BackendCapabilities, supportsCapability } from "@beep/nlp-processing/Backend/NLPBackend"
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
   *   tokenize: (text) => Effect.succeed([text]),
   *   sentencize: (text) => Effect.succeed([text]),
   *   posTag: () => Effect.succeed([]),
   *   lemmatize: () => Effect.succeed([]),
   *   extractEntities: () => Effect.succeed([]),
   *   parseDependencies: () => Effect.succeed([]),
   *   extractRelations: () => Effect.succeed([])
   * }
   * supportsCapability(backend, "dependencyParsing")
   * // => false
   * ```
   */
  (backend: NLPBackendShape, capability: BackendCapability): boolean
} = dual(2, (backend: NLPBackendShape, capability: BackendCapability): boolean => backend.capabilities[capability])

/**
 * The capabilities a backend advertises, in the order {@link BackendCapabilities} declares them.
 *
 * **Example** (List what a backend can do)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { BackendCapabilities, getSupportedCapabilities } from "@beep/nlp-processing/Backend/NLPBackend"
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
 *   tokenize: (text) => Effect.succeed([text]),
 *   sentencize: (text) => Effect.succeed([text]),
 *   posTag: () => Effect.succeed([]),
 *   lemmatize: () => Effect.succeed([]),
 *   extractEntities: () => Effect.succeed([]),
 *   parseDependencies: () => Effect.succeed([]),
 *   extractRelations: () => Effect.succeed([])
 * }
 * getSupportedCapabilities(backend)
 * // => ["sentencization", "tokenization"]
 * ```
 *
 * @category getters
 */
export const getSupportedCapabilities = (backend: NLPBackendShape): ReadonlyArray<BackendCapability> =>
  pipe(
    Struct.keys(BackendCapabilities.fields),
    A.filter((capability) => backend.capabilities[capability])
  )

/**
 * A {@link BackendNotSupported} failure with a default message.
 *
 * **Details**
 *
 * An overriding message travels in an options object, as it does on `BackendNotSupported.forOperation`, so the
 * backend name can be applied last in a `pipe` without the two strings becoming ambiguous.
 *
 * @category constructors
 */
export const notSupported: {
  /**
   * Data-last: the operation and options first, the backend name applied last.
   *
   * **Example** (Give the message, then the backend)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { notSupported } from "@beep/nlp-processing/Backend/NLPBackend"
   *
   * pipe("minimal", notSupported("dependencyParsing", { message: "No parser bundled" })).message
   * // => "No parser bundled"
   * ```
   */
  (operation: string, options?: BackendNotSupportedOptions): (backend: string) => BackendNotSupported
  /**
   * Data-first: the backend, the operation and the options.
   *
   * **Example** (Default message)
   *
   * ```ts
   * import { notSupported } from "@beep/nlp-processing/Backend/NLPBackend"
   *
   * notSupported("minimal", "dependencyParsing", {}).message
   * // => "Backend minimal does not support dependencyParsing"
   * ```
   */
  (backend: string, operation: string, options?: BackendNotSupportedOptions): BackendNotSupported
} = dual(
  isBackendNotSupportedDataFirst,
  (backend: string, operation: string, options?: BackendNotSupportedOptions): BackendNotSupported =>
    BackendNotSupported.forOperation(backend, operation, options)
)

/**
 * A {@link BackendInitError} from an unknown initialization cause.
 *
 * **Example** (A backend whose model is missing)
 *
 * ```ts
 * import { initError } from "@beep/nlp-processing/Backend/NLPBackend"
 *
 * initError("wink-nlp", { reason: "missing model" }).backend
 * // => "wink-nlp"
 * ```
 *
 * @category constructors
 */
export const initError: typeof BackendInitError.fromCause = BackendInitError.fromCause

/**
 * A {@link BackendOperationError} for a failed backend operation.
 *
 * @category constructors
 */
export const operationError: {
  /**
   * Data-last: the operation and cause first, the backend name applied last.
   *
   * **Example** (Name the backend last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { operationError } from "@beep/nlp-processing/Backend/NLPBackend"
   *
   * pipe("wink-nlp", operationError("tokenize", { reason: "bad input" })).backend
   * // => "wink-nlp"
   * ```
   */
  (operation: string, raised: unknown): (backend: string) => BackendOperationError
  /**
   * Data-first: the backend, the operation and the cause.
   *
   * **Example** (A tokenizer that failed)
   *
   * ```ts
   * import { operationError } from "@beep/nlp-processing/Backend/NLPBackend"
   *
   * operationError("wink-nlp", "tokenize", { reason: "bad input" }).operation
   * // => "tokenize"
   * ```
   */
  (backend: string, operation: string, raised: unknown): BackendOperationError
} = dual(3, (backend: string, operation: string, raised: unknown): BackendOperationError =>
  BackendOperationError.fromCause(backend, operation, { cause: raised })
)
