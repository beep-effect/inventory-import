/**
 * The two number boxes of a range filter while they are typed in: each box either holds what the person typed, not yet
 * committed, or shows the range the filter holds; and whether the boxes are marked as unreadable.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * What one box of a range filter shows: `Typed`, the text the person typed and has not committed, or `Settled`, the end
 * of the range the filter holds.
 *
 * @category models
 */
export const RangeBoxText = S.TaggedUnion({
  Typed: { text: S.String.pipe(S.annotateKey({ description: "The text typed in the box, not yet committed." })) },
  Settled: {}
}).pipe(
  $I.annotate("RangeBoxText", { description: "What one box of a range filter shows: a typed text, or the range held." })
)

/**
 * Runtime type of {@link RangeBoxText}.
 *
 * @category models
 */
export type RangeBoxText = typeof RangeBoxText.Type

/**
 * Companion namespace for {@link RangeBoxText}.
 *
 * @category type-level
 */
export declare namespace RangeBoxText {
  /**
   * Encoded form of {@link RangeBoxText}.
   *
   * @category type-level
   */
  export type Encoded = { readonly _tag: "Typed"; readonly text: string } | { readonly _tag: "Settled" }
}

const settled = (description: string) =>
  RangeBoxText.pipe(
    S.annotateKey({ description }),
    S.withConstructorDefault(Effect.succeed(RangeBoxText.cases.Settled.make({})))
  )

/**
 * The two boxes of one range filter on screen: what each shows, and whether they are marked as unreadable (after half a
 * second of being so).
 *
 * @category models
 */
export class BoundsDraft extends S.Class<BoundsDraft, { readonly brand: unique symbol }>($I.id("BoundsDraft"))(
  {
    start: settled("What the box of the range's start shows."),
    end: settled("What the box of the range's end shows."),
    showInvalid: S.Boolean.pipe(
      S.annotateKey({ description: "Whether the boxes are marked as unreadable." }),
      S.withConstructorDefault(Effect.succeed(false))
    )
  },
  { description: "The two boxes of a range filter while they are typed in." }
) {}

/**
 * Companion namespace for {@link BoundsDraft}.
 *
 * @category type-level
 */
export declare namespace BoundsDraft {
  /**
   * Encoded form of {@link BoundsDraft}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly start: RangeBoxText.Encoded
    readonly end: RangeBoxText.Encoded
    readonly showInvalid: boolean
  }
}
