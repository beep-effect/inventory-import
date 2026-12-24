/**
 * The model path's data: which model, whether AI is on, what a call asks, what came back, and the five troubles a
 * failed call is one of.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"
import type * as AiError from "effect/ai/AiError"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { OpenRouterSettings } from "./OpenRouter.config.ts"
import { $I } from "./internal/identity.ts"

/**
 * A vendor/model id, as OpenRouter names models
 *
 * **Details**
 *
 * A vendor/model id as OpenRouter names models (`anthropic/claude-haiku-5.5`).
 *
 * @see {@link ModelId.Encoded} for the model id supplied as a string
 * @category models
 */
export const ModelId = S.String.check(S.isMaxLength(200), S.isPattern(/^[A-Za-z0-9._-]+\/[A-Za-z0-9._:~-]+$/)).pipe(
  S.brand("ModelId"),
  $I.annotate("ModelId", { description: "A vendor/model id, as OpenRouter names models" }),
  withStatics((schema) => ({
    Collection: schema.pipe(
      S.Array,
      withStatics((items) => ({ decodeEffect: S.decodeEffect(items) }))
    )
  }))
)

export type ModelId = typeof ModelId.Type

export declare namespace ModelId {
  /**
   * The requested model's vendor and name in the text accepted by OpenRouter.
   *
   * @see {@link ModelId} for the schema that checks the model id supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The model that answered, as the provider reported it
 *
 * **Details**
 *
 * The name of the model that answered, as the provider reported it.
 *
 * @see {@link ModelName.Encoded} for the model name supplied as a string
 * @category models
 */
export const ModelName = S.String.check(S.isMinLength(1), S.isMaxLength(200)).pipe(
  $I.annotate("ModelName", { description: "The model that answered, as the provider reported it" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type ModelName = typeof ModelName.Type

export declare namespace ModelName {
  /**
   * The provider's reported model name, which may include a dated suffix.
   *
   * @see {@link ModelName} for the schema that checks the model name supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Whether the model that answered is one of the fallbacks. A provider reports a dated variant of the model asked
 * (`vendor/model-2026-01-01`), so the longest id the reported name starts with says which one answered, and the model
 * asked wins a tie: a name that is the model asked, or a dated variant of it, is never a fallback, even when a
 * fallback's id is the start of it (`openai/gpt-4o-mini` asked, `openai/gpt-4o` its fallback).
 *
 * @category predicates
 */
export const isFallbackOf: {
  /**
   * Data-last. Capture the model choices before reading an answer.
   *
   * **Example** (Recognize a dated fallback model)
   *
   * ```ts
   * import { ModelId, ModelName, isFallbackOf } from "@beep/openrouter/OpenRouterModel"
   *
   * const asked = {
   *   model: ModelId.make("vendor/primary"),
   *   fallbackModels: [ModelId.make("vendor/backup")]
   * }
   *
   * const cameFromFallback = isFallbackOf(asked)
   * cameFromFallback(ModelName.make("vendor/backup-2026-01-01"))
   * // => true
   * ```
   */
  (asked: {
    readonly model: ModelId
    readonly fallbackModels: ReadonlyArray<ModelId>
  }): (answered: ModelName) => boolean
  /**
   * Data-first. Compare the reported model and the requested models together.
   *
   * **Example** (Keep a dated variant of the requested model classified as primary)
   *
   * ```ts
   * import { ModelId, ModelName, isFallbackOf } from "@beep/openrouter/OpenRouterModel"
   *
   * const asked = {
   *   model: ModelId.make("vendor/primary"),
   *   fallbackModels: [ModelId.make("vendor/backup")]
   * }
   *
   * isFallbackOf(ModelName.make("vendor/primary-2026-01-01"), asked)
   * // => false
   * ```
   */
  (answered: ModelName, asked: { readonly model: ModelId; readonly fallbackModels: ReadonlyArray<ModelId> }): boolean
} = dual(
  2,
  (
    answered: ModelName,
    { model, fallbackModels }: { readonly model: ModelId; readonly fallbackModels: ReadonlyArray<ModelId> }
  ): boolean => {
    const matched = (id: ModelId): number => (Str.startsWith(id)(answered) ? Str.length(id) : -1)
    const asked = matched(model)
    return A.some(fallbackModels, (fallback) => matched(fallback) > asked)
  }
)

/**
 * noKey: no key is set, and AI is not turned off. Disabled: AI is turned off, with or without a key
 *
 * **Details**
 *
 * Why AI is off: it was turned off (with a key set or not: turning it off wins), or no key is set.
 *
 * @see {@link OffReason.Encoded} for the input alternatives `"NoKey"` and `"Disabled"`
 * @category models
 */
export const OffReason = LiteralKit(["NoKey", "Disabled"]).pipe(
  $I.annotate("OffReason", {
    description: "noKey: no key is set, and AI is not turned off. Disabled: AI is turned off, with or without a key"
  })
)

export type OffReason = typeof OffReason.Type

export declare namespace OffReason {
  /**
   * Whether model access is disabled by configuration or no key was supplied.
   *
   * @see {@link OffReason} for the schema that distinguishes the cases `"NoKey"` and `"Disabled"`
   * @category models
   */
  export type Encoded = "NoKey" | "Disabled"
}

const AccessKind = LiteralKit(["On", "Off"]).pipe(
  $I.annotate("AccessKind", { description: "Whether the driver can call a model" })
)

const onModelFields = {
  model: ModelId.pipe(S.annotateKey({ description: "The model asked first" })),
  fallbackModels: S.Array(ModelId.pipe(S.annotateKey({ description: "One fallback vendor/model id" }))).pipe(
    S.annotateKey({ description: "OpenRouter's in-call fallback list" })
  )
}

const offFields = {
  kind: S.tag("Off"),
  why: OffReason.pipe(S.annotateKey({ description: "Why AI is off" })),
  model: ModelId.pipe(S.annotateKey({ description: "The model that would be asked" }))
}

class AccessOn extends S.Opaque<AccessOn, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("On"),
    apiKey: S.Redacted(S.String).pipe(S.annotateKey({ description: "The OpenRouter key" })),
    ...onModelFields
  }).pipe(
    S.annotateKey({ description: "AI is on: the key, the model and its fallbacks" }),
    $I.annotate("AccessOn", { description: "AI is on: the key, the model and its fallbacks" })
  )
) {}

class AccessOff extends S.Opaque<AccessOff, { readonly brand: unique symbol }>()(
  S.Struct(offFields).pipe(
    S.annotateKey({ description: "AI is off, and why" }),
    $I.annotate("AccessOff", { description: "AI is off, and why" })
  )
) {}

/**
 * Whether a model can be called, and with what
 *
 * **Details**
 *
 * Whether the driver can call a model: on, with the key, or off, with why.
 *
 * @see {@link ModelAccess.Encoded} for the input alternatives `On.Encoded` and `Off.Encoded`
 * @category models
 */
export const ModelAccess = AccessKind.mapMembers(() => Tuple.make(AccessOn, AccessOff)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("ModelAccess", { description: "Whether a model can be called, and with what" })
)

export type ModelAccess = typeof ModelAccess.Type

export declare namespace ModelAccess {
  /**
   * AI is on: the key, the model and its fallbacks.
   *
   * @category models
   */
  export type On = Extract<ModelAccess, { readonly kind: "On" }>
  /**
   * AI is off, and why.
   *
   * @category models
   */
  export type Off = Extract<ModelAccess, { readonly kind: "Off" }>
  /**
   * The driver's model access, with the key only in the enabled case.
   *
   * @see {@link ModelAccess} for the schema that distinguishes the cases `On.Encoded` and `Off.Encoded`
   * @category models
   */
  export type Encoded = On.Encoded | Off.Encoded
  /**
   * The encoded fields used by the enabled driver.
   *
   * @category models
   */
  export namespace On {
    /**
     * The enabled configuration with the model, fallbacks and redacted key.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "On"
      readonly apiKey: Redacted.Redacted<string>
      readonly model: ModelId.Encoded
      readonly fallbackModels: ReadonlyArray<ModelId.Encoded>
    }
  }
  /**
   * The encoded fields used when the driver cannot call a model.
   *
   * @category models
   */
  export namespace Off {
    /**
     * The configured model and the reason no request may be made.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Off"
      readonly why: OffReason.Encoded
      readonly model: ModelId.Encoded
    }
  }
}

/**
 * The access the settings give: on only when enabled and a key is set.
 *
 * @category converting
 */
export const modelAccessOf = (settings: OpenRouterSettings): ModelAccess => {
  if (!settings.enabled) return AccessOff.make({ why: "Disabled", model: settings.model })
  return O.match(settings.apiKey, {
    onNone: () => AccessOff.make({ why: "NoKey", model: settings.model }),
    onSome: (apiKey: Redacted.Redacted<string>) =>
      AccessOn.make({ apiKey, model: settings.model, fallbackModels: settings.fallbackModels })
  })
}

class StatusOn extends S.Opaque<StatusOn, { readonly brand: unique symbol }>()(
  S.Struct({
    kind: S.tag("On"),
    ...onModelFields
  }).pipe(
    S.annotateKey({ description: "AI is on: the model and its fallbacks" }),
    $I.annotate("StatusOn", { description: "AI is on: the model and its fallbacks" })
  )
) {}

class StatusOff extends S.Opaque<StatusOff, { readonly brand: unique symbol }>()(
  S.Struct(offFields).pipe(
    S.annotateKey({ description: "AI is off, and why" }),
    $I.annotate("StatusOff", { description: "AI is off, and why" })
  )
) {}

/**
 * What will answer a model call
 *
 * **Details**
 *
 * What will answer a model call, without the key: what a status screen may show.
 *
 * @see {@link ModelStatus.Encoded} for the input alternatives `On.Encoded` and `Off.Encoded`
 * @category models
 */
export const ModelStatus = AccessKind.mapMembers(() => Tuple.make(StatusOn, StatusOff)).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("ModelStatus", { description: "What will answer a model call" })
)

export type ModelStatus = typeof ModelStatus.Type

export declare namespace ModelStatus {
  /**
   * AI is on: the model and its fallbacks.
   *
   * @category models
   */
  export type On = Extract<ModelStatus, { readonly kind: "On" }>
  /**
   * AI is off, and why.
   *
   * @category models
   */
  export type Off = Extract<ModelStatus, { readonly kind: "Off" }>
  /**
   * The credential-free status a caller may display.
   *
   * @see {@link ModelStatus} for the schema that distinguishes the cases `On.Encoded` and `Off.Encoded`
   * @category models
   */
  export type Encoded = On.Encoded | Off.Encoded
  /**
   * The enabled case of the status exposed to callers.
   *
   * @category models
   */
  export namespace On {
    /**
     * The primary and fallback model choices surfaced in an enabled status.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "On"
      readonly model: ModelId.Encoded
      readonly fallbackModels: ReadonlyArray<ModelId.Encoded>
    }
  }
  /**
   * The disabled case of the status exposed to callers.
   *
   * @category models
   */
  export namespace Off {
    /**
     * The configured model and reason for the disabled status.
     *
     * @category models
     */
    export interface Encoded {
      readonly kind: "Off"
      readonly why: OffReason.Encoded
      readonly model: ModelId.Encoded
    }
  }
}

/**
 * The status an access shows: the same, without the key.
 *
 * @category converting
 */
export const modelStatusOf = (access: ModelAccess): ModelStatus =>
  ModelAccess.match(access, {
    On: ({ model, fallbackModels }): ModelStatus => StatusOn.make({ model, fallbackModels }),
    Off: ({ why, model }): ModelStatus => StatusOff.make({ why, model })
  })

/**
 * noKey, off, refused, busy, badAnswer or down
 *
 * **Details**
 *
 * The six ways a model call can fail that a product can word: no key, AI turned off, refused (the key or its credit),
 * busy (rate-limited), a bad answer (one that did not fit), and down (anything else).
 *
 * @see {@link ModelTrouble.Encoded} for the input alternatives including `"NoKey"` and `"Off"`
 * @category models
 */
export const ModelTrouble = LiteralKit(["NoKey", "Off", "Refused", "Busy", "BadAnswer", "Down"]).pipe(
  $I.annotate("ModelTrouble", { description: "noKey, off, refused, busy, badAnswer or down" })
)

export type ModelTrouble = typeof ModelTrouble.Type

export declare namespace ModelTrouble {
  /**
   * The supported failure kinds a caller can put into its own words.
   *
   * @see {@link ModelTrouble} for the schema that distinguishes the cases including `"NoKey"` and `"Off"`
   * @category models
   */
  export type Encoded = "NoKey" | "Off" | "Refused" | "Busy" | "BadAnswer" | "Down"
}

/**
 * A model failure as its kind, and whether to ask again
 *
 * **Details**
 *
 * A model failure as its kind, and whether asking again could help: the fields `ModelUnavailable` carries.
 *
 * @see {@link Trouble.Encoded} for the `trouble` and `retryable` fields
 * @category models
 */
export class Trouble extends S.Opaque<Trouble, { readonly brand: unique symbol }>()(
  S.Struct({
    trouble: ModelTrouble.pipe(S.annotateKey({ description: "Which of the six troubles it is" })),
    retryable: S.Boolean.pipe(
      S.annotateKey({ description: "True when trying again later may work (busy, down, too slow)" })
    )
  }).pipe($I.annotate("Trouble", { description: "A model failure as its kind, and whether to ask again" }))
) {}

export declare namespace Trouble {
  /**
   * The classified failure and its retry eligibility.
   *
   * @see {@link Trouble} for the schema that checks the `trouble` and `retryable` fields
   * @category models
   */
  export interface Encoded {
    readonly trouble: ModelTrouble.Encoded
    readonly retryable: boolean
  }
}

const troubleForReason = Match.type<AiError.AiError["reason"]>().pipe(
  Match.tag("AuthenticationError", "QuotaExhaustedError", (): Trouble =>
    Trouble.make({ trouble: "Refused", retryable: false })
  ),
  Match.tag("RateLimitError", (): Trouble => Trouble.make({ trouble: "Busy", retryable: true })),
  Match.tag(
    "StructuredOutputError",
    "InvalidOutputError",
    "InvalidResponseError",
    "UnsupportedSchemaError",
    (): Trouble => Trouble.make({ trouble: "BadAnswer", retryable: false })
  ),
  Match.tag("UnknownError", (reason): Trouble =>
    reason.http?.response?.status === 402
      ? Trouble.make({ trouble: "Refused", retryable: false })
      : Trouble.make({ trouble: "Down", retryable: false })
  ),
  Match.tag("InternalProviderError", (): Trouble => Trouble.make({ trouble: "Down", retryable: true })),
  Match.tag("NetworkError", (reason): Trouble =>
    Trouble.make({ trouble: "Down", retryable: reason.reason === "TransportError" })
  ),
  Match.orElse((): Trouble => Trouble.make({ trouble: "Down", retryable: false }))
)

/**
 * What one failed call means: which trouble it is, and whether trying again later may help. OpenRouter answers an
 * empty credit with HTTP 402, which reaches here as an `UnknownError` carrying that status.
 *
 * @category converting
 */
export const troubleOf = (error: AiError.AiError): Trouble => troubleForReason(error.reason)

/**
 * A failure transient enough to try again: a rate limit, a provider error, or a broken connection. A bad answer is
 * not: `AiError.isRetryable` says it is, and it is deliberately not used. Read from `troubleOf`, so the retry and the
 * words say the same of every failure.
 *
 * @category predicates
 */
export const isTransient = (error: AiError.AiError): boolean => troubleOf(error).retryable

/**
 * One structured question to a model
 *
 * **Details**
 *
 * One structured question: its name (the object the model is asked for), an optional system message, the prompt, and
 * an optional cap on the answer's length.
 *
 * @see {@link ModelPrompt.Encoded} for fields such as `name` and `system`
 * @category models
 */
export class ModelPrompt extends S.Opaque<ModelPrompt, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.check(S.isPattern(/^[A-Za-z][A-Za-z0-9_]{0,63}$/)).pipe(
      S.annotateKey({ description: "The name of the object the model is asked for" })
    ),
    system: S.String.check(S.isMinLength(1), S.isMaxLength(100_000)).pipe(
      S.annotateKey({ description: "The system message, when there is one" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    prompt: S.String.check(S.isMinLength(1), S.isMaxLength(100_000)).pipe(
      S.annotateKey({ description: "What the model is asked" })
    ),
    maxOutputTokens: S.Int.check(S.isBetween({ minimum: 1, maximum: 32_000 })).pipe(
      S.annotateKey({ description: "The most tokens the answer may take, when capped" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("ModelPrompt", { description: "One structured question to a model" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
}

export declare namespace ModelPrompt {
  /**
   * The named prompt and per-call settings passed to the driver.
   *
   * @see {@link ModelPrompt} for the schema that checks fields such as `name` and `system`
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly system?: string
    readonly prompt: string
    readonly maxOutputTokens?: number
  }
}

const reportedTokenCount = (annotations: S.Annotations.Key<number | null | undefined>) =>
  S.NullishOr(S.Natural).pipe(
    S.annotateKey(annotations),
    S.optionalKey,
    S.decodeTo(S.Natural, {
      decode: SchemaGetter.transformOptional((input: O.Option<number | null | undefined>) =>
        input.pipe(
          O.flatMap(O.fromNullishOr),
          O.orElseSome(() => 0)
        )
      ),
      encode: SchemaGetter.passthroughSubtype<number | null | undefined, number>()
    })
  )

/**
 * A provider token total, zero when not reported
 *
 * **Details**
 *
 * A provider's absent or NULL token total retains the driver's existing zero fallback.
 *
 * @see {@link ReportedTokenCount.Encoded} for the input alternatives including `number` and `null`
 * @category models
 */
export const ReportedTokenCount = reportedTokenCount({}).pipe(
  $I.annotate("ReportedTokenCount", { description: "A provider token total, zero when not reported" })
)

export type ReportedTokenCount = typeof ReportedTokenCount.Type

export declare namespace ReportedTokenCount {
  /**
   * A token total as reported by the provider.
   *
   * @see {@link ReportedTokenCount} for the schema that turns an absent or null total into zero
   * @category models
   */
  export type Encoded = number | null | undefined
}

/**
 * A provider's input and output token totals
 *
 * **Details**
 *
 * The two token totals reported by a provider, decoded together at the response boundary.
 *
 * @see {@link ReportedTokenTotals.Encoded} for the `inputTokens` and `outputTokens` fields
 * @category models
 */
export class ReportedTokenTotals extends S.Opaque<ReportedTokenTotals, { readonly brand: unique symbol }>()(
  S.Struct({
    inputTokens: reportedTokenCount({ description: "Tokens sent, zero when not reported" }),
    outputTokens: reportedTokenCount({ description: "Tokens answered, zero when not reported" })
  }).pipe($I.annotate("ReportedTokenTotals", { description: "A provider's input and output token totals" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace ReportedTokenTotals {
  /**
   * The input and output counts returned by the provider when it includes them.
   *
   * @see {@link ReportedTokenTotals} for the schema that checks the `inputTokens` and `outputTokens` fields
   * @category models
   */
  export interface Encoded {
    readonly inputTokens?: ReportedTokenCount.Encoded
    readonly outputTokens?: ReportedTokenCount.Encoded
  }
}

/**
 * What a model call used
 *
 * **Details**
 *
 * What a call used: tokens in and out, and what it cost in millionths of a dollar when the provider said.
 *
 * @see {@link ModelUsage.Encoded} for fields such as `inputTokens` and `outputTokens`
 * @category models
 */
export class ModelUsage extends S.Opaque<ModelUsage, { readonly brand: unique symbol }>()(
  S.Struct({
    inputTokens: S.Natural.pipe(S.annotateKey({ description: "Tokens sent" })),
    outputTokens: S.Natural.pipe(S.annotateKey({ description: "Tokens answered" })),
    costMicroUsd: S.Natural.pipe(
      S.annotateKey({ description: "The cost in millionths of a dollar, when the provider reported it" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("ModelUsage", { description: "What a model call used" }))
) {}

export declare namespace ModelUsage {
  /**
   * The measured input and output tokens and the cost when available.
   *
   * @see {@link ModelUsage} for the schema that checks fields such as `inputTokens` and `outputTokens`
   * @category models
   */
  export interface Encoded {
    readonly inputTokens: number
    readonly outputTokens: number
    readonly costMicroUsd?: number
  }
}

/**
 * Which model answered, and what the call used
 *
 * **Details**
 *
 * Which model answered, whether it was a fallback, and what the call used.
 *
 * @see {@link ModelAnswered.Encoded} for fields such as `model` and `fallback`
 * @see {@link ModelUsage} for the usage measured for the call
 * @category models
 */
export class ModelAnswered extends S.Opaque<ModelAnswered, { readonly brand: unique symbol }>()(
  S.Struct({
    model: ModelName.pipe(S.annotateKey({ description: "The model that answered, as the provider reported it" })),
    fallback: S.Boolean.pipe(S.annotateKey({ description: "True when a fallback model answered" })),
    usage: S.toEncoded(ModelUsage).pipe(S.annotateKey({ description: "What the call used" }), S.decodeTo(ModelUsage))
  }).pipe($I.annotate("ModelAnswered", { description: "Which model answered, and what the call used" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

export declare namespace ModelAnswered {
  /**
   * Which model answered, whether it was a fallback, and the measured usage.
   *
   * @see {@link ModelAnswered} for the schema that checks fields such as `model` and `fallback`
   * @see {@link ModelUsage.Encoded} for the usage fields supplied with an answer
   * @category models
   */
  export interface Encoded {
    readonly model: ModelName.Encoded
    readonly fallback: boolean
    readonly usage: ModelUsage.Encoded
  }
}

/**
 * A schema a model can answer with: an object on the wire, decoded with no services.
 *
 * @category models
 */
export type AnswerSchema = S.Codec<unknown, Record<string, unknown>, never, never>

/**
 * A structured answer and who gave it.
 *
 * @category models
 */
export type ModelAnswer<A> = { readonly value: A; readonly answered: ModelAnswered }
