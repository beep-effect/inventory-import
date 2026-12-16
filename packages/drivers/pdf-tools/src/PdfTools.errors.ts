/**
 * The typed technical errors of the PDF tools driver: every failure names where the call failed and keeps the tool's
 * stderr, the parser's message or the validation issue it had.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"

/**
 * Where a PDF tools call failed: request validation, a missing or failing tool, parsing, or file I/O.
 *
 * **Example** (Check a reason)
 *
 * ```ts
 * import { PdfToolsErrorReason } from "@beep/pdf-tools/PdfToolsError"
 *
 * PdfToolsErrorReason.is.ToolFailed("ToolFailed") // => true
 * PdfToolsErrorReason.is.Parse("Io") // => false
 * ```
 *
 * @see {@link PdfToolsErrorReason.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const PdfToolsErrorReason = LiteralKit(["InvalidRequest", "ToolUnavailable", "ToolFailed", "Parse", "Io"]).pipe(
  $I.annotate("PdfToolsErrorReason", {
    description: "Where a PDF tools call failed: request validation, a missing or failing tool, parsing, or file I/O."
  })
)

export type PdfToolsErrorReason = typeof PdfToolsErrorReason.Type

export declare namespace PdfToolsErrorReason {
  /**
   * {@link PdfToolsErrorReason} as it is encoded.
   *
   * @see {@link PdfToolsErrorReason} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded = "InvalidRequest" | "ToolUnavailable" | "ToolFailed" | "Parse" | "Io"
}

/** The text a cause carries: the string itself or an error's message, else none. */
const causeText = (cause: unknown): O.Option<string> =>
  P.isString(cause) ? O.some(cause) : P.isError(cause) ? O.some(cause.message) : O.none()

/** What {@link PdfToolsError.fromUnknown} reads: the reason, the message and the thrown value or tool output. */
interface PdfToolsErrorFromUnknownInput {
  readonly reason: PdfToolsErrorReason
  readonly message: string
  readonly cause: unknown
}

/**
 * Typed technical failure from the PDF tools driver.
 *
 * **Details**
 *
 * It is raised inside the driver's boundary, never by the caller.
 *
 * **Example** (Make a tool failure)
 *
 * ```ts
 * import { PdfToolsError } from "@beep/pdf-tools/PdfToolsError"
 *
 * PdfToolsError.make({ reason: "ToolFailed", message: "rsvg-convert exited 1." }).reason // => "ToolFailed"
 * ```
 *
 * @see {@link PdfToolsError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class PdfToolsError extends S.TaggedError<PdfToolsError, { readonly brand: unique symbol }>(
  $I.id("PdfToolsError")
)(
  "PdfToolsError",
  {
    reason: PdfToolsErrorReason.pipe(S.annotateKey({ description: "Where the call failed." })),
    message: S.NonEmptyString.pipe(S.annotateKey({ description: "Operator-facing description of the failure." })),
    cause: S.OptionFromOptionalKey(S.String).pipe(
      S.withConstructorDefault(Effect.succeedNone),
      S.annotateKey({ description: "Tool stderr, parser message, or validation issue when available." })
    )
  },
  { description: "Typed technical failure from the PDF tools driver." }
) {
  /**
   * Tell whether a value is a `PdfToolsError`.
   *
   * **Example** (Recognise a driver failure)
   *
   * ```ts
   * import { PdfToolsError } from "@beep/pdf-tools/PdfToolsError"
   *
   * PdfToolsError.is(PdfToolsError.make({ reason: "Io", message: "Could not read." })) // => true
   * PdfToolsError.is("Could not read.") // => false
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  /**
   * Build an error from a thrown value, tool output, or schema issue; a cause that already is a `PdfToolsError` is
   * given back unchanged.
   *
   * **Example** (Wrap a parser message)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { PdfToolsError } from "@beep/pdf-tools/PdfToolsError"
   *
   * const error = PdfToolsError.fromUnknown({ reason: "Parse", message: "Bad PPM header.", cause: "P6 expected" })
   * O.isSome(error.cause) // => true
   * ```
   *
   * @category constructors
   */
  static readonly fromUnknown = (input: PdfToolsErrorFromUnknownInput): PdfToolsError =>
    PdfToolsError.is(input.cause)
      ? input.cause
      : PdfToolsError.make({ reason: input.reason, message: input.message, cause: causeText(input.cause) })
}

export declare namespace PdfToolsError {
  /**
   * {@link PdfToolsError} as it is encoded.
   *
   * @see {@link PdfToolsError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "PdfToolsError"
    readonly reason: PdfToolsErrorReason.Encoded
    readonly message: string
    readonly cause?: string
  }
}
