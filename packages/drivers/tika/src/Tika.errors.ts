/**
 * Typed technical errors for the Tika driver boundary.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * Redacted technical error reasons emitted by the Tika driver.
 *
 * **Example** (Check a reason)
 *
 * ```ts
 * import { TikaErrorReason } from "@beep/tika/TikaError"
 *
 * TikaErrorReason.is.Transport("Transport") // => true
 * TikaErrorReason.is.Timeout("Config") // => false
 * ```
 *
 * @see {@link TikaErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const TikaErrorReason = LiteralKit([
  "Config",
  "EngineUnavailable",
  "OutputBudget",
  "ResponseDecoding",
  "ResponseStatus",
  "Timeout",
  "Transport"
]).pipe(
  $I.annotate("TikaErrorReason", {
    description: "Redacted technical error reasons emitted by the Tika driver."
  })
)

export type TikaErrorReason = typeof TikaErrorReason.Type

export declare namespace TikaErrorReason {
  /**
   * Encoded representation of {@link TikaErrorReason}.
   *
   * @see {@link TikaErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "Config"
    | "EngineUnavailable"
    | "OutputBudget"
    | "ResponseDecoding"
    | "ResponseStatus"
    | "Timeout"
    | "Transport"
}

/**
 * Options for configuring TikaError instances.
 *
 * **Example** (Make options with a status code)
 *
 * ```ts
 * import * as S from "effect/Schema"
 *
 * import { TikaErrorOptions } from "@beep/tika/TikaError"
 *
 * TikaErrorOptions.make({ statusCode: S.Natural.make(415) }).statusCode // => 415
 * ```
 *
 * @see {@link TikaErrorOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class TikaErrorOptions extends S.Opaque<TikaErrorOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    cause: S.optionalKey(S.String).annotateKey({
      description: "Sanitized technical cause string when one is safe to retain."
    }),
    statusCode: S.optionalKey(S.Natural).annotateKey({
      description: "HTTP or process status code associated with the Tika failure when one was available."
    })
  }).pipe(
    $I.annotate("TikaErrorOptions", {
      description: "Options for configuring TikaError instances."
    })
  )
) {}

export declare namespace TikaErrorOptions {
  /**
   * Encoded representation of {@link TikaErrorOptions}.
   *
   * @see {@link TikaErrorOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly cause?: string
    readonly statusCode?: number
  }
}

/**
 * Redacted technical failure raised inside the Tika driver boundary.
 *
 * **Details**
 *
 * The cause and status code are each absent unless a sanitized value was available; the error never carries a raw
 * response body or process output.
 *
 * @see {@link TikaError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class TikaError extends S.TaggedError<TikaError, { readonly brand: unique symbol }>($I.id("TikaError"))(
  "TikaError",
  {
    cause: S.OptionFromOptionalKey(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({
        description: "Sanitized technical cause string when one is safe to retain."
      })
    ),
    reason: TikaErrorReason.annotateKey({
      description: "Redacted technical error reason."
    }),
    statusCode: S.OptionFromOptionalKey(S.Natural).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({
        description: "HTTP or process status code associated with the Tika failure when one was available."
      })
    )
  },
  {
    description: "Redacted technical failure raised inside the Tika driver boundary."
  }
) {
  /**
   * Whether two Tika errors carry the same declared fields.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(TikaError)

  /**
   * Decode an unknown value into a Tika error.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(TikaError)

  /**
   * Encode a Tika error into its encoded wire shape.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(TikaError)

  /**
   * Create a Tika technical error from a reason and its sanitized context.
   *
   * @category constructors
   */
  static readonly fromReason: {
    /**
     * Data-last. Fix the sanitized context, then name the reason.
     *
     * **Example** (Reuse one context for a transport failure)
     *
     * ```ts
     * import { TikaError, TikaErrorOptions } from "@beep/tika/TikaError"
     *
     * const withCause = TikaError.fromReason(TikaErrorOptions.make({ cause: "connection refused" }))
     * withCause("Transport").reason // => "Transport"
     * ```
     */
    (options: TikaErrorOptions): (reason: TikaErrorReason) => TikaError
    /**
     * Data-first. The reason, then the sanitized context.
     *
     * **Example** (Make a timeout error)
     *
     * ```ts
     * import { TikaError, TikaErrorOptions } from "@beep/tika/TikaError"
     *
     * TikaError.fromReason("Timeout", TikaErrorOptions.make({})).reason // => "Timeout"
     * ```
     */
    (reason: TikaErrorReason, options: TikaErrorOptions): TikaError
  } = dual(2, (reason: TikaErrorReason, options: TikaErrorOptions): TikaError =>
    TikaError.make({
      cause: O.fromUndefinedOr(options.cause),
      reason,
      statusCode: O.fromUndefinedOr(options.statusCode)
    })
  )
}

export declare namespace TikaError {
  /**
   * Encoded representation of {@link TikaError}.
   *
   * @see {@link TikaError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "TikaError"
    readonly cause?: string
    readonly reason: TikaErrorReason.Encoded
    readonly statusCode?: number
  }
}

/**
 * Create a Tika technical error with a typed reason and its sanitized context.
 *
 * @category constructors
 */
export const makeTikaError: {
  /**
   * Data-last. Fix the sanitized context, then name the reason.
   *
   * **Example** (Name the reason last)
   *
   * ```ts
   * import { makeTikaError, TikaErrorOptions } from "@beep/tika/TikaError"
   *
   * makeTikaError(TikaErrorOptions.make({ cause: "connection refused" }))("Transport").reason // => "Transport"
   * ```
   */
  (options: TikaErrorOptions): (reason: TikaErrorReason) => TikaError
  /**
   * Data-first. The reason, then the sanitized context.
   *
   * **Example** (Make an unavailable-engine error)
   *
   * ```ts
   * import { makeTikaError, TikaErrorOptions } from "@beep/tika/TikaError"
   *
   * makeTikaError("EngineUnavailable", TikaErrorOptions.make({})).reason // => "EngineUnavailable"
   * ```
   */
  (reason: TikaErrorReason, options: TikaErrorOptions): TikaError
} = TikaError.fromReason
