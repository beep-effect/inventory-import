/**
 * The error a CSV read fails with.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as S from "effect/Schema"

import { CsvFatal, describeFinding } from "./CsvDiagnostic.schema.ts"
import { $I } from "./internal/identity.ts"

/**
 * Why a CSV could not be read
 *
 * **Details**
 *
 * Why a CSV could not be read: the findings that stopped it (today the first one).
 *
 * **Example** (Read the message)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import * as Csv from "@beep/csv/Csv"
 * import { CsvReadOptions } from "@beep/csv/CsvOptions"
 * import * as Result from "effect/Result"
 *
 * const read = Csv.parseResult('a,"b\nc', CsvReadOptions.make({ quotes: "Strict" }))
 * Result.isFailure(read) && Str.includes("is never closed")(read.failure.message) // => true
 * ```
 *
 * @see {@link CsvParseError.Encoded} for the `_tag` and `diagnostics` fields
 * @category errors
 */
export class CsvParseError extends S.TaggedError<CsvParseError, { readonly brand: unique symbol }>(
  $I.id("CsvParseError")
)(
  "CsvParseError",
  {
    diagnostics: S.NonEmptyArray(CsvFatal.annotateKey({ description: "One finding that stopped the read" })).pipe(
      S.annotateKey({ description: "The findings that stopped the read" })
    )
  },
  { description: "Why a CSV could not be read" }
) {
  /** The first finding, in words, with a 1-based position. */
  override get message(): string {
    return `CSV parse failed: ${describeFinding(this.diagnostics[0].finding)}`
  }
}

export declare namespace CsvParseError {
  /**
   * `CsvParseError` on the wire.
   *
   * @see {@link CsvParseError} for the schema that checks the `_tag` and `diagnostics` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CsvParseError"
    readonly diagnostics: A.NonEmptyReadonlyArray<CsvFatal.Encoded>
  }
}
