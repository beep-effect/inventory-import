/**
 * Re-anchoring: carrying one occurrence from a text capture to a later one
 * through a recorded locator map.
 *
 * **Details**
 *
 * A re-anchoring is `Exact` when both boundaries of the range land on a
 * segment edge or inside a kept segment, `Widened` when a boundary fell inside
 * a rewritten segment or the image spans text the later capture inserted, and
 * `Unmapped` otherwise. A mapped result carries the target receipt, verified
 * against the target text and projected; its id is minted from it, never
 * stored beside it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as Digest from "effect/crypto/Digest"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { LocatorMap } from "./LocatorMap.schema.ts"
import { AlignedSegment } from "./LocatorMap.schema.ts"
import type { PreimageMintError } from "./Occurrence.ts"
import { Anchored, OccurrenceId, mintOccurrenceId } from "./Occurrence.ts"
import { SourceTextIdentity } from "./SourceTextIdentity.ts"
import { TextAnchor } from "./TextAnchor.ts"
import type { VerifiedSourceText } from "./VerifiedTextAnchor.ts"
import {
  VerifyTextAnchorAgainstVerifiedSourceInput,
  toTextAnchorVerificationReceipt,
  verifyTextAnchorAgainstVerifiedSource
} from "./VerifiedTextAnchor.ts"
import { $I } from "./internal/identity.ts"
import { coveringSegments, fromSide } from "./internal/segments.ts"

/**
 * Why an occurrence did not map to the later capture.
 *
 * **Details**
 *
 * Why an occurrence did not map: the captures are not the map's, part of the
 * range is outside every segment, the target range is not a scalar range of
 * the target text, or a kept part of the target differs from the quote.
 *
 * **Example** (Check a reason)
 *
 * ```ts
 * import { UnmappedReason } from "@beep/text/Reanchoring"
 *
 * UnmappedReason.is["OutsideMap"]("OutsideMap") // => true
 * ```
 *
 * **Example** (Annotate a reason)
 *
 * ```ts
 * import type { UnmappedReason } from "@beep/text/Reanchoring"
 *
 * const reason: UnmappedReason = "CaptureMismatch"
 * reason // => "CaptureMismatch"
 * ```
 *
 * @see {@link UnmappedReason.Encoded} for the input alternatives including `"CaptureMismatch"` and `"OutsideMap"`
 * @see {@link Reanchoring} for the unmapped result that carries this reason
 * @category models
 */
export const UnmappedReason = LiteralKit(["CaptureMismatch", "OutsideMap", "SplitBoundary", "QuoteMismatch"]).pipe(
  $I.annotate("UnmappedReason", {
    description: "Why an occurrence did not map to the later capture."
  })
)

export type UnmappedReason = typeof UnmappedReason.Type

export declare namespace UnmappedReason {
  /**
   * Encoded representation of {@link UnmappedReason}.
   *
   * @see {@link UnmappedReason} for the schema that distinguishes the cases including `"CaptureMismatch"` and `"OutsideMap"`
   * @category models
   */
  export type Encoded = "CaptureMismatch" | "OutsideMap" | "SplitBoundary" | "QuoteMismatch"
}

/**
 * An occurrence carried to a later capture exactly, widened to segment edges, or not mapped.
 *
 * **Details**
 *
 * The outcome of re-anchoring one occurrence: `Exact` or `Widened` with the
 * target receipt, or `Unmapped` with its reason. Each names the source
 * occurrence by id.
 *
 * **Example** (Match on an outcome)
 *
 * ```ts
 * import { OccurrenceId } from "@beep/text/Occurrence"
 * import { Reanchoring } from "@beep/text/Reanchoring"
 *
 * const unmapped = Reanchoring.cases.Unmapped.make({
 *   from: OccurrenceId.make("sha256:654d949fc9259fd7b3b3d90ef96c270b444cfece9feb03f15dfe29013001a06d"),
 *   reason: "OutsideMap",
 * })
 * Reanchoring.match(unmapped, {
 *   Exact: () => "exact",
 *   Widened: () => "widened",
 *   Unmapped: ({ reason }) => reason,
 * }) // => "OutsideMap"
 * ```
 *
 * **Example** (Annotate an outcome)
 *
 * ```ts
 * import type { Reanchoring } from "@beep/text/Reanchoring"
 *
 * const isMapped = (outcome: Reanchoring): boolean => outcome._tag !== "Unmapped"
 * typeof isMapped // => "function"
 * ```
 *
 * @see {@link Reanchoring.Encoded} for the cases tagged `Exact` and `Widened` among others
 * @see {@link UnmappedReason} for the reasons an occurrence may remain unmapped
 * @category models
 */
