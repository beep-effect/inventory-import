/**
 * Typed fail-closed errors for strict locator-to-raw-source mapping.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Fail-closed reasons emitted by strict locator-to-raw-source mapping.
 *
 * **Example** (Check error reason membership)
 *
 * ```ts
 * import { VerifiedSpanErrorReason } from "@beep/langextract/VerifiedSpan/VerifiedSpan"
 *
 * VerifiedSpanErrorReason.is.Ambiguous("Ambiguous") // => true
 * ```
 *
 * @see {@link VerifiedSpanErrorReason.Encoded} for the input alternatives including `"AbsentText"` and `"Ambiguous"`
 * @category models
 */
export const VerifiedSpanErrorReason = LiteralKit([
  "AbsentText",
  "Ambiguous",
  "LimitExceeded",
  "MalformedSource",
  "NotFound",
  "NormalizationVersionMismatch",
  "InvalidHistory"
]).pipe(
  $I.annotate("VerifiedSpanErrorReason", {
    description: "Fail-closed reasons emitted by strict locator-to-raw-source mapping."
  })
)

export type VerifiedSpanErrorReason = typeof VerifiedSpanErrorReason.Type

export declare namespace VerifiedSpanErrorReason {
  /**
   * Encoded representation of {@link VerifiedSpanErrorReason}.
   *
   * @see {@link VerifiedSpanErrorReason} for the schema that distinguishes the cases including `"AbsentText"` and `"Ambiguous"`
   * @category models
   */
  export type Encoded =
    | "AbsentText"
    | "Ambiguous"
    | "LimitExceeded"
    | "MalformedSource"
    | "NotFound"
    | "NormalizationVersionMismatch"
    | "InvalidHistory"
}

/**
 * Sanitized failure from bounded strict source-text reconstruction or locator mapping.
 *
 * **Example** (Create error from reason)
 *
 * ```ts
 * import { VerifiedSpanError } from "@beep/langextract/VerifiedSpan/VerifiedSpan"
 *
 * VerifiedSpanError.fromReason("Ambiguous").reason // => "Ambiguous"
 * ```
 *
 * @see {@link VerifiedSpanError.Encoded} for fields such as `_tag` and `candidateIndex`
 * @category errors
 */
export class VerifiedSpanError extends S.TaggedError<VerifiedSpanError, { readonly brand: unique symbol }>(
  $I.id("VerifiedSpanError")
)(
  "VerifiedSpanError",
  {
    candidateIndex: S.Natural.pipe(
      S.annotateKey({ description: "The index of the candidate that failed, when one did." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    message: S.String,
    reason: VerifiedSpanErrorReason
  },
  { description: "Sanitized failure from bounded strict source-text reconstruction or locator mapping." }
) {
  /**
   * Constructs a failure without retaining raw source or locator text.
   *
   * @category constructors
   */
  static readonly fromReason = (reason: VerifiedSpanErrorReason): VerifiedSpanError =>
    VerifiedSpanError.make({
      message: `Verified span rejected: ${reason}.`,
      reason
    })
}

export declare namespace VerifiedSpanError {
  /**
   * Encoded representation of {@link VerifiedSpanError}.
   *
   * @see {@link VerifiedSpanError} for the schema that checks fields such as `_tag` and `candidateIndex`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "VerifiedSpanError"
    readonly candidateIndex?: number
    readonly message: string
    readonly reason: VerifiedSpanErrorReason.Encoded
  }
}
