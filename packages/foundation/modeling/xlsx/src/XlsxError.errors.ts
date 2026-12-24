/**
 * The two ways this package fails: a file that cannot be read, with the finding that stopped it, and a workbook
 * that cannot be written.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { XlsxFatal, XlsxWarning, describeFinding } from "./XlsxDiagnostic.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Why a workbook could not be read
 *
 * **Details**
 *
 * Why a workbook could not be read: the finding that stopped the read, and what was read past before it.
 *
 * @see {@link XlsxParseError.Encoded} for fields such as `_tag` and `fatal`
 * @category errors
 */
export class XlsxParseError extends S.TaggedError<XlsxParseError, { readonly brand: unique symbol }>(
  $I.id("XlsxParseError")
)(
  "XlsxParseError",
  {
    fatal: XlsxFatal.pipe(S.annotateKey({ description: "The finding that stopped the read" })),
    warnings: S.Array(XlsxWarning.annotateKey({ description: "One oddity" })).pipe(
      S.annotateKey({ description: "What was read past before the read stopped" }),
      S.withConstructorDefault(Effect.succeed([])),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    )
  },
  { description: "Why a workbook could not be read" }
) {
  /** Preserve the fatal finding and the preceding warnings from a stopped read. */
  static readonly fromStopped = (stopped: Pick<XlsxParseError, "fatal" | "warnings">): XlsxParseError =>
    XlsxParseError.make({ fatal: stopped.fatal, warnings: stopped.warnings })

  /** The finding, in words. */
  override get message(): string {
    return `XLSX parse failed: ${describeFinding(this.fatal.finding)}`
  }
}

export declare namespace XlsxParseError {
  /**
   * `XlsxParseError` on the wire.
   *
   * @see {@link XlsxParseError} for the schema that checks fields such as `_tag` and `fatal`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "XlsxParseError"
    readonly fatal: XlsxFatal.Encoded
    readonly warnings?: ReadonlyArray<XlsxWarning.Encoded>
  }
}

/**
 * Why a workbook could not be written
 *
 * **Details**
 *
 * Why a workbook could not be written. The schema admits only workbooks the format can hold, so this is reached
 * only by a value built past it, or when the runtime has no deflate.
 *
 * @see {@link XlsxStringifyError.Encoded} for the `_tag` and `reason` fields
 * @category errors
 */
export class XlsxStringifyError extends S.TaggedError<XlsxStringifyError, { readonly brand: unique symbol }>(
  $I.id("XlsxStringifyError")
)(
  "XlsxStringifyError",
  { reason: S.String.pipe(S.annotateKey({ description: "What could not be written" })) },
  { description: "Why a workbook could not be written" }
) {
  /** The reason, in words. */
  override get message(): string {
    return `XLSX stringify failed: ${this.reason}`
  }
}

export declare namespace XlsxStringifyError {
  /**
   * `XlsxStringifyError` on the wire.
   *
   * @see {@link XlsxStringifyError} for the schema that checks the `_tag` and `reason` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "XlsxStringifyError"
    readonly reason: string
  }
}
