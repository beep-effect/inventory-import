/**
 * Typed boundary errors for the LangExtract capability.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * Sanitized failure reasons exposed by the LangExtract capability boundary.
 *
 * **Example** (Check the parse-failed reason)
 *
 * ```ts
 * import { LangExtractErrorReason } from "@beep/langextract/Extraction/Extraction"
 *
 * LangExtractErrorReason.is.ModelOutputParseFailed("ModelOutputParseFailed") // => true
 * ```
 *
 * @see {@link LangExtractErrorReason.Encoded} for the input alternatives including `"RemotePolicyDenied"` and `"SourceTextMismatch"`
 * @category models
 */
export const LangExtractErrorReason = LiteralKit([
  "RemotePolicyDenied",
  "SourceTextMismatch",
  "ModelGenerationFailed",
  "ModelGenerationTimeout",
  "PromptEncodingFailed",
  "ModelOutputParseFailed",
  "ModelOutputSchemaInvalid"
]).pipe(
  $I.annotate("LangExtractErrorReason", {
    description: "Sanitized failure reasons exposed by the LangExtract capability boundary."
  })
)

export type LangExtractErrorReason = typeof LangExtractErrorReason.Type

export declare namespace LangExtractErrorReason {
  /**
   * Encoded representation of {@link LangExtractErrorReason}.
   *
   * @see {@link LangExtractErrorReason} for the schema that distinguishes the cases including `"RemotePolicyDenied"` and `"SourceTextMismatch"`
   * @category models
   */
  export type Encoded =
    | "RemotePolicyDenied"
    | "SourceTextMismatch"
    | "ModelGenerationFailed"
    | "ModelGenerationTimeout"
    | "PromptEncodingFailed"
    | "ModelOutputParseFailed"
    | "ModelOutputSchemaInvalid"
}

interface FromReasonOptions {
  readonly details?: R.ReadonlyRecord<string, string>
  readonly message: string
}

/**
 * Sanitized error emitted by provider-neutral LangExtract operations.
 *
 * **Example** (Create error from reason)
 *
 * ```ts
 * import { LangExtractError } from "@beep/langextract/Extraction/Extraction"
 *
 * const error = LangExtractError.fromReason("ModelOutputParseFailed", { message: "Could not parse output." })
 * error.reason // => "ModelOutputParseFailed"
 * ```
 *
 * @see {@link LangExtractError.Encoded} for fields such as `_tag` and `details`
 * @category errors
 */
export class LangExtractError extends S.TaggedError<LangExtractError, { readonly brand: unique symbol }>(
  $I.id("LangExtractError")
)(
  "LangExtractError",
  {
    details: S.Record(S.String, S.String).pipe(
      S.annotateKey({ description: "Sanitized key-value context for the failure, when there is any." }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    message: S.String,
    reason: LangExtractErrorReason
  },
  { description: "Sanitized error emitted by provider-neutral LangExtract operations." }
) {
  /**
   * Create a sanitized LangExtract error from a reason and message.
   *
   * @category constructors
   */
  static readonly fromReason: {
    /**
     * Data-last: the message and details first, giving a function over the reason.
     *
     * **Example** (Make an error in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { LangExtractError } from "@beep/langextract/Extraction/Extraction"
     *
     * pipe("ModelGenerationTimeout", LangExtractError.fromReason({ message: "Timed out." })).message // => "Timed out."
     * ```
     */
    (options: FromReasonOptions): (reason: LangExtractErrorReason) => LangExtractError
    /**
     * Data-first: the reason and the message in one call.
     *
     * **Example** (Make an error directly)
     *
     * ```ts
     * import { LangExtractError } from "@beep/langextract/Extraction/Extraction"
     *
     * LangExtractError.fromReason("PromptEncodingFailed", { message: "Bad prompt." }).reason // => "PromptEncodingFailed"
     * ```
     */
    (reason: LangExtractErrorReason, options: FromReasonOptions): LangExtractError
  } = dual(2, (reason: LangExtractErrorReason, options: FromReasonOptions): LangExtractError =>
    LangExtractError.make({
      reason,
      message: options.message,
      details: O.fromUndefinedOr(options.details)
    })
  )
}

export declare namespace LangExtractError {
  /**
   * Encoded representation of {@link LangExtractError}.
   *
   * @see {@link LangExtractError} for the schema that checks fields such as `_tag` and `details`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "LangExtractError"
    readonly details?: { readonly [key: string]: string }
    readonly message: string
    readonly reason: LangExtractErrorReason.Encoded
  }
}

/**
 * A broken invariant of the extraction pipeline: a value this package made itself did not encode, mint or verify.
 *
 * **Details**
 *
 * Raised only as a defect, where right code rules the failure out. `step` names what broke; it never carries source
 * text, a quote or a model's output.
 *
 * **Example** (Name a broken step)
 *
 * ```ts
 * import { ExtractionInvariant } from "@beep/langextract/Extraction/Extraction"
 *
 * ExtractionInvariant.make({ step: "annotation mint" }).step // => "annotation mint"
 * ```
 *
 * @see {@link ExtractionInvariant.Encoded} for the `_tag` and `step` fields
 * @category errors
 */
export class ExtractionInvariant extends S.TaggedError<ExtractionInvariant, { readonly brand: unique symbol }>(
  $I.id("ExtractionInvariant")
)(
  "ExtractionInvariant",
  { step: S.String },
  {
    description:
      "A broken invariant of the extraction pipeline: a value this package made itself did not encode, mint or verify."
  }
) {}

export declare namespace ExtractionInvariant {
  /**
   * Encoded representation of {@link ExtractionInvariant}.
   *
   * @see {@link ExtractionInvariant} for the schema that checks the `_tag` and `step` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "ExtractionInvariant"
    readonly step: string
  }
}
