/**
 * Locator maps between two text captures: the aligned segments a recorded
 * normalization or re-extraction uses to say which part of one text became
 * which part of another.
 *
 * **Details**
 *
 * A `Kept` segment is text carried over unchanged, so each of its boundaries
 * maps pointwise. A `Rewritten` segment is text the step changed as a whole,
 * so only its edges map. Both positions of a segment are `Utf16CodeUnit`.
 * Maps compose when the first ends at the capture the second starts from.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { Position } from "./OffsetUnit.ts"
import { SourceTextIdentity } from "./SourceTextIdentity.ts"
import { $I } from "./internal/identity.ts"
import type { Side } from "./internal/segments.ts"
import { coveringSegments, fromSide, segmentStartingAt, toSide } from "./internal/segments.ts"

/**
 * A range of one text and the range of another it became: kept unchanged or rewritten as a whole.
 *
 * **Details**
 *
 * One aligned segment: the range `from` in the earlier text and the range
 * `to` it became in the later one.
 *
 * Type for {@link AlignedSegment}.
 *
 * **Example** (Match on a segment)
 *
 * ```ts
 * import { AlignedSegment } from "@beep/text/LocatorMap"
 * import { Position } from "@beep/text/OffsetUnit"
 *
 * const segment = AlignedSegment.cases.Rewritten.make({
 *   from: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 1 }),
 *   to: Position.make({ unit: "Utf16CodeUnit", start: 0, end: 2 }),
 * })
 * AlignedSegment.match(segment, {
 *   Kept: () => "kept",
 *   Rewritten: (rewritten) => `${rewritten.to.end - rewritten.to.start} units`,
 * }) // => "2 units"
 * ```
 *
 * **Example** (Annotate a segment)
 *
 * ```ts
 * import type { AlignedSegment } from "@beep/text/LocatorMap"
 * import { Position } from "@beep/text/OffsetUnit"
 *
 * const range = Position.make({ unit: "Utf16CodeUnit", start: 0, end: 4 })
 * const segment: AlignedSegment = { _tag: "Kept", from: range, to: range }
 * segment._tag // => "Kept"
 * ```
 *
 * @see {@link AlignedSegment.Encoded} for the cases tagged `Kept` and `Rewritten`
 * @category models
 */
export const AlignedSegment = S.TaggedUnion({
  Kept: { from: Position, to: Position },
  Rewritten: { from: Position, to: Position }
}).pipe(
  $I.annotate("AlignedSegment", {
    description: "A range of one text and the range of another it became: kept unchanged or rewritten as a whole."
  })
)

export type AlignedSegment = typeof AlignedSegment.Type

