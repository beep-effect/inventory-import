/**
 * Line spans of JSONC text: widening a character span to the whole lines it touches.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as Str from "effect/String"

const isLineBreakAt: {
  (offset: number): (text: string) => boolean
  (text: string, offset: number): boolean
} = dual(2, (text: string, offset: number): boolean => {
  const ch = Str.substring(offset, offset + 1)(text)
  return ch === "\r" || ch === "\n"
})

/**
 * Widen `[start, end)` to whole lines: back to the start of the line holding
 * `start`, forward to the end of the line holding `end`.
 *
 * **Details**
 *
 * A line ends before a `\r` or `\n`; the returned end never includes the
 * line break. This is `jsonc-parser`'s reading of a format range and of the
 * span `withFormatting` reformats after an insertion or a removal.
 *
 * **Example** (Widen a span to its lines)
 *
 * ```ts
 * import { lineSpan } from "./lines.ts"
 *
 * lineSpan("a\nbcd\ne", 3, 4) // => [2, 5]
 * ```
 *
 * @category getters
 */
export const lineSpan: {
  /**
   * Data-first: the text, then the span to widen.
   *
   * **Example** (Widen a span in place)
   *
   * ```ts
   * import { lineSpan } from "./lines.ts"
   *
   * lineSpan("a\nbcd\ne", 3, 4) // => [2, 5]
   * ```
   */
  (text: string, start: number, end: number): readonly [number, number]
  /**
   * Data-last: the span first, for a pipe.
   *
   * **Example** (Widen a span in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { lineSpan } from "./lines.ts"
   *
   * pipe("a\nbcd\ne", lineSpan(3, 4)) // => [2, 5]
   * ```
   */
  (start: number, end: number): (text: string) => readonly [number, number]
} = dual(3, (text: string, start: number, end: number): readonly [number, number] => {
  let from = start
  while (from > 0 && !isLineBreakAt(text, from - 1)) {
    from--
  }
  let to = end
  while (to < text.length && !isLineBreakAt(text, to)) {
    to++
  }
  return [from, to]
})
