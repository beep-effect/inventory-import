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
 * What one box of a range filter shows: a typed text, or the range held.
 *
 * **Details**
 *
 * What one box of a range filter shows: `Typed`, the text the person typed and has not committed, or `Settled`, the
 * end of the range the filter holds.
 *
 * @see {@link RangeBoxText.Encoded} for the cases tagged `Typed` and `Settled`
 * @category models
 */
export const RangeBoxText = S.TaggedUnion({
  Typed: { text: S.String.pipe(S.annotateKey({ description: "The text typed in the box, not yet committed." })) },
  Settled: {}
}).pipe(
  $I.annotate("RangeBoxText", { description: "What one box of a range filter shows: a typed text, or the range held." })
)

export type RangeBoxText = typeof RangeBoxText.Type

export declare namespace RangeBoxText {
  /**
   * Encoded form of {@link RangeBoxText}.
   *
   * @see {@link RangeBoxText} for the schema that checks the cases tagged `Typed` and `Settled`
   * @category models
   */
  export type Encoded = { readonly _tag: "Typed"; readonly text: string } | { readonly _tag: "Settled" }
}

const settled = (description: string) =>
  RangeBoxText.pipe(
    S.annotateKey({ description }),
    S.withConstructorDefault(Effect.succeed(RangeBoxText.cases.Settled.make({})))
  )

/**
 * The two boxes of a range filter while they are typed in.
 *
 * **Details**
 *
 * The two boxes of one range filter on screen: what each shows, and whether they are marked as unreadable (after
 * half a second of being so).
 *
 * @see {@link BoundsDraft.Encoded} for fields such as `start` and `end`
 * @see {@link RangeBoxText} for the text entered at each end of the range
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

export declare namespace BoundsDraft {
  /**
   * Encoded form of {@link BoundsDraft}.
   *
   * @see {@link BoundsDraft} for the schema that checks fields such as `start` and `end`
   * @category models
   */
  export interface Encoded {
    readonly start: RangeBoxText.Encoded
    readonly end: RangeBoxText.Encoded
    readonly showInvalid: boolean
  }
}
