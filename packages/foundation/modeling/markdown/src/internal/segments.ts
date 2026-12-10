/**
 * Source provenance for accumulated leaf content.
 *
 * **Details**
 *
 * The block pass strips container prefixes and expands tabs, so a leaf
 * block's content is not a contiguous slice of the source. Each
 * `RawInlineSegment` pins one run that is, and these helpers are how the
 * inline pass turns an index into that content back into an absolute source
 * offset. Characters the engine injects — the `\n` between lines, the spaces
 * a partially consumed tab expands to — lie between segments and belong to no
 * source range.
 *
 * Leaf module: imports only the segment type.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"

import type { RawInlineSegment } from "./blockTypes.ts"

/**
 * The absolute source offset of `textIndex` within a segmented content run.
 *
 * **Details**
 *
 * An index that falls between segments resolves to the end of the segment
 * before it, which is the closest real source position there is.
 *
 * @category combinators
 */
export const sourceOffsetAt: {
  /**
   * Data-first: pass the segments, text index and fallback offset together.
   *
   * **Example** (Resolve real and fallback positions directly)
   *
   * ```ts
   * import { sourceOffsetAt } from "./segments.ts"
   *
   * const segments = [
   *   { textOffset: 0, sourceOffset: 10, length: 3 },
   *   { textOffset: 4, sourceOffset: 20, length: 2 }
   * ]
   * void [sourceOffsetAt(segments, 2, 0), sourceOffsetAt([], 2, 99)]
   * ```
   */
  (segments: ReadonlyArray<RawInlineSegment.Encoded>, textIndex: number, fallback: number): number
  /**
   * Data-last: fix the text index and fallback offset first for use in a pipe.
   *
   * **Example** (Pipe segments into a source-offset lookup)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { sourceOffsetAt } from "./segments.ts"
   *
   * const segments = [
   *   { textOffset: 0, sourceOffset: 10, length: 3 },
   *   { textOffset: 4, sourceOffset: 20, length: 2 }
   * ]
   * void pipe(segments, sourceOffsetAt(3, 0))
   * ```
   */
  (textIndex: number, fallback: number): (segments: ReadonlyArray<RawInlineSegment.Encoded>) => number
} = dual(3, (segments: ReadonlyArray<RawInlineSegment.Encoded>, textIndex: number, fallback: number): number => {
  let low = 0
  let high = segments.length
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    const segment = segments[mid]
    // Use the same comparison as the forward scan, including its NaN
    // behavior: an unordered index advances to the final segment end.
    if (segment !== undefined && !(textIndex < segment.textOffset)) {
      low = mid + 1
    } else {
      high = mid
    }
  }
  const segment = segments[low - 1]
  if (segment === undefined) return fallback
  return textIndex < segment.textOffset + segment.length
    ? segment.sourceOffset + (textIndex - segment.textOffset)
    : segment.sourceOffset + segment.length
})

/**
 * Cut `[from, to)` out of a segmented content run, keeping the provenance of
 * every character that survives.
 *
 * @category combinators
 */
export const sliceWithSegments: {
  /**
   * Data-first: pass the segments and `[from, to)` bounds together.
   *
   * **Example** (Slice a segment range directly)
   *
   * ```ts
   * import { sliceWithSegments } from "./segments.ts"
   *
   * const segments = [{ textOffset: 0, sourceOffset: 10, length: 4 }]
   * void sliceWithSegments(segments, 1, 3)
   * ```
   */
  (segments: ReadonlyArray<RawInlineSegment.Encoded>, from: number, to: number): ReadonlyArray<RawInlineSegment.Encoded>
  /**
   * Data-last: fix the `[from, to)` bounds first for use in a pipe.
   *
   * **Example** (Pipe segments through a provenance-preserving slice)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { sliceWithSegments } from "./segments.ts"
   *
   * const segments = [{ textOffset: 0, sourceOffset: 10, length: 4 }]
   * void pipe(segments, sliceWithSegments(1, 3))
   * ```
   */
  (
    from: number,
    to: number
  ): (segments: ReadonlyArray<RawInlineSegment.Encoded>) => ReadonlyArray<RawInlineSegment.Encoded>
} = dual(
  3,
  (
    segments: ReadonlyArray<RawInlineSegment.Encoded>,
    from: number,
    to: number
  ): ReadonlyArray<RawInlineSegment.Encoded> => {
    const sliced: RawInlineSegment.Encoded[] = []
    for (const segment of segments) {
      const start = Math.max(segment.textOffset, from)
      const end = Math.min(segment.textOffset + segment.length, to)
      if (end > start) {
        sliced.push({
          textOffset: start - from,
          sourceOffset: segment.sourceOffset + (start - segment.textOffset),
          length: end - start
        })
      }
    }
    return sliced
  }
)
