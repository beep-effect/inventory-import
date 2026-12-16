/**
 * Typed technical errors for the JavaScript document text driver boundary.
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
 * Redacted technical error reasons emitted by the JS-native document text driver.
 *
 * **Example** (Check a reason)
 *
 * ```ts
 * import { DocTextErrorReason } from "@beep/doc-text/DocTextError"
 *
 * DocTextErrorReason.is.EmptyTextLayer("EmptyTextLayer") // => true
 * DocTextErrorReason.is.InputLimit("Extraction") // => false
 * ```
 *
 * @see {@link DocTextErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const DocTextErrorReason = LiteralKit([
  "EmptyTextLayer",
  "Extraction",
  "InputLimit",
  "SourceBytesUnavailable"
]).pipe(
  $I.annotate("DocTextErrorReason", {
    description: "Redacted technical error reasons emitted by the JS-native document text driver."
  })
)

export type DocTextErrorReason = typeof DocTextErrorReason.Type

export declare namespace DocTextErrorReason {
  /**
   * Encoded representation of {@link DocTextErrorReason}.
   *
   * @see {@link DocTextErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "EmptyTextLayer" | "Extraction" | "InputLimit" | "SourceBytesUnavailable"
}

/**
 * Options for configuring DocTextError instances.
 *
 * **Example** (Make options with a cause)
 *
 * ```ts
 * import { DocTextErrorOptions } from "@beep/doc-text/DocTextError"
 *
 * DocTextErrorOptions.make({ cause: "duplicate zip entry" }).cause // => "duplicate zip entry"
 * ```
 *
 * @see {@link DocTextErrorOptions.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class DocTextErrorOptions extends S.Opaque<DocTextErrorOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    cause: S.optionalKey(S.String).annotateKey({
      description: "Sanitized technical cause string when one is safe to retain."
    })
  }).pipe(
    $I.annotate("DocTextErrorOptions", {
      description: "Options for configuring DocTextError instances."
    })
  )
) {}

export declare namespace DocTextErrorOptions {
  /**
   * Encoded representation of {@link DocTextErrorOptions}.
   *
   * @see {@link DocTextErrorOptions} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly cause?: string
  }
}

/**
 * Redacted technical failure raised inside the JS-native document text driver boundary.
 *
 * **Details**
 *
 * The cause is absent unless a sanitized value was available; the error never carries document text or a library's
 * own message.
 *
 * @see {@link DocTextError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class DocTextError extends S.TaggedError<DocTextError, { readonly brand: unique symbol }>($I.id("DocTextError"))(
  "DocTextError",
  {
    cause: S.OptionFromOptionalKey(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({
        description: "Sanitized technical cause string when one is safe to retain."
      })
    ),
    reason: DocTextErrorReason.annotateKey({
      description: "Redacted technical error reason."
    })
  },
  {
    description: "Redacted technical failure raised inside the JS-native document text driver boundary."
  }
) {
  /**
   * Whether two document text errors carry the same declared fields.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(DocTextError)

  /**
   * Decode an unknown value into a document text error.
   *
   * @category converting
   */
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(DocTextError)

  /**
   * Encode a document text error into its encoded wire shape.
   *
   * @category converting
   */
  static readonly encodeEffect = S.encodeEffect(DocTextError)

  /**
   * Create a document text error from a reason and its sanitized context.
   *
   * @category constructors
   */
  static readonly fromReason: {
    /**
     * Data-last. Fix the sanitized context, then name the reason.
     *
     * **Example** (Reuse one context for an extraction failure)
     *
     * ```ts
     * import { DocTextError, DocTextErrorOptions } from "@beep/doc-text/DocTextError"
     *
     * const withCause = DocTextError.fromReason(DocTextErrorOptions.make({ cause: "unreadable zip" }))
     * withCause("Extraction").reason // => "Extraction"
     * ```
     */
    (options: DocTextErrorOptions): (reason: DocTextErrorReason) => DocTextError
    /**
     * Data-first. The reason, then the sanitized context.
     *
     * **Example** (Make an input-limit error)
     *
     * ```ts
     * import { DocTextError, DocTextErrorOptions } from "@beep/doc-text/DocTextError"
     *
     * DocTextError.fromReason("InputLimit", DocTextErrorOptions.make({})).reason // => "InputLimit"
     * ```
     */
    (reason: DocTextErrorReason, options: DocTextErrorOptions): DocTextError
  } = dual(2, (reason: DocTextErrorReason, options: DocTextErrorOptions): DocTextError =>
    DocTextError.make({
      cause: O.fromUndefinedOr(options.cause),
      reason
    })
  )
}

export declare namespace DocTextError {
  /**
   * Encoded representation of {@link DocTextError}.
   *
   * @see {@link DocTextError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "DocTextError"
    readonly cause?: string
    readonly reason: DocTextErrorReason.Encoded
  }
}

/**
 * Create a document text error with a typed reason and its sanitized context.
 *
 * @category constructors
 */
export const makeDocTextError: {
  /**
   * Data-last. Fix the sanitized context, then name the reason.
   *
   * **Example** (Name the reason last)
   *
   * ```ts
   * import { DocTextErrorOptions, makeDocTextError } from "@beep/doc-text/DocTextError"
   *
   * makeDocTextError(DocTextErrorOptions.make({}))("EmptyTextLayer").reason // => "EmptyTextLayer"
   * ```
   */
  (options: DocTextErrorOptions): (reason: DocTextErrorReason) => DocTextError
  /**
   * Data-first. The reason, then the sanitized context.
   *
   * **Example** (Make a missing-bytes error)
   *
   * ```ts
   * import { DocTextErrorOptions, makeDocTextError } from "@beep/doc-text/DocTextError"
   *
   * makeDocTextError("SourceBytesUnavailable", DocTextErrorOptions.make({})).reason // => "SourceBytesUnavailable"
   * ```
   */
  (reason: DocTextErrorReason, options: DocTextErrorOptions): DocTextError
} = DocTextError.fromReason
