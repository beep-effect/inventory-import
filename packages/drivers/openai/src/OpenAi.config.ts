/**
 * What the OpenAI driver is built from: the environment names it reads, the models it uses when none is set, and
 * the options its layers accept.
 *
 * @packageDocumentation
 */

import type * as OpenAiEmbeddingModel from "@effect/ai-openai/OpenAiEmbeddingModel"
import type * as OpenAiLanguageModel from "@effect/ai-openai/OpenAiLanguageModel"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { PosInt } from "./PosInt.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * The environment name the live client reads its redacted API key from.
 *
 * **Details**
 *
 * Keep a secret reference in local configuration and let Effect `Config` resolve the value; callers never pass a raw
 * key, and the key is never logged or put on a span.
 *
 * **Example** (Naming the key's variable)
 *
 * ```ts
 * import { OPENAI_API_KEY_ENV } from "@beep/openai/OpenAiConfig"
 *
 * OPENAI_API_KEY_ENV
 * // => "AI_OPENAI_API_KEY"
 * ```
 *
 * @category constants
 */
export const OPENAI_API_KEY_ENV = "AI_OPENAI_API_KEY" as const

/**
 * The environment name that overrides the model of the live language-model layer.
 *
 * **Example** (Naming the language model's variable)
 *
 * ```ts
 * import { OPENAI_MODEL_ENV } from "@beep/openai/OpenAiConfig"
 *
 * OPENAI_MODEL_ENV
 * // => "AI_OPENAI_MODEL"
 * ```
 *
 * @category constants
 */
export const OPENAI_MODEL_ENV = "AI_OPENAI_MODEL" as const

/**
 * The environment name that overrides the model of the live embedding-model layer.
 *
 * **Example** (Naming the embedding model's variable)
 *
 * ```ts
 * import { OPENAI_EMBEDDING_MODEL_ENV } from "@beep/openai/OpenAiConfig"
 *
 * OPENAI_EMBEDDING_MODEL_ENV
 * // => "AI_OPENAI_EMBEDDING_MODEL"
 * ```
 *
 * @category constants
 */
export const OPENAI_EMBEDDING_MODEL_ENV = "AI_OPENAI_EMBEDDING_MODEL" as const

/**
 * The Responses API model the language-model layers use when none is set.
 *
 * **Example** (Reading the default language model)
 *
 * ```ts
 * import { OPENAI_DEFAULT_MODEL } from "@beep/openai/OpenAiConfig"
 *
 * OPENAI_DEFAULT_MODEL
 * // => "gpt-4o-mini"
 * ```
 *
 * @category constants
 */
export const OPENAI_DEFAULT_MODEL = "gpt-4o-mini" satisfies OpenAiLanguageModel.Model

/**
 * The embeddings model the embedding-model layers use when none is set.
 *
 * **Example** (Reading the default embedding model)
 *
 * ```ts
 * import { OPENAI_DEFAULT_EMBEDDING_MODEL } from "@beep/openai/OpenAiConfig"
 *
 * OPENAI_DEFAULT_EMBEDDING_MODEL
 * // => "text-embedding-3-small"
 * ```
 *
 * @category constants
 */
export const OPENAI_DEFAULT_EMBEDDING_MODEL = "text-embedding-3-small" satisfies OpenAiEmbeddingModel.Model

const languageModelDefault = Effect.succeed<string>(OPENAI_DEFAULT_MODEL)
const embeddingModelDefault = Effect.succeed<string>(OPENAI_DEFAULT_EMBEDDING_MODEL)

/**
 * Options accepted by the OpenAI language-model Layer factory.
 *
 * **Details**
 *
 * A missing `model` is {@link OPENAI_DEFAULT_MODEL}, when the options are made and when they are decoded.
 *
 * **Example** (Making options with the default model)
 *
 * ```ts
 * import { OpenAiLanguageModelOptions } from "@beep/openai/OpenAiConfig"
 *
 * OpenAiLanguageModelOptions.make({}).model
 * // => "gpt-4o-mini"
 * ```
 *
 * @see {@link OpenAiLanguageModelOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OpenAiLanguageModelOptions extends S.Opaque<
  OpenAiLanguageModelOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    model: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The Responses API model id the language-model layer asks" }),
      S.withConstructorDefault(languageModelDefault),
      S.withDecodingDefaultTypeKey(languageModelDefault)
    )
  }).pipe(
    $I.annotate("OpenAiLanguageModelOptions", {
      description: "Options accepted by the OpenAI language-model Layer factory."
    })
  )
) {
  static readonly equivalence = S.toEquivalence(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace OpenAiLanguageModelOptions {
  /**
   * Encoded representation of {@link OpenAiLanguageModelOptions}.
   *
   * @see {@link OpenAiLanguageModelOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly model?: string
  }
}

/**
 * Options accepted by the OpenAI embedding-model Layer factory.
 *
 * **Details**
 *
 * `dimensions` has no default: the caller always says how long a vector is. A missing `model` is
 * {@link OPENAI_DEFAULT_EMBEDDING_MODEL}.
 *
 * **Example** (Making options for 1536-long vectors)
 *
 * ```ts
 * import { OpenAiEmbeddingModelOptions } from "@beep/openai/OpenAiConfig"
 *
 * OpenAiEmbeddingModelOptions.make({ dimensions: 1536 }).model
 * // => "text-embedding-3-small"
 * ```
 *
 * @see {@link OpenAiEmbeddingModelOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class OpenAiEmbeddingModelOptions extends S.Opaque<
  OpenAiEmbeddingModelOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    dimensions: PosInt.pipe(
      S.annotateKey({ description: "How long each vector is, provided as `EmbeddingModel.Dimensions`" })
    ),
    model: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The embeddings API model id the embedding-model layer asks" }),
      S.withConstructorDefault(embeddingModelDefault),
      S.withDecodingDefaultTypeKey(embeddingModelDefault)
    )
  }).pipe(
    $I.annotate("OpenAiEmbeddingModelOptions", {
      description: "Options accepted by the OpenAI embedding-model Layer factory."
    })
  )
) {
  static readonly equivalence = S.toEquivalence(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace OpenAiEmbeddingModelOptions {
  /**
   * Encoded representation of {@link OpenAiEmbeddingModelOptions}.
   *
   * @see {@link OpenAiEmbeddingModelOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly dimensions: number
    readonly model?: string
  }
}
