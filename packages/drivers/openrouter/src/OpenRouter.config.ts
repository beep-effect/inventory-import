/**
 * What the driver is built from: the model settings (key, model, fallbacks, on or off) and the one retry policy.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Schedule from "effect/Schedule"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { withStatics } from "@beep/schema/SchemaUtils"

import { ModelId } from "./OpenRouter.schema.ts"
import { $I } from "./internal/identity.ts"

const enabledDefault = Effect.succeed(true)
const providerTextDefault = Effect.succeed(false)
const fallbackModelsDefault = Effect.succeed<ReadonlyArray<ModelId>>([])

/** A key's text: at least one character that is not a space. */
const KeyText = S.String.check(S.isPattern(/\S/)).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

/** Whether a given key holds a key: one that is blank holds none. */
const holdsKey = (key: Redacted.Redacted<string>): boolean => key.pipe(Redacted.value, KeyText.is)

/**
 * The model settings: key, model, fallbacks, on or off
 *
 * **Details**
 *
 * The model settings, as the host reads them. AI is on only when `enabled` is true and a key is set; a blank key is
 * no key.
 *
 * @see {@link OpenRouterSettings.Encoded} for fields such as `enabled` and `model`
 * @category models
 */
export class OpenRouterSettings extends S.Opaque<OpenRouterSettings, { readonly brand: unique symbol }>()(
  S.Struct({
    enabled: S.Boolean.pipe(
      S.annotateKey({ description: "False turns AI off even with a key set" }),
      S.withConstructorDefault(enabledDefault),
      S.withDecodingDefaultTypeKey(enabledDefault)
    ),
    model: ModelId.pipe(S.annotateKey({ description: "The vendor/model id asked first" })),
    fallbackModels: S.Array(ModelId.pipe(S.annotateKey({ description: "One fallback vendor/model id" }))).pipe(
      S.check(S.isMaxLength(3)),
      S.annotateKey({ description: "Models OpenRouter tries, in order, inside one call when the first one fails" }),
      S.withConstructorDefault(fallbackModelsDefault),
      S.withDecodingDefaultTypeKey(fallbackModelsDefault)
    ),
    providerText: S.Boolean.pipe(
      S.annotateKey({
        description:
          "True logs the provider's own error text with a failed attempt (`ai.detail`). Development only: the text can quote a row of the person's file"
      }),
      S.withConstructorDefault(providerTextDefault),
      S.withDecodingDefaultTypeKey(providerTextDefault)
    ),
    apiKey: S.String.pipe(
      S.Redacted,
      S.optionalKey,
      // A blank key, as an unset one, decodes to none: AI is off, never a failed start.
      S.decodeTo(KeyText.pipe(S.Redacted, S.Option), {
        decode: SchemaGetter.transformOptional((given) => given.pipe(O.filter(holdsKey), O.some)),
        encode: SchemaGetter.transformOptional(O.flatten)
      }),
      S.annotateKey({ description: "The OpenRouter key. None, or only spaces: AI is off" }),
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe($I.annotate("OpenRouterSettings", { description: "The model settings: key, model, fallbacks, on or off" }))
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeOption = S.decodeOption(this)
}

export declare namespace OpenRouterSettings {
  /**
   * Environment-facing model configuration before the key and optional settings are decoded.
   *
   * @see {@link OpenRouterSettings} for the schema that checks fields such as `enabled` and `model`
   * @category models
   */
  export interface Encoded {
    readonly enabled?: boolean
    readonly model: ModelId.Encoded
    readonly fallbackModels?: ReadonlyArray<ModelId.Encoded>
    readonly providerText?: boolean
    readonly apiKey?: Redacted.Redacted<string>
  }
}

const attemptTimeoutDefault = Effect.succeed(Duration.seconds(15))
const retriesDefault = Effect.succeed(2)
const backoffDefault = Effect.succeed(Duration.millis(500))
const deadlineDefault = Effect.succeed(Duration.seconds(40))

/** A time a call is bounded by: finite, so a hung request always ends. Infinity would leave the caller waiting. */
const Bound = S.Duration.check(
  S.makeFilter(Duration.isFinite, {
    title: "A finite time",
    description: "A time that ends, so a call bounded by it always ends",
    expected: "a finite duration, not infinity"
  })
)

/**
 * The one retry policy for model calls
 *
 * **Details**
 *
 * The one retry policy for model calls: each attempt has a timeout, a transient failure (busy, provider down,
 * unreachable) is tried again up to `retries` more times with exponential, jittered backoff, and the whole call has a
 * deadline. A refused key or an answer that does not fit is never tried again.
 *
 * @see {@link ModelPolicy.Encoded} for fields such as `attemptTimeout` and `retries`
 * @category models
 */
export class ModelPolicy extends S.Opaque<ModelPolicy, { readonly brand: unique symbol }>()(
  S.Struct({
    attemptTimeout: Bound.pipe(
      S.annotateKey({ description: "How long one attempt may take" }),
      S.withConstructorDefault(attemptTimeoutDefault),
      S.withDecodingDefaultTypeKey(attemptTimeoutDefault)
    ),
    retries: S.Int.check(S.isBetween({ minimum: 0, maximum: 5 })).pipe(
      S.annotateKey({ description: "How many more times a transient failure is tried" }),
      S.withConstructorDefault(retriesDefault),
      S.withDecodingDefaultTypeKey(retriesDefault)
    ),
    backoff: S.Duration.pipe(
      S.annotateKey({ description: "The first wait before a retry; it doubles, with jitter" }),
      S.withConstructorDefault(backoffDefault),
      S.withDecodingDefaultTypeKey(backoffDefault)
    ),
    deadline: Bound.pipe(
      S.annotateKey({ description: "How long the whole call may take, retries included" }),
      S.withConstructorDefault(deadlineDefault),
      S.withDecodingDefaultTypeKey(deadlineDefault)
    )
  }).pipe($I.annotate("ModelPolicy", { description: "The one retry policy for model calls" }))
) {
  /** The policy with its usual values: 15 s per attempt, 2 retries from 500 ms, a 40 s deadline. */
  static readonly default: ModelPolicy = ModelPolicy.make({})

  /** The wait between attempts: exponential from `backoff`, jittered. */
  static readonly schedule = (policy: Pick<ModelPolicy, "backoff">) =>
    Schedule.exponential(policy.backoff).pipe(Schedule.jittered)

  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeResult = S.decodeResult(this)
}

export declare namespace ModelPolicy {
  /**
   * The attempt timeout, retry count, backoff and total deadline as configuration reads them.
   *
   * @see {@link ModelPolicy} for the schema that checks fields such as `attemptTimeout` and `retries`
   * @category models
   */
  export interface Encoded {
    readonly attemptTimeout?: Duration.Duration
    readonly retries?: number
    readonly backoff?: Duration.Duration
    readonly deadline?: Duration.Duration
  }
}