export declare namespace AlignedSegment {
  /**
   * Encoded representation of {@link AlignedSegment}.
   *
   * @see {@link AlignedSegment} for the schema that checks the cases tagged `Kept` and `Rewritten`
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Kept"; readonly from: Position.Encoded; readonly to: Position.Encoded }
    | { readonly _tag: "Rewritten"; readonly from: Position.Encoded; readonly to: Position.Encoded }
}

const sourceTextIdentityEquivalence = S.toEquivalence(SourceTextIdentity)

/**
 * Two different text captures where one was required: locator maps that do not meet, or documents to merge.
 *
 * **Details**
 *
 * Two captures that should be one, `left` and `right`. Composing locator maps
 * refuses with it when the earlier map ends at one capture and the later one
 * starts at another; merging two annotation documents refuses with it when
 * they annotate different captures.
 *
 * **Example** (Read the captures)
 *
 * ```ts
 * import type { CaptureMismatch } from "@beep/text/LocatorMap"
 *
 * const scopes = (mismatch: CaptureMismatch) => [mismatch.left.scopeRef, mismatch.right.scopeRef]
 * typeof scopes // => "function"
 * ```
 *
 * @see {@link CaptureMismatch.Encoded} for fields such as `_tag` and `left`
 * @category errors
 */
export class CaptureMismatch extends S.TaggedError<CaptureMismatch, { readonly brand: unique symbol }>(
  $I.id("CaptureMismatch")
)(
  "CaptureMismatch",
  {
    left: SourceTextIdentity,
    right: SourceTextIdentity
  },
  {
    description:
      "Two different text captures where one was required: locator maps that do not meet, or documents to merge."
  }
) {}

export declare namespace CaptureMismatch {
  /**
   * Encoded representation of {@link CaptureMismatch}.
   *
   * @see {@link CaptureMismatch} for the schema that checks fields such as `_tag` and `left`
   * @category models
   */
  export interface Encoded {
    readonly _tag: "CaptureMismatch"
    readonly left: SourceTextIdentity.Encoded
    readonly right: SourceTextIdentity.Encoded
  }
}

type SegmentList = ReadonlyArray<AlignedSegment>

const isUtf16 = (position: Position): boolean => position.unit === "Utf16CodeUnit"

const isOrderedOn: {
  (side: Side): (segments: SegmentList) => boolean
  (segments: SegmentList, side: Side): boolean
} = dual(2, (segments: SegmentList, side: Side): boolean =>
  A.every(A.zip(segments, A.drop(segments, 1)), ([before, after]) => side(before).end <= side(after).start)
)

const keepsWidth = (segment: AlignedSegment): boolean =>
  AlignedSegment.match(segment, {
    Kept: ({ from, to }) => from.end - from.start === to.end - to.start,
    Rewritten: () => true
  })

/**
 * The invariant of a locator map: every position is `Utf16CodeUnit`, the
 * segments are ordered and disjoint by `from` and by `to`, and a `Kept`
 * segment has the same width on both sides.
 *
 * **Example** (Refuse overlapping segments)
 *
 * ```ts
 * import { AlignedSegment, LocatorMapCheck } from "@beep/text/LocatorMap"
 * import { Position } from "@beep/text/OffsetUnit"
 * import * as S from "effect/Schema"
 *
 * const at = (start: number, end: number) => Position.make({ unit: "Utf16CodeUnit", start, end })
 * const segments = [
 *   AlignedSegment.cases.Kept.make({ from: at(0, 2), to: at(0, 2) }),
 *   AlignedSegment.cases.Kept.make({ from: at(1, 3), to: at(2, 4) }),
 * ]
 * S.is(S.Struct({ segments: S.Array(AlignedSegment) }).check(LocatorMapCheck))({ segments }) // => false
 * ```
 *
 * @category constants
 */
export const LocatorMapCheck = S.makeFilter(
  ({ segments }: { readonly segments: SegmentList }) =>
    A.every(segments, (segment) => isUtf16(segment.from) && isUtf16(segment.to) && keepsWidth(segment)) &&
    isOrderedOn(segments, fromSide) &&
    isOrderedOn(segments, toSide),
  {
    title: "Locator Map",
    description:
      "Checks that every position is UTF-16, the segments are ordered and disjoint on both sides, and a kept segment keeps its width.",
    message: "Expected UTF-16 segments, ordered and disjoint on both sides, with kept segments of equal width."
  }
)

const utf16: {
  (end: number): (start: number) => Position
  (start: number, end: number): Position
} = dual(2, (start: number, end: number): Position => Position.make({ unit: "Utf16CodeUnit", start, end }))

const imageOf: {
  (side: Side, other: Side, offset: number, rewrittenEdge: "start" | "end"): (segment: AlignedSegment) => number
  (segment: AlignedSegment, side: Side, other: Side, offset: number, rewrittenEdge: "start" | "end"): number
} = dual(
  5,
  (segment: AlignedSegment, side: Side, other: Side, offset: number, rewrittenEdge: "start" | "end"): number =>
    AlignedSegment.match(segment, {
      Kept: () => other(segment).start + (offset - side(segment).start),
      Rewritten: () => other(segment)[rewrittenEdge]
    })
)

const isInsideRewritten: {
  (side: Side, offset: number): (segments: SegmentList) => boolean
  (segments: SegmentList, side: Side, offset: number): boolean
} = dual(3, (segments: SegmentList, side: Side, offset: number): boolean =>
  segmentStartingAt(segments, side, offset).pipe(
    O.flatMap((index) => A.get(segments, index)),
    O.exists((segment) => AlignedSegment.guards.Rewritten(segment) && side(segment).start < offset)
  )
)

const edgesOn: {
  (side: Side): (segments: SegmentList) => ReadonlyArray<number>
  (segments: SegmentList, side: Side): ReadonlyArray<number>
} = dual(2, (segments: SegmentList, side: Side): ReadonlyArray<number> =>
  A.flatMap(segments, (segment) => [side(segment).start, side(segment).end])
)

// decision: native-scan-hot-paths
const composeSegments: {
  (second: SegmentList): (first: SegmentList) => SegmentList
  (first: SegmentList, second: SegmentList): SegmentList
} = dual(2, (first: SegmentList, second: SegmentList): SegmentList => {
  const cuts = A.dedupeAdjacent(
    A.sort(
      A.filter(
        A.appendAll(edgesOn(first, toSide), edgesOn(second, fromSide)),
        (offset) => !isInsideRewritten(first, toSide, offset) && !isInsideRewritten(second, fromSide, offset)
      ),
      Num.Order
    )
  )
  const pieces: Array<AlignedSegment> = []
  for (const [start, end] of A.zip(cuts, A.drop(cuts, 1))) {
    const covered = O.all([coveringSegments(first, toSide, start, end), coveringSegments(second, fromSide, start, end)])
    if (O.isNone(covered)) {
      continue
    }
    const [[firstStart, firstEnd], [secondStart, secondEnd]] = covered.value
    const before = A.getUnsafe(first, firstStart)
    const after = A.getUnsafe(second, secondStart)
    const from = utf16(
      imageOf(before, toSide, fromSide, start, "start"),
      imageOf(A.getUnsafe(first, firstEnd), toSide, fromSide, end, "end")
    )
    const to = utf16(
      imageOf(after, fromSide, toSide, start, "start"),
      imageOf(A.getUnsafe(second, secondEnd), fromSide, toSide, end, "end")
    )
    const kept =
      firstStart === firstEnd &&
      secondStart === secondEnd &&
      AlignedSegment.guards.Kept(before) &&
      AlignedSegment.guards.Kept(after)
    pieces.push(kept ? AlignedSegment.cases.Kept.make({ from, to }) : AlignedSegment.cases.Rewritten.make({ from, to }))
  }
  return pieces
})

/**
 * A recorded map of aligned segments from one text capture to another.
 *
 * **Details**
 *
 * A recorded map from one text capture to another: the aligned segments of
 * the earlier text and the parts of the later text they became.
 *
 *
 * Text of either capture that no segment covers is a gap: a range in `from`
 * that touches one does not map, and target text between two segments is
 * text the later capture inserted. `LocatorMap.identity` maps a capture to
 * itself; `LocatorMap.compose` joins two maps that meet at one capture.
 *
 * **Example** (Map a capture to itself)
 *
 * ```ts
 * import type { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
 * import { LocatorMap } from "@beep/text/LocatorMap"
 *
 * const selfMap = (capture: SourceTextIdentity, text: string) => LocatorMap.identity(capture, text.length)
 * typeof selfMap // => "function"
 * ```
 *
 * @see {@link LocatorMap.Encoded} for fields such as `from` and `to`
 * @category models
 */
export class LocatorMap extends S.Opaque<LocatorMap, { readonly brand: unique symbol }>()(
  S.Struct({
    from: SourceTextIdentity,
    to: SourceTextIdentity,
    segments: S.Array(AlignedSegment).annotateKey({
      description: "The aligned segments, ordered and disjoint on both sides; uncovered text is a gap."
    })
  })
    .check(LocatorMapCheck)
    .pipe(
      $I.annotate("LocatorMap", {
        description: "A recorded map of aligned segments from one text capture to another."
      })
    )
) {
  /**
   * The map of a capture to itself: one `Kept` segment over its whole text,
   * and no segment for an empty text.
   *
   * **Details**
   *
   * `capture` is the text capture.
   * `length` is the UTF-16 length of its text.
   * Returns the identity map of the capture.
   *
   * **Example** (Read the one segment)
   *
   * ```ts
   * import type { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
   * import { LocatorMap } from "@beep/text/LocatorMap"
   *
   * const widthOf = (capture: SourceTextIdentity) => LocatorMap.identity(capture, 4).segments.length
   * typeof widthOf // => "function"
   * ```
   */
  static readonly identity: {
    /**
     * Data-last: fix the capture length.
     *
     * **Example** (Fix the capture length)
     *
     * ```ts
     * import { LocatorMap } from "@beep/text/LocatorMap"
     * import type { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
     *
     * const fourUnits = LocatorMap.identity(4)
     * const unchanged = (source: SourceTextIdentity) => fourUnits(source)
     * typeof unchanged // => "function"
     * ```
     */
    (length: number): (capture: SourceTextIdentity) => LocatorMap
    /**
     * Data-first: map one capture to itself.
     *
     * **Example** (Map one capture to itself)
     *
     * ```ts
     * import { LocatorMap } from "@beep/text/LocatorMap"
     * import type { SourceTextIdentity } from "@beep/text/SourceTextIdentity"
     *
     * const unchanged = (source: SourceTextIdentity) => LocatorMap.identity(source, 4)
     * typeof unchanged // => "function"
     * ```
     */
    (capture: SourceTextIdentity, length: number): LocatorMap
  } = dual(2, (capture: SourceTextIdentity, length: number): LocatorMap =>
    LocatorMap.make({
      from: capture,
      to: capture,
      segments: length > 0 ? [AlignedSegment.cases.Kept.make({ from: utf16(0, length), to: utf16(0, length) })] : []
    })
  )

  /**
   * The map that runs `first` then `second`, or `CaptureMismatch` when
   * `first.to` is not `second.from`.
   *
   * **Details**
   *
   * The middle capture is cut at every segment edge of either map that is not
   * strictly inside a `Rewritten` segment of the other. A piece both maps
   * cover without a gap becomes one segment, `Kept` only when one `Kept`
   * segment of each map covers it; a piece that touches a gap of either map
   * is dropped.
   *
   * `first` is the map from the earliest capture to the middle one.
   * `second` is the map from the middle capture to the latest one.
   * Returns the composite map, or the mismatch of the two middle captures.
   *
   * **Example** (Compose two maps)
   *
   * ```ts
   * import { LocatorMap } from "@beep/text/LocatorMap"
   * import * as Result from "effect/Result"
   *
   * const both = (first: LocatorMap, second: LocatorMap) => Result.isSuccess(LocatorMap.compose(first, second))
   * typeof both // => "function"
   * ```
   */
  static readonly compose: {
    /**
     * Data-last: fix the second map.
     *
     * **Example** (Fix the second map)
     *
     * ```ts
     * import { LocatorMap } from "@beep/text/LocatorMap"
     *
     * const append = (second: LocatorMap) => LocatorMap.compose(second)
     * typeof append // => "function"
     * ```
     */
    (second: LocatorMap): (first: LocatorMap) => Result.Result<LocatorMap, CaptureMismatch>
    /**
     * Data-first: compose two successive maps.
     *
     * **Example** (Compose two successive maps)
     *
     * ```ts
     * import { LocatorMap } from "@beep/text/LocatorMap"
     *
     * const join = (first: LocatorMap, second: LocatorMap) => LocatorMap.compose(first, second)
     * typeof join // => "function"
     * ```
     */
    (first: LocatorMap, second: LocatorMap): Result.Result<LocatorMap, CaptureMismatch>
  } = dual(2, (first: LocatorMap, second: LocatorMap): Result.Result<LocatorMap, CaptureMismatch> =>
    sourceTextIdentityEquivalence(first.to, second.from)
      ? Result.succeed(
          LocatorMap.make({
            from: first.from,
            to: second.to,
            segments: composeSegments(first.segments, second.segments)
          })
        )
      : Result.fail(CaptureMismatch.make({ left: first.to, right: second.from }))
  )
}

export declare namespace LocatorMap {
  /**
   * Encoded representation of {@link LocatorMap}.
   *
   * @see {@link LocatorMap} for the schema that checks fields such as `from` and `to`
   * @category models
   */
  export interface Encoded {
    readonly from: SourceTextIdentity.Encoded
    readonly to: SourceTextIdentity.Encoded
    readonly segments: ReadonlyArray<AlignedSegment.Encoded>
  }
}
