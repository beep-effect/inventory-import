/**
 * The Review step’s local undo history and last suggestions for one import.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { SuggestOutcome } from "@inventory/catalog-contract/Import/Import.read"
import { ReviewState } from "@inventory/review/Draft/values/ReviewState.value"

import { $I } from "../../internal/identity.ts"

// The region and its atom share the exact state object. Keep its wire codec but preserve decoded identity in make.
const HeldReviewState = ReviewState.pipe(
  S.decodeTo(
    S.declare(ReviewState.pipe(S.toType, S.is), {
      description: "The region's current state with its object identity"
    })
  )
)

/**
 * The review's local history and the last suggestions
 *
 * **Details**
 *
 * What the Review step holds for one import besides its draft: the region's decisions with their undo history (none
 * until the person's first decision on this visit, and again whenever the region starts again) and the last
 * suggestions. Let go with the screen: the draft itself (`draftOf`) is what outlives it.
 *
 * @category models
 */
export class ReviewLocal extends S.Opaque<ReviewLocal, { readonly brand: unique symbol }>()(
  S.Struct({
    state: S.Option(HeldReviewState).pipe(S.withConstructorDefault(Effect.succeedNone)),
    suggested: S.Option(SuggestOutcome).pipe(S.withConstructorDefault(Effect.succeedNone))
  }).pipe($I.annotate("ReviewLocal", { description: "The review's local history and the last suggestions" }))
) {}
export declare namespace ReviewLocal {
  /**
   * The encoded form accepted by the `ReviewLocal` schema, with `state`, `suggested`.
   *
   * @category models
   */
  export interface Encoded {
    readonly state: O.Option<ReviewState.Encoded>
    readonly suggested: O.Option<SuggestOutcome.Encoded>
  }
}
