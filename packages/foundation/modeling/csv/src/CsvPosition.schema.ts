/**
 * Where things are in CSV text: bounded 0-based positions, a span with its line and character, and how a record
 * ended. Every position counts UTF-16 units of the decoded text; a byte offset is its own schema.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"
import { lineCharacterAt } from "@beep/utils/Text"

import { $I } from "./internal/identity.ts"

/**
 * The longest string a JavaScript engine holds (V8: 2^29 - 24 units); it bounds every text position, so generated
 * positions are ones a real text can have.
 *
 * @category constants
 */
export const MAX_TEXT_UNITS = 536_870_888

/**
 * A 0-based position or count in decoded text, within the length a JavaScript string can have
 *
 * **Example** (Accepted and rejected indexes)
 *
 * ```ts
 * import { strictEqual } from "node:assert/strict"
 * import { CsvIndex } from "@beep/csv/CsvPosition"
 * import * as S from "effect/Schema"
 *
 * strictEqual(S.is(CsvIndex)(0), true)
 * strictEqual(S.is(CsvIndex)(-1), false)
 * strictEqual(S.is(CsvIndex)(0.5), false)
 * ```
 *
 * @see {@link CsvIndex.Encoded} for the csv index supplied as a number
 * @category models
 */
export const CsvIndex = S.Int.check(S.isBetween({ minimum: 0, maximum: MAX_TEXT_UNITS })).pipe(
  $I.annotate("CsvIndex", {
    description: "A 0-based position or count in decoded text, within the length a JavaScript string can have"
  })
)

export type CsvIndex = typeof CsvIndex.Type

export declare namespace CsvIndex {
  /**
   * `CsvIndex` on the wire.
   *
   * @see {@link CsvIndex} for the schema that checks the csv index supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * A 0-based offset into the input bytes
 *
 * **Details**
 *
 * A 0-based offset into the input bytes, for findings about the encoding.
 *
 * @see {@link CsvByteOffset.Encoded} for the csv byte offset supplied as a number
 * @category models
 */
export const CsvByteOffset = S.Int.check(S.isBetween({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER })).pipe(
  $I.annotate("CsvByteOffset", { description: "A 0-based offset into the input bytes" })
)

export type CsvByteOffset = typeof CsvByteOffset.Type

export declare namespace CsvByteOffset {
  /**
   * `CsvByteOffset` on the wire.
   *
   * @see {@link CsvByteOffset} for the schema that checks the csv byte offset supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * Where something is in the decoded text
 *
 * **Details**
 *
 * A stretch of the decoded text: where it starts, how long it is, and the 0-based line and character of its start.
 *
 * **Example** (Locate an offset)
 *
 * ```ts
 * import { CsvTextSpan } from "@beep/csv/CsvPosition"
 *
 * const span = CsvTextSpan.locate("a,b\r\nc", 5, 1)
 * span.line // => 1
 * CsvTextSpan.render(span) // => "2:1"
 * ```
 *
 * @see {@link CsvTextSpan.Encoded} for fields such as `offset` and `length`
 * @category models
 */
export class CsvTextSpan extends S.Opaque<CsvTextSpan, { readonly brand: unique symbol }>()(
  S.Struct({
    offset: CsvIndex.pipe(S.annotateKey({ description: "First UTF-16 unit of the span" })),
    length: CsvIndex.pipe(S.annotateKey({ description: "UTF-16 units the span covers" })),
    line: CsvIndex.pipe(S.annotateKey({ description: "0-based physical line of the first unit" })),
    character: CsvIndex.pipe(S.annotateKey({ description: "0-based unit of the first unit within its line" }))
  }).pipe($I.annotate("CsvTextSpan", { description: "Where something is in the decoded text" }))
) {
  /** The span at `offset`, its line and character counted from `text` (`\n`, `\r` and `\r\n` each break a line). */
  static readonly locate: {
    /**
     * Data-first. Counting a CRLF as one line break.
     *
     * **Example** (Counting a CRLF as one line break)
     *
     * ```ts
     * import { CsvTextSpan } from "@beep/csv/CsvPosition"
     *
     * CsvTextSpan.locate("a\r\nb", 3, 1).line // => 1
     * ```
     */
    (text: string, offset: number, length: number): CsvTextSpan
    /**
     * Data-last. Counting columns from the last line break.
     *
     * **Example** (Counting columns from the last line break)
     *
     * ```ts
     * import { CsvTextSpan } from "@beep/csv/CsvPosition"
     *
     * CsvTextSpan.locate(3, 1)("a\nbc").character // => 1
     * ```
     */
    (offset: number, length: number): (text: string) => CsvTextSpan
  } = dual(3, (text: string, offset: number, length: number): CsvTextSpan => {
    const at = lineCharacterAt(text, offset)
    return CsvTextSpan.make({ offset, length, line: at.line, character: at.character })
  })

  /** The 1-based "line:column" a person counts in an editor. */
  static readonly render = (span: Pick<CsvTextSpan, "line" | "character">): string =>
    `${span.line + 1}:${span.character + 1}`
}

export declare namespace CsvTextSpan {
  /**
   * `CsvTextSpan` on the wire.
   *
   * @see {@link CsvTextSpan} for the schema that checks fields such as `offset` and `length`
   * @category models
   */
  export interface Encoded {
    readonly offset: CsvIndex.Encoded
    readonly length: CsvIndex.Encoded
    readonly line: CsvIndex.Encoded
    readonly character: CsvIndex.Encoded
  }
}

/**
 * How a record ended in the source
 *
 * **Details**
 *
 * How a record ended in the source: a line feed, a carriage return and line feed, a lone carriage return, or the end
 * of the input with no line break after it.
 *
 * @see {@link CsvRecordEnd.Encoded} for the input alternatives including `"Lf"` and `"Crlf"`
 * @category models
 */
export const CsvRecordEnd = LiteralKit(["Lf", "Crlf", "Cr", "EndOfInput"]).pipe(
  $I.annotate("CsvRecordEnd", { description: "How a record ended in the source" }),
  withStatics((schema) => ({
    /**
     * The characters each record end stands for.
     *
     * @category utilities
     */
    recordEndText: schema.match({
      Lf: () => "\n",
      Crlf: () => "\r\n",
      Cr: () => "\r",
      EndOfInput: () => ""
    }),
    /**
     * The name a person reads for each record end, as editors print it ("LF", "CRLF").
     *
     * @category utilities
     */
    recordEndName: schema.match({
      Lf: () => "LF",
      Crlf: () => "CRLF",
      Cr: () => "CR",
      EndOfInput: () => "the end of the input"
    })
  }))
)

export type CsvRecordEnd = typeof CsvRecordEnd.Type

export declare namespace CsvRecordEnd {
  /**
   * `CsvRecordEnd` on the wire.
   *
   * @see {@link CsvRecordEnd} for the schema that distinguishes the cases including `"Lf"` and `"Crlf"`
   * @category models
   */
  export type Encoded = "Lf" | "Crlf" | "Cr" | "EndOfInput"
}
