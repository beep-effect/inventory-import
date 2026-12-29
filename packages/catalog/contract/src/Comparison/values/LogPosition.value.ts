/**
 * A place in the change log. Positions order the changes, which an item's own revision cannot do: it starts again
 * when an item is removed and imported once more.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A place in the change log: 0 is the place before an organization's first change
 *
 * **Details**
 *
 * A position only grows and is never used twice in one log. Two organizations share the log, so the positions of one
 * organization have gaps.
 *
 * @see {@link LogPosition.Encoded} for the position supplied as a number
 * @category models
 */
export const LogPosition = S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
  S.brand("LogPosition"),
  $I.annotate("LogPosition", {
    description: "A place in the change log: 0 is the place before an organization's first change"
  })
)
export type LogPosition = typeof LogPosition.Type
export declare namespace LogPosition {
  /**
   * The position as a plain number.
   *
   * @see {@link LogPosition} for the schema that checks the position supplied as a number
   * @category models
   */
  export type Encoded = number
}
