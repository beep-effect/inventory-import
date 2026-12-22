/**
 * Schema for candidate lines and their source byte ranges.
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { $I } from "./internal/identity.ts"

/**
 * A non-negative integer UTF-8 byte count or offset.
 *
 * **Details**
 *
 * The owning field specifies whether an offset is physical or post-BOM logical.
 * All byte positions and lengths use integer values, including zero.
 *
 * **Example** (Validate byte accounting)
 * ```ts
 * import { ByteCount } from "@beep/jsonl/LineSlice";
 * import * as S from "effect/Schema";
 * S.is(ByteCount)(0) // => true
 * S.is(ByteCount)(1.5) // => false
 * ```
 * @see {@link ByteCount.Encoded} for the byte count supplied as a number
 * @category models
 */
export const ByteCount = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
  $I.annotate("ByteCount", { description: "A non-negative integer UTF-8 byte count or offset." })
)

export type ByteCount = typeof ByteCount.Type
export declare namespace ByteCount {
  /**
   * `ByteCount` as it is encoded.
   *
   * @see {@link ByteCount} for the schema that checks the byte count supplied as a number
   * @category models
   */
  export type Encoded = number
}

/**
 * A single candidate line: its text, and where it lives in the source **in bytes**.
 *
 * **Details**
 *
 * Every offset on this class is a UTF-8 byte offset, never a UTF-16 code-unit
 * index, because these values are cursors into a file: they are handed to
 * `FileSystem.stream`'s `offset` option and persisted across process restarts.
 * A `String.length`-derived offset is correct only for ASCII journals and is
 * the single most likely bug in this module.
 *
 * The terminator is **not** part of the content: `text` and `length` exclude
 * the trailing `\n`, and exclude the `\r` of a `\r\n` pair. `end` includes it,
 * which is why `end - offset` is not always `length`.
 *
 * **Example** (Locate a terminated line in UTF-8 bytes)
 * ```ts
 * import { pipe } from "effect/Function";
 * import { Line } from "@beep/jsonl/Line";
 * import * as A from "effect/Array";
 * import * as O from "effect/Option";
 * const first = pipe(Line.split('{"a":1}\r\n{"b":2}\n'), A.head);
 * first.pipe(O.map((line) => [line.offset, line.length, line.end])) // => O.some([0, 7, 9])
 * ```
 *
 * @see {@link LineSlice.Encoded} for fields such as `offset` and `end`
 * @category models
 */
export class LineSlice extends S.Opaque<LineSlice, { readonly brand: unique symbol }>()(
  S.Struct({
    /** UTF-8 byte offset of this line's first content byte. */
    offset: ByteCount.pipe(
      S.annotateKey({
        description: "UTF-8 byte offset of this line's first content byte."
      })
    ),
    /**
     * UTF-8 byte offset just past this line's terminator — the offset at which
     * the next line begins, and the resume cursor for an incremental read.
     *
     * **Details**
     *
     * Equal to `offset + length` when the line is unterminated.
     */
    end: ByteCount.pipe(
      S.annotateKey({
        description:
          "UTF-8 byte offset just past this line's terminator — the offset at which the next line begins, and the resume cursor for an incremental read.",
        documentation: "Equal to `offset + length` when the line is unterminated."
      })
    ),
    /** UTF-8 byte length of `LineSlice.text`, excluding any terminator. */
    length: ByteCount.pipe(
      S.annotateKey({
        description: "UTF-8 byte length of `LineSlice.text`, excluding any terminator."
      })
    ),
    /** The line's content, with its terminator and any paired `\r` removed. */
    text: S.String.pipe(
      S.annotateKey({
        description: "The line's content, with its terminator and any paired `\r` removed."
      })
    ),
    /**
     * Whether a `\n` terminated this line in the source.
     *
     * **Details**
     *
     * `false` can only occur on the final line, and means the line **may be a
     * torn tail** — a writer caught mid-append. A reader walks back over it and
     * leaves its bytes unconsumed so the next read sees the completed line.
     */
    terminated: S.Boolean.pipe(
      S.annotateKey({
        description: "Whether a `\n` terminated this line in the source.",
        documentation:
          "`false` can only occur on the final line, and means the line **may be a torn tail** — a writer caught mid-append. A reader walks back over it and leaves its bytes unconsumed so the next read sees the completed line."
      })
    )
  }).pipe(
    $I.annotate("LineSlice", {
      description: "A single candidate line: its text, and where it lives in the source **in bytes**.",
      documentation:
        "Every offset on this class is a UTF-8 byte offset, never a UTF-16 code-unit\n" +
        "index, because these values are cursors into a file: they are handed to\n" +
        "`FileSystem.stream`'s `offset` option and persisted across process restarts.\n" +
        "A `String.length`-derived offset is correct only for ASCII journals and is\n" +
        "the single most likely bug in this module.\n" +
        "\n" +
        "The terminator is **not** part of the content: `text` and `length` exclude\n" +
        "the trailing `\\n`, and exclude the `\\r` of a `\\r\\n` pair. `end` includes it,\n" +
        "which is why `end - offset` is not always `length`.\n"
    })
  )
) {
  /**
   * Shift a line's byte offsets while preserving its content and terminator metadata.
   *
   * @category combinators
   */
  static readonly rebase: {
    /**
     * Data-first: the value and every argument in one call.
     *
     * **Example** (Rebase a window-local line)
     *
     * ```ts
     * import { LineSlice } from "@beep/jsonl/LineSlice";
     * const line = LineSlice.make({ offset: 0, end: 3, length: 2, text: "42", terminated: true });
     * const rebased = LineSlice.rebase(line, 10);
     * rebased.offset // => 10
     * rebased.end // => 13
     * rebased.text // => "42"
     * ```
     */
    (line: LineSlice, offset: number): LineSlice
    /**
     * Data-last: the arguments first, giving a function of the value, for a pipe.
     *
     * **Example** (Rebase a window-local line, data-last)
     *
     * ```ts
     * import { LineSlice } from "@beep/jsonl/LineSlice";
     * import { pipe } from "effect/Function";
     *
     * const line = LineSlice.make({ offset: 0, end: 3, length: 2, text: "42", terminated: true });
     * const rebased = pipe(line, LineSlice.rebase(10));
     * rebased.offset // => 10
     * rebased.end // => 13
     * rebased.text // => "42"
     * ```
     */
    (offset: number): (line: LineSlice) => LineSlice
  } = dual(2, (line: LineSlice, offset: number): LineSlice =>
    LineSlice.make(Struct.assign(line, { offset: line.offset + offset, end: line.end + offset }))
  )
}
export declare namespace LineSlice {
  /**
   * `LineSlice` as it is encoded.
   *
   * @see {@link LineSlice} for the schema that checks fields such as `offset` and `end`
   * @category models
   */
  export interface Encoded {
    readonly offset: number
    readonly end: number
    readonly length: number
    readonly text: string
    readonly terminated: boolean
  }
}
