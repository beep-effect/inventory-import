/**
 * A tab's queue of review acts as this browser keeps it under its key.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { ReviewActEntry } from "./ReviewActEntry.value.ts"

/**
 * A tab's staged review acts in order, or no saved entry
 *
 * **Details**
 *
 * The queue as a browser keeps it. None is no entry.
 *
 * @category models
 */
export const StoredReviewQueue = ReviewActEntry.pipe(
  S.Array,
  S.OptionFromNullOr,
  $I.annotate("StoredReviewQueue", {
    description: "A tab's staged review acts in order, or no saved entry"
  }),
  withStatics((schema) => ({
    FromJson: S.fromJsonString(schema).pipe(withStatics((wire) => ({ encodeEffect: S.encodeEffect(wire) })))
  }))
)
export type StoredReviewQueue = typeof StoredReviewQueue.Type
export declare namespace StoredReviewQueue {
  /**
   * The encoded form accepted by the `StoredReviewQueue` schema.
   *
   * @category models
   */
  export type Encoded = ReadonlyArray<ReviewActEntry.Encoded> | null
}