export const Reanchoring = S.TaggedUnion({
  Exact: { from: OccurrenceId, to: Anchored },
  Widened: { from: OccurrenceId, to: Anchored },
  Unmapped: { from: OccurrenceId, reason: UnmappedReason }
}).pipe(
  $I.annotate("Reanchoring", {
    description: "An occurrence carried to a later capture exactly, widened to segment edges, or not mapped."
  })
)

export type Reanchoring = typeof Reanchoring.Type

export declare namespace Reanchoring {
  /**
   * Encoded representation of {@link Reanchoring}.
   *
   * @see {@link Reanchoring} for the schema that checks the cases tagged `Exact` and `Widened` among others
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Exact"; readonly from: OccurrenceId.Encoded; readonly to: Anchored.Encoded }
    | { readonly _tag: "Widened"; readonly from: OccurrenceId.Encoded; readonly to: Anchored.Encoded }
    | { readonly _tag: "Unmapped"; readonly from: OccurrenceId.Encoded; readonly reason: UnmappedReason.Encoded }
}

const sourceTextIdentityEquivalence = S.toEquivalence(SourceTextIdentity)

type Image = { readonly start: number; readonly end: number; readonly widened: boolean }

const textOf: {
  (start: number, end: number): (text: string) => string
  (text: string, start: number, end: number): string
} = dual(3, (text: string, start: number, end: number): string => Str.slice(start, end)(text))

const imageOf: {
  (
    range: { readonly start: number; readonly end: number; readonly quote: string },
    targetText: string
  ): (segments: ReadonlyArray<AlignedSegment>) => Result.Result<Image, UnmappedReason>
  (
    segments: ReadonlyArray<AlignedSegment>,
    range: { readonly start: number; readonly end: number; readonly quote: string },
    targetText: string
  ): Result.Result<Image, UnmappedReason>
} = dual(
  3,
  (
    segments: ReadonlyArray<AlignedSegment>,
    range: { readonly start: number; readonly end: number; readonly quote: string },
    targetText: string
  ): Result.Result<Image, UnmappedReason> =>
    O.match(coveringSegments(segments, fromSide, range.start, range.end), {
      onNone: () => Result.fail("OutsideMap" as const),
      onSome: ([first, last]) => {
        const covering = A.take(A.drop(segments, first), last - first + 1)
        const head = A.getUnsafe(segments, first)
        const tail = A.getUnsafe(segments, last)
        const start = AlignedSegment.match(head, {
          Kept: ({ from, to }) => to.start + (range.start - from.start),
          Rewritten: ({ to }) => to.start
        })
        const end = AlignedSegment.match(tail, {
          Kept: ({ from, to }) => to.start + (range.end - from.start),
          Rewritten: ({ to }) => to.end
        })
        const cutsRewritten =
          (AlignedSegment.guards.Rewritten(head) && head.from.start < range.start) ||
          (AlignedSegment.guards.Rewritten(tail) && range.end < tail.from.end)
        const spansInsertion = A.some(
          A.zip(covering, A.drop(covering, 1)),
          ([before, after]) => before.to.end < after.to.start
        )
        const keptMatches = A.every(A.filter(covering, AlignedSegment.guards.Kept), ({ from, to }) => {
          const low = Num.max(range.start, from.start)
          const high = Num.min(range.end, from.end)
          return (
            textOf(targetText, to.start + (low - from.start), to.start + (high - from.start)) ===
            textOf(range.quote, low - range.start, high - range.start)
          )
        })
        return keptMatches
          ? Result.succeed({ start, end, widened: cutsRewritten || spansInsertion })
          : Result.fail("QuoteMismatch" as const)
      }
    })
)

/**
 * Carry an occurrence to a later capture through a recorded locator map.
 *
 * **Details**
 *
 * 1. `from` is the occurrence id of `anchored`.
 * 2. `anchored`'s capture must be `map.from` and `target`'s must be `map.to`,
 *    else `Unmapped{CaptureMismatch}`.
 * 3. A part of the range no segment covers is `Unmapped{OutsideMap}`.
 * 4. A boundary inside a `Kept` segment maps pointwise; one strictly inside a
 *    `Rewritten` segment moves to the segment edge and the result is
 *    `Widened`, as it is when the image spans text the target inserted.
 * 5. A `Kept` part whose target text differs from the same part of the quote
 *    is `Unmapped{QuoteMismatch}`.
 * 6. The target anchor is verified against `target`; a refusal, or a range the
 *    target text cannot hold, is `Unmapped{SplitBoundary}`. The proof is
 *    projected to its receipt.
 *
 * Requires core's `Digest.Digest` to mint `from`; minting fails only for a
 * quote with a lone surrogate.
 *
 * **Example** (Re-anchor through a normalization)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import type { LocatorMap } from "@beep/text/LocatorMap"
 * import type { Anchored } from "@beep/text/Occurrence"
 * import { reanchor } from "@beep/text/Reanchoring"
 * import type { VerifiedSourceText } from "@beep/text/VerifiedTextAnchor"
 *
 * const tagOf = (anchored: Anchored, map: LocatorMap, target: VerifiedSourceText) =>
 *   reanchor(anchored, map, target).pipe(Effect.map((outcome) => outcome._tag))
 * typeof tagOf // => "function"
 * ```
 *
 * @category programs
 */
export const reanchor: {
  /**
   * Data-last: bind the map and verified target.
   *
   * **Example** (Bind the map and verified target)
   *
   * ```ts
   * import type { LocatorMap } from "@beep/text/LocatorMap"
   * import { reanchor } from "@beep/text/Reanchoring"
   * import type { VerifiedSourceText } from "@beep/text/VerifiedTextAnchor"
   *
   * const applyTo = (map: LocatorMap, target: VerifiedSourceText) => reanchor(map, target)
   * typeof applyTo // => "function"
   * ```
   */
  (
    map: LocatorMap,
    target: VerifiedSourceText
  ): (anchored: Anchored) => Effect.Effect<Reanchoring, PreimageMintError, Digest.Digest>
  /**
   * Data-first: project a source anchor through a map.
   *
   * **Example** (Project a source anchor through a map)
   *
   * ```ts
   * import type { LocatorMap } from "@beep/text/LocatorMap"
   * import type { Anchored } from "@beep/text/Occurrence"
   * import { reanchor } from "@beep/text/Reanchoring"
   * import type { VerifiedSourceText } from "@beep/text/VerifiedTextAnchor"
   *
   * const project = (row: Anchored, map: LocatorMap, target: VerifiedSourceText) => reanchor(row, map, target)
   * typeof project // => "function"
   * ```
   */
  (
    anchored: Anchored,
    map: LocatorMap,
    target: VerifiedSourceText
  ): Effect.Effect<Reanchoring, PreimageMintError, Digest.Digest>
} = dual(
  3,
  Effect.fn("Reanchoring.reanchor")(function* (
    anchored: Anchored,
    map: LocatorMap,
    target: VerifiedSourceText
  ): Effect.fn.Return<Reanchoring, PreimageMintError, Digest.Digest> {
    const from = yield* mintOccurrenceId(anchored)
    const unmapped = (reason: UnmappedReason): Reanchoring => Reanchoring.cases.Unmapped.make({ from, reason })
    if (
      !sourceTextIdentityEquivalence(Anchored.source(anchored), map.from) ||
      !sourceTextIdentityEquivalence(target.source, map.to)
    ) {
      return unmapped("CaptureMismatch")
    }
    const targetText = target.sourceText
    const range = Anchored.range(anchored)
    const image = imageOf(
      map.segments,
      { start: range.start, end: range.end, quote: Anchored.quote(anchored) },
      targetText
    )
    if (Result.isFailure(image)) {
      return unmapped(image.failure)
    }
    const { start, end, widened } = image.success
    if (end > Str.length(targetText)) {
      return unmapped("SplitBoundary")
    }
    const verified = yield* Effect.result(
      verifyTextAnchorAgainstVerifiedSource(
        VerifyTextAnchorAgainstVerifiedSourceInput.make({
          anchor: TextAnchor.make({ startChar: start, endChar: end, quote: textOf(targetText, start, end) }),
          verifiedSource: target
        })
      )
    )
    if (Result.isFailure(verified)) {
      return unmapped("SplitBoundary")
    }
    const to = Anchored.make({ receipt: toTextAnchorVerificationReceipt(verified.success) })
    return widened ? Reanchoring.cases.Widened.make({ from, to }) : Reanchoring.cases.Exact.make({ from, to })
  })
)
