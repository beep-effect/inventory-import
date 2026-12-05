/**
 * Where "Next problem" stops and where focus goes once the next draw is on screen: the two shapes a region's table
 * steers by. Moved from `internal/atoms/moves.ts`; each `Data.TaggedEnum` sits in the rules file beside the code
 * that reads it.
 *
 * @packageDocumentation
 */

import * as Data from "effect/Data"
import type * as O from "effect/Option"

export type Stop = Data.TaggedEnum<{
  readonly Row: { readonly rowId: string }
  /** The kind to unfold, its first row, and its rows to choose among once they are drawn. */
  readonly Folded: { readonly rowId: string; readonly kindId: string; readonly among: ReadonlyArray<string> }
}>
/**
 * A place "Next problem" stops at: a row that needs the person, or a folded kind standing for its rows.
 *
 * @category constructors
 */
export const Stop = Data.taggedEnum<Stop>()

/**
 * Whether a navigation stop points to a row.
 *
 * @category predicates
 */
export const isStopRow = Stop.$is("Row")

export type Wanted = Data.TaggedEnum<{
  /**
   * A row (none: the one action left on the screen). `toGroup`: after a decision, a row under a group's heading hands
   * the focus to the heading's accept. `waited`: frames waited for the row to come into the list.
   */
  readonly Row: { readonly rowId: O.Option<string>; readonly toGroup: boolean; readonly waited: number }
  /** A kind was just unfolded to step into it: its first row as drawn among these (its last, stepping backwards). */
  readonly Among: { readonly rowId: O.Option<string>; readonly ids: ReadonlyArray<string>; readonly last: boolean }
  /** The kind that was on screen has nothing left: on down the work list from it, to the next kind with rows. */
  readonly Advance: { readonly from: O.Option<string> }
  /** A new kind was just put on screen: its first row that needs the person. */
  readonly First: {}
}>
/**
 * Where focus goes once the next draw is on screen.
 *
 * @category constructors
 */
export const Wanted = Data.taggedEnum<Wanted>()
