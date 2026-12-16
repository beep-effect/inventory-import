/**
 * What the Anthropic driver is built from: the environment names it reads, the model and token budget it uses when
 * none is set, its retry timing, and the options its layers accept.
 *
 * @packageDocumentation
 */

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
 * import { ANTHROPIC_API_KEY_ENV } from "@beep/anthropic/AnthropicConfig"
 *
 * ANTHROPIC_API_KEY_ENV
 * // => "AI_ANTHROPIC_API_KEY"
 * ```
 *
 * @category constants
 */
export const ANTHROPIC_API_KEY_ENV = "AI_ANTHROPIC_API_KEY" as const

/**
 * The environment name that overrides the model of the default language-model layer.
 *
 * **Details**
 *
 * When it is unset, {@link ANTHROPIC_DEFAULT_MODEL} applies. The id must be one the generated `@effect/ai-anthropic`
 * catalog accepts, since it checks the model id of every streamed answer.
 *
 * **Example** (Naming the model's variable)
 *
 * ```ts
 * import { ANTHROPIC_MODEL_ENV } from "@beep/anthropic/AnthropicConfig"
 *
 * ANTHROPIC_MODEL_ENV
 * // => "AI_ANTHROPIC_MODEL"
 * ```
 *
 * @category constants
 */
export const ANTHROPIC_MODEL_ENV = "AI_ANTHROPIC_MODEL" as const

/**
 * The Claude model the default language-model layer uses.
 *
 * **Gotchas**
 *
 * The generated `@effect/ai-anthropic` catalog checks the model id of every streamed answer, so keep this pinned
 * until the catalog accepts a newer id.
 *
 * **Example** (Reading the default model)
 *
 * ```ts
 * import { ANTHROPIC_DEFAULT_MODEL } from "@beep/anthropic/AnthropicConfig"
 *
 * ANTHROPIC_DEFAULT_MODEL
 * // => "claude-opus-4-6"
 * ```
 *
 * @category constants
 */
export const ANTHROPIC_DEFAULT_MODEL = "claude-opus-4-6" as const

/**
 * The output-token budget of a turn when the caller sets none.
 *
 * **Example** (Reading the default budget)
 *
 * ```ts
 * import { ANTHROPIC_DEFAULT_MAX_TOKENS } from "@beep/anthropic/AnthropicConfig"
 *
 * ANTHROPIC_DEFAULT_MAX_TOKENS
 * // => 16384
 * ```
 *
 * @category constants
 */
export const ANTHROPIC_DEFAULT_MAX_TOKENS = 16_384 as const

/**
 * How many times the default turn plan acquires the model before it gives up.
 *
 * **Example** (Reading the attempt count)
 *
 * ```ts
 * import { ANTHROPIC_DEFAULT_RETRY_ATTEMPTS } from "@beep/anthropic/AnthropicConfig"
 *
 * ANTHROPIC_DEFAULT_RETRY_ATTEMPTS
 * // => 4
 * ```
 *
 * @category constants
 */
export const ANTHROPIC_DEFAULT_RETRY_ATTEMPTS = 4 as const

/**
 * The first wait, in milliseconds, of the default plan's exponential retry; each later wait doubles it.
 *
 * **Example** (Working out the second wait)
 *
 * ```ts
 * import { ANTHROPIC_DEFAULT_RETRY_BASE_DELAY_MILLIS } from "@beep/anthropic/AnthropicConfig"
 *
 * ANTHROPIC_DEFAULT_RETRY_BASE_DELAY_MILLIS * 2
 * // => 500
 * ```
 *
 * @category constants
 */
export const ANTHROPIC_DEFAULT_RETRY_BASE_DELAY_MILLIS = 250 as const

/** A price in US dollars: finite and never below zero. */
const TokenPriceUsd = S.Finite.check(S.isGreaterThanOrEqualTo(0))

/**
 * Approximate static Anthropic model price used for usage attribution.
 *
 * **Details**
 *
 * The values are approximate on purpose: usage records use them to attribute cost to a product, while traces stay
 * for observability only.
 *
 * **Example** (Building a price row)
 *
 * ```ts
 * import { AnthropicApproximatePrice } from "@beep/anthropic/AnthropicConfig"
 *
 * const price = AnthropicApproximatePrice.make({
 *   inputPerMillionTokensUsd: 15,
 *   model: "claude-opus-4-6",
 *   outputPerMillionTokensUsd: 75
 * })
 * price.outputPerMillionTokensUsd
 * // => 75
 * ```
 *
 * @see {@link AnthropicApproximatePrice.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class AnthropicApproximatePrice extends S.Opaque<AnthropicApproximatePrice, { readonly brand: unique symbol }>()(
  S.Struct({
    inputPerMillionTokensUsd: TokenPriceUsd.pipe(
      S.annotateKey({ description: "Approximate US dollars per million input tokens for this model" })
    ),
    model: S.String.pipe(S.annotateKey({ description: "The Anthropic model id the price row is for" })),
    outputPerMillionTokensUsd: TokenPriceUsd.pipe(
      S.annotateKey({ description: "Approximate US dollars per million output tokens for this model" })
    )
  }).pipe(
    $I.annotate("AnthropicApproximatePrice", {
      description: "Approximate static Anthropic model price used for usage attribution."
    })
  )
) {
  static readonly equivalence = S.toEquivalence(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace AnthropicApproximatePrice {
  /**
   * Encoded representation of {@link AnthropicApproximatePrice}.
   *
   * @see {@link AnthropicApproximatePrice} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly inputPerMillionTokensUsd: number
    readonly model: string
    readonly outputPerMillionTokensUsd: number
  }
}

/**
 * The approximate price row of {@link ANTHROPIC_DEFAULT_MODEL}.
 *
 * **Example** (Reading the default model's output price)
 *
 * ```ts
 * import { ANTHROPIC_DEFAULT_APPROXIMATE_PRICE } from "@beep/anthropic/AnthropicConfig"
 *
 * ANTHROPIC_DEFAULT_APPROXIMATE_PRICE.outputPerMillionTokensUsd
 * // => 75
 * ```
 *
 * @category constants
 */
export const ANTHROPIC_DEFAULT_APPROXIMATE_PRICE: AnthropicApproximatePrice = AnthropicApproximatePrice.make({
  inputPerMillionTokensUsd: 15,
  model: ANTHROPIC_DEFAULT_MODEL,
  outputPerMillionTokensUsd: 75
})

const maxTokensDefault = Effect.succeed(PosInt.make(ANTHROPIC_DEFAULT_MAX_TOKENS))
const modelDefault = Effect.succeed<string>(ANTHROPIC_DEFAULT_MODEL)

/**
 * Options accepted by Anthropic language-model layer helpers.
 *
 * **Details**
 *
 * A missing `maxTokens` or `model` takes the package default when the options are made or decoded; a missing
 * `temperature` leaves the provider's own.
 *
 * **Example** (Making options with a smaller budget)
 *
 * ```ts
 * import { AnthropicLanguageModelOptions } from "@beep/anthropic/AnthropicConfig"
 *
 * const options = AnthropicLanguageModelOptions.make({ maxTokens: 1024 })
 * options.model
 * // => "claude-opus-4-6"
 * ```
 *
 * @see {@link AnthropicLanguageModelOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class AnthropicLanguageModelOptions extends S.Opaque<
  AnthropicLanguageModelOptions,
  { readonly brand: unique symbol }
>()(
  S.Struct({
    maxTokens: PosInt.pipe(
      S.annotateKey({ description: "The output-token budget, sent to Anthropic as `max_tokens`" }),
      S.withConstructorDefault(maxTokensDefault),
      S.withDecodingDefaultTypeKey(maxTokensDefault)
    ),
    model: S.String.pipe(
      S.annotateKey({ description: "The Anthropic model id the language-model layer asks" }),
      S.withConstructorDefault(modelDefault),
      S.withDecodingDefaultTypeKey(modelDefault)
    ),
    temperature: S.Finite.check(S.isBetween({ minimum: 0, maximum: 1 })).pipe(
      S.optionalKey,
      S.annotateKey({
        description: "Sampling temperature from 0 to 1, sent as `temperature`; the provider's own when absent"
      })
    )
  }).pipe(
    $I.annotate("AnthropicLanguageModelOptions", {
      description: "Options accepted by Anthropic language-model layer helpers."
    })
  )
) {
  static readonly equivalence = S.toEquivalence(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
}

export declare namespace AnthropicLanguageModelOptions {
  /**
   * Encoded representation of {@link AnthropicLanguageModelOptions}.
   *
   * @see {@link AnthropicLanguageModelOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly maxTokens?: number
    readonly model?: string
    readonly temperature?: number
  }
}
