/**
 * A tab's queue of review acts as this browser keeps it under its key.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withJsonText } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import { ReviewActEntry } from "./ReviewActEntry.value.ts"

/**
 * A tab's staged review acts in order, or no saved entry
 *
 * **Details**
 *
 * The queue as a browser keeps it. None is no entry.
 *
 * @see {@link StoredReviewQueue.Encoded} for the ordered review entries or `null` for no saved queue
 * @category models
 */
export const StoredReviewQueue = ReviewActEntry.pipe(
  S.Array,
  S.OptionFromNullOr,
  $I.annotate("StoredReviewQueue", {
    description: "A tab's staged review acts in order, or no saved entry"
  }),
  withJsonText
)
export type StoredReviewQueue = typeof StoredReviewQueue.Type
export declare namespace StoredReviewQueue {
  /**
   * The encoded form accepted by the `StoredReviewQueue` schema.
   *
   * @see {@link StoredReviewQueue} for the schema that checks the ordered review entries or `null` for no saved queue
   * @category models
   */
  export type Encoded = ReadonlyArray<ReviewActEntry.Encoded> | null
}
