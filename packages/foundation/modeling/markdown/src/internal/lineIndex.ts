/**
 * An offset -> unist Point (1-based line/column) index. Built once per parse
 * from the source text, iteratively (a single forward scan, no recursion),
 * then queried by binary search — MarkdownNode.ts's Point construction is the
 * consumer. Imports no public markdown modules, keeping the cycle firewall.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as S from "effect/Schema"

import { defect } from "@beep/utils/Defect"

import { $I } from "./identity.ts"

/**
 * Signals that a supplied line-start table is empty or does not begin at source offset zero.
 *
 * @see {@link InvalidLineTableError.Encoded} for the `_tag` and `message` fields
 * @category errors
 
 */
export class InvalidLineTableError extends S.TaggedError<InvalidLineTableError, { readonly brand: unique symbol }>(
  $I.id("InvalidLineTableError")
)(
  "InvalidLineTableError",
  {
    message: S.String.pipe(
      S.annotateKey({
        description: "Explains why the supplied line-start table cannot initialize the source-position index."
      })
    )
  },
  {
    description: "Signals that a supplied line-start table is empty or does not begin at source offset zero."
  }
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
  static readonly equivalence = S.toEquivalence(this)
}

export declare namespace InvalidLineTableError {
  /**
   * The encoded form accepted by {@link InvalidLineTableError}.
   *
   * @see {@link InvalidLineTableError} for the schema that checks the `_tag` and `message` fields
   * @category models
   */
  export interface Encoded {
    readonly _tag: "InvalidLineTableError"
    readonly message: string
  }
}

/**
 * A source position returned by the line index without an absolute offset field.
 *
 * @see {@link LineColumn.Encoded} for the `line` and `column` fields
 * @category models
 
 */
export class LineColumn extends S.Opaque<LineColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    line: S.Finite.pipe(S.annotateKey({ description: "One-based source line containing the queried offset." })),
    column: S.Finite.pipe(S.annotateKey({ description: "One-based UTF-16 column within the source line." }))
  }).pipe(
    $I.annotate("LineColumn", {
      description: "A source position returned by the line index without an absolute offset field."
    })
  )
) {}

export declare namespace LineColumn {
  /**
   * The plain line/column pair the index returns: a constructed {@link LineColumn} or an object literal with the same fields.
   *
   * @see {@link LineColumn} for the schema that checks the `line` and `column` fields
   * @category models
   */
  export interface Encoded {
    readonly line: number
    readonly column: number
  }
}

/**
 * A precomputed index of line-start offsets over a fixed source text,
 * answering `positionAt(offset)` in `O(log n)` via binary search rather than
 * rescanning the text per query.
 *
 * **Details**
 *
 * Only `\n` begins a new line. A `\r` immediately before a `\n` (CRLF) is
 * left as the trailing character of the prior line — the pair still reads as
 * a single boundary because the following `\n` is what advances the line
 * counter, not the `\r`. A bare `\r` (old Mac line endings) is not
 * recognized as a break; CommonMark's preprocessing pass normalizes those
 * before this index is ever built.
 *
 * **Example** (Locate the second line)
 *
 * ```ts
 * import { LineIndex } from "./lineIndex.ts"
 *
 * const point = LineIndex.make("one\ntwo").positionAt(4)
 * void [point.line, point.column]
 * ```
 *
 * @category models
 */
export class LineIndex {
  private readonly text: string
  private readonly lineStarts: ReadonlyArray<number>
  private constructor(text: string, lineStarts: ReadonlyArray<number>) {
    this.text = text
    this.lineStarts = lineStarts
  }

