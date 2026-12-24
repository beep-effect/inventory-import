/**
 * Canonical source-text failures.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { alwaysEquivalent } from "@beep/schema/SchemaUtils/toEquivalence"

import { $I } from "../internal/identity.ts"

/**
 * Fail-closed reasons emitted while resolving or paging canonical source text.
 *
 * **Example** (Check reason membership)
 *
 * ```ts
 * import { SourceTextResolverErrorReason } from "@beep/file-processing/SourceText/SourceText"
 *
 * SourceTextResolverErrorReason.is.SourceDigestMismatch("SourceDigestMismatch") // => true
 * ```
 *
 * @see {@link SourceTextResolverErrorReason.Encoded} for the input alternatives including `"ScopeUnavailable"` and `"LocatorInvalid"`
 * @category models
 */
export const SourceTextResolverErrorReason = LiteralKit([
  "ScopeUnavailable",
  "LocatorInvalid",
  "SourceUnavailable",
  "SourceDigestMismatch",
  "ExtractorUnavailable",
  "ExtractionFailed",
  "TextUnavailable",
  "TextDigestMismatch",
  "PageOutOfRange"
]).pipe(
  $I.annotate("SourceTextResolverErrorReason", {
    description: "Fail-closed reasons emitted while resolving or paging canonical source text."
  })
)

export type SourceTextResolverErrorReason = typeof SourceTextResolverErrorReason.Type

export declare namespace SourceTextResolverErrorReason {
  /**
   * Encoded representation of {@link SourceTextResolverErrorReason}.
   *
   * @see {@link SourceTextResolverErrorReason} for the schema that distinguishes the cases including `"ScopeUnavailable"` and `"LocatorInvalid"`
   * @category models
   */
  export type Encoded =
    | "ScopeUnavailable"
    | "LocatorInvalid"
    | "SourceUnavailable"
    | "SourceDigestMismatch"
    | "ExtractorUnavailable"
    | "ExtractionFailed"
    | "TextUnavailable"
    | "TextDigestMismatch"
    | "PageOutOfRange"
}

/**
 * Typed, fail-closed failure emitted by canonical source-text resolution or paging.
 *
 * **Example** (Create a source-unavailable error)
 *
 * ```ts
 * import { SourceTextResolverError } from "@beep/file-processing/SourceText/SourceText"
 *
 * const error = SourceTextResolverError.new("SourceUnavailable", { message: "The source file could not be read." })
 * error.reason // => "SourceUnavailable"
 * ```
 *
 * @see {@link SourceTextResolverError.Encoded} for fields such as `_tag` and `cause`
 * @category errors
 */
export class SourceTextResolverError extends S.TaggedError<SourceTextResolverError, { readonly brand: unique symbol }>(
  $I.id("SourceTextResolverError")
)(
  "SourceTextResolverError",
  {
    cause: S.OptionFromOptionalKey(S.Defect({ includeStack: true }).pipe(S.overrideToEquivalence(alwaysEquivalent))),
    message: S.NonEmptyString,
    reason: SourceTextResolverErrorReason
  },
  {
    description: "Typed, fail-closed failure emitted by canonical source-text resolution or paging."
  }
) {
  /**
   * Construct a source-text resolver failure from its reason, its message and an optional cause.
   *
   * **Example** (Create a page-out-of-range error)
   *
   * ```ts
   * import { SourceTextResolverError } from "@beep/file-processing/SourceText/SourceText"
   *
   * SourceTextResolverError.new("PageOutOfRange", { message: "Page 2 does not exist." })._tag
   * // => "SourceTextResolverError"
   * ```
   *
   * @category constructors
   */
  static readonly new: {
    /**
     * Data-last: fix the message and cause, then give the reason.
     *
     * **Example** (Fix the message first)
     *
     * ```ts
     * import { SourceTextResolverError } from "@beep/file-processing/SourceText/SourceText"
     *
     * const unreadable = SourceTextResolverError.new({ message: "The text could not be read." })
     * unreadable("TextUnavailable").reason // => "TextUnavailable"
     * ```
     */
    (options: {
      readonly message: string
      readonly cause?: unknown
    }): (reason: SourceTextResolverErrorReason) => SourceTextResolverError
    /**
     * Data-first: the reason, then the message and cause.
     *
     * **Example** (Keep the underlying cause)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import { SourceTextResolverError } from "@beep/file-processing/SourceText/SourceText"
     *
     * const error = SourceTextResolverError.new("ExtractionFailed", {
     *   message: "The extractor stopped.",
     *   cause: "driver exited"
     * })
     * O.isSome(error.cause) // => true
     * ```
     */
    (
      reason: SourceTextResolverErrorReason,
      options: { readonly message: string; readonly cause?: unknown }
    ): SourceTextResolverError
  } = dual(
    2,
    (
      reason: SourceTextResolverErrorReason,
      options: { readonly message: string; readonly cause?: unknown }
    ): SourceTextResolverError =>
      SourceTextResolverError.make({
        cause: O.fromUndefinedOr(options.cause),
        message: options.message,
        reason
      })
  )
}

export declare namespace SourceTextResolverError {
  /**
   * Encoded representation of {@link SourceTextResolverError}.
   *
   * @see {@link SourceTextResolverError} for the schema that checks fields such as `_tag` and `cause`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "SourceTextResolverError"
    readonly cause?: S.Json
    readonly message: string
    readonly reason: SourceTextResolverErrorReason.Encoded
  }
}
