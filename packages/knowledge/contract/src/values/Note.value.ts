/**
 * Private text shown only in the review queue.
 *
 * @packageDocumentation
 */

import * as Iterable from "effect/Iterable"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * Private text shown only in the review queue.
 *
 * @see {@link Note.Encoded} for the private review text.
 * @category models
 */
export const Note = S.String.check(
  S.makeFilter((text) => Iterable.size(text) <= 2000, { expected: "a review note of at most 2,000 characters" })
).pipe($I.annotate("Note", { description: "Private text shown only in the review queue." }))
export type Note = typeof Note.Type
export declare namespace Note {
  /**
   * The encoded form of Note.
   *
   * @see {@link Note} for enforcing the limit of 2,000 Unicode code points.
   * @category models
   */
  export type Encoded = string
}