  /**
   * Build a {@link LineIndex} over `text` with one forward scan.
   *
   * **Details**
   *
   * Recognizes only `\n`, which is why the block pass hands over its own
   * line table instead — see {@link LineIndex.fromLineStarts}.
   *
   * **Example** (Index a newline with a forward scan)
   *
   * ```ts
   * import { LineIndex } from "./lineIndex.ts"
   *
   * const point = LineIndex.make("a\nb").positionAt(2)
   * void [point.line, point.column]
   * ```
   *
   * @category constructors
   */
  static make(text: string): LineIndex {
    const lineStarts: number[] = [0]
    // One regex walk over the newlines rather than a per-character scan; a
    // fresh global regex per call keeps `lastIndex` private to this build.
    const newline = /\n/g
    for (let match = newline.exec(text); match !== null; match = newline.exec(text)) {
      lineStarts.push(match.index + 1)
    }
    return new LineIndex(text, lineStarts)
  }

  /**
   * Build a {@link LineIndex} over `text` from a line table someone else
   * already computed.
   *
   * **Gotchas**
   *
   * The parser splits lines on `\r\n`, `\n` AND a bare `\r`; this index's
   * own scan recognizes only `\n`. For any document without a bare `\r` the
   * two agree, but for one with them they disagree about what a line is, and
   * every reported line number would be wrong. Handing the parser's own
   * table over removes the possibility rather than documenting it: there is
   * one definition of a line, and it belongs to the preprocessor.
   *
   * `starts` must be ascending and begin at 0; a table that is neither is a
   * wiring bug and dies as a defect.
   * The constructor checks that the table is non-empty and begins at zero;
   * the caller is responsible for ensuring ascending order.
   *
   * @category constructors
   */
  static readonly fromLineStarts: {
    /**
     * Data-first: pass the source text and precomputed line-start table together.
     *
     * **Example** (Reuse the parser's bare carriage-return boundary)
     *
     * ```ts
     * import { LineIndex } from "./lineIndex.ts"
     *
     * const point = LineIndex.fromLineStarts("a\rb", [0, 2]).positionAt(2)
     * void [point.line, point.column]
     * ```
     */
    (text: string, starts: ReadonlyArray<number>): LineIndex
    /**
     * Data-last: supply the line-start table first for use in a pipe.
     *
     * **Example** (Pipe source text into a precomputed line index)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     *
     * import { LineIndex } from "./lineIndex.ts"
     *
     * const point = pipe("a\rb", LineIndex.fromLineStarts([0, 2])).positionAt(2)
     * void [point.line, point.column]
     * ```
     */
    (starts: ReadonlyArray<number>): (text: string) => LineIndex
  } = dual(2, (text: string, starts: ReadonlyArray<number>): LineIndex => {
    if (A.isReadonlyArrayEmpty(starts) || starts[0] !== 0) {
      return defect(
        InvalidLineTableError.make({ message: "line index: a line table must be non-empty and start at offset 0" })
      )
    }
    return new LineIndex(text, starts)
  })

  /**
   * The 1-based `{ line, column }` of `offset` within this index's text.
   *
   * **Details**
   *
   * Out-of-range offsets clamp to the nearest valid position (`0` or
   * `text.length`) rather than throwing.
   *
   * **Example** (Clamp offsets to the source boundaries)
   *
   * ```ts
   * import { LineIndex } from "./lineIndex.ts"
   *
   * const index = LineIndex.make("abc")
   * void (index.positionAt(-1).column)
   * void (index.positionAt(99).column)
   * ```
   *
   * @category getters
   */
  positionAt(offset: number): LineColumn.Encoded {
    const clamped = Num.clamp({ minimum: 0, maximum: this.text.length })(offset)

    let low = 0
    let high = this.lineStarts.length - 1
    while (low < high) {
      const mid = (low + high + 1) >> 1
      if (A.getUnsafe(this.lineStarts, mid) <= clamped) {
        low = mid
      } else {
        high = mid - 1
      }
    }

    // Both constructors provide a non-empty table; the search keeps low in bounds.
    const lineStart = A.getUnsafe(this.lineStarts, low)
    // Plain encoded data, not `LineColumn.make`: this runs twice per node, and
    // the parser admits its tree once at the facade (D-39).
    return { line: low + 1, column: clamped - lineStart + 1 }
  }
}
