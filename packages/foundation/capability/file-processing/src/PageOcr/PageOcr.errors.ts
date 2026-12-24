/**
 * Page OCR failures.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { PosInt } from "@beep/schema/PosInt"

import { ArtifactId, OperationId } from "../Artifact/Artifact.schema.ts"
import { $I } from "../internal/identity.ts"

/**
 * Failure reasons for one page OCR request, free of driver and device detail.
 *
 * **Details**
 *
 * The reasons hide process, HTTP and device detail. `EngineNotFound` means no configured engine has the requested id;
 * `EngineUnavailable` means the engine exists but cannot serve now (server down, device busy or absent).
 *
 * **Example** (Check the timeout reason)
 *
 * ```ts
 * import { PageOcrErrorReason } from "@beep/file-processing/PageOcr/PageOcr"
 *
 * PageOcrErrorReason.is.RecognitionTimedOut("RecognitionTimedOut") // => true
 * ```
 *
 * @see {@link PageOcrErrorReason.Encoded} for the input alternatives including `"EngineNotFound"` and `"EngineUnavailable"`
 * @category models
 */
export const PageOcrErrorReason = LiteralKit([
  "EngineNotFound",
  "EngineUnavailable",
  "ImageRejected",
  "RecognitionFailed",
  "RecognitionTimedOut",
  "OutputLimitExceeded"
]).pipe(
  $I.annotate("PageOcrErrorReason", {
    description: "Failure reasons for one page OCR request, free of driver and device detail."
  })
)

export type PageOcrErrorReason = typeof PageOcrErrorReason.Type

export declare namespace PageOcrErrorReason {
  /**
   * Encoded representation of {@link PageOcrErrorReason}.
   *
   * @see {@link PageOcrErrorReason} for the schema that distinguishes the cases including `"EngineNotFound"` and `"EngineUnavailable"`
   * @category models
   */
  export type Encoded =
    | "EngineNotFound"
    | "EngineUnavailable"
    | "ImageRejected"
    | "RecognitionFailed"
    | "RecognitionTimedOut"
    | "OutputLimitExceeded"
}

/**
 * Sanitized failure of one page OCR request exposed at the capability boundary.
 *
 * **Example** (Report an unavailable engine)
 *
 * ```ts
 * import { PageOcrError } from "@beep/file-processing/PageOcr/PageOcr"
 *
 * const error = PageOcrError.fromReason("EngineUnavailable", {
 *   engineId: "llama-server/example-ocr",
 *   message: "The OCR server did not answer."
 * })
 * error.reason // => "EngineUnavailable"
 * ```
 *
 * @see {@link PageOcrError.Encoded} for fields such as `_tag` and `engineId`
 * @category errors
 */
export class PageOcrError extends S.TaggedError<PageOcrError, { readonly brand: unique symbol }>($I.id("PageOcrError"))(
  "PageOcrError",
  {
    engineId: S.optionalKey(S.NonEmptyString),
    message: S.String,
    operationId: S.optionalKey(OperationId),
    pageNumber: S.optionalKey(PosInt),
    reason: PageOcrErrorReason,
    sourceArtifactId: S.optionalKey(ArtifactId)
  },
  {
    description: "Sanitized failure of one page OCR request exposed at the capability boundary."
  }
) {
  /**
   * Builds an error from its reason and the remaining fields.
   *
   * **Example** (Build an error from its reason)
   *
   * ```ts
   * import { PageOcrError } from "@beep/file-processing/PageOcr/PageOcr"
   *
   * PageOcrError.fromReason("ImageRejected", { message: "The page image is empty." }).message
   * // => "The page image is empty."
   * ```
   *
   * @category constructors
   */
  static readonly fromReason: {
    /**
     * Data-last: fix the remaining fields, then give the reason.
     *
     * **Example** (Fix the message first)
     *
     * ```ts
     * import { PageOcrError } from "@beep/file-processing/PageOcr/PageOcr"
     *
     * const failed = PageOcrError.fromReason({ message: "The engine stopped." })
     * failed("RecognitionFailed").reason // => "RecognitionFailed"
     * ```
     */
    (options: Omit<(typeof PageOcrError)["~type.make.in"], "reason">): (reason: PageOcrErrorReason) => PageOcrError
    /**
     * Data-first: the reason and the remaining fields.
     *
     * **Example** (Report a missing engine)
     *
     * ```ts
     * import { PageOcrError } from "@beep/file-processing/PageOcr/PageOcr"
     *
     * PageOcrError.fromReason("EngineNotFound", { message: "No engine." }).reason // => "EngineNotFound"
     * ```
     */
    (reason: PageOcrErrorReason, options: Omit<(typeof PageOcrError)["~type.make.in"], "reason">): PageOcrError
  } = dual(
    2,
    (reason: PageOcrErrorReason, options: Omit<(typeof PageOcrError)["~type.make.in"], "reason">): PageOcrError =>
      PageOcrError.make({ reason, ...options })
  )
}

export declare namespace PageOcrError {
  /**
   * Encoded representation of {@link PageOcrError}.
   *
   * @see {@link PageOcrError} for the schema that checks fields such as `_tag` and `engineId`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "PageOcrError"
    readonly engineId?: string
    readonly message: string
    readonly operationId?: OperationId.Encoded
    readonly pageNumber?: PosInt.Encoded
    readonly reason: PageOcrErrorReason.Encoded
    readonly sourceArtifactId?: ArtifactId.Encoded
  }
}
