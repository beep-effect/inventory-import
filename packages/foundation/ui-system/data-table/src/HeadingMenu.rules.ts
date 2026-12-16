/**
 * Which entries a heading's menu holds, read by the heading itself: today's Asc, Desc and Hide where today's heading
 * offers them, then Format and Group by where they apply to the column, then Move left, Move right and Pin to start or
 * Unpin where the column can be moved or held. A heading whose menu would hold nothing is its label alone.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as O from "effect/Option"
import type * as R from "effect/Record"

import { HeadingEntry } from "./values/HeadingEntry.value.ts"
import { HeadingFacts } from "./values/HeadingFacts.value.ts"

// A heading today's table shows as a plain label offers only Format and Group by where they apply, never Asc, Desc or
// Hide, as the decision "a plain heading gains a menu for format and group" says.
const sorts = (facts: HeadingFacts): boolean => !facts.plain && facts.sortable
const hides = (facts: HeadingFacts): boolean => !facts.plain && facts.hideable

/**
 * Whether a heading's menu may also move and pin its column: only a heading that already has a menu (one of Sort, Hide,
 * Format or Group by applies), so a heading that is its label alone (Tags, Dimensions, Vendors) stays its label alone
 * and its column is moved from the View list.
 *
 * **Details**
 *
 * Decided (headings with a menu move and pin, and every column resizes): moving and pinning give no heading a menu it
 * does not have; a label-only column is moved from View, as it is hidden there.
 *
 * @category predicates
 */
export const movesWithItsMenu = (facts: HeadingFacts): boolean =>
  sorts(facts) || hides(facts) || facts.formats || facts.groups

/**
 * Whether a column's heading carries a resize handle, from the heading's own facts: whether its column is one of the
 * view's (a column the screen draws beside the view's, a display column such as Every type's Blanks, has no width of
 * the view) and the facts its menu is made from (a heading whose menu holds nothing is its label alone: Tags,
 * Dimensions, Vendors). The screen asks this of every heading it draws, display columns included, and draws a handle
 * only where it answers yes.
 *
 * **Details**
 *
 * Decided with {@link movesWithItsMenu} (headings with a menu move and pin, and every column resizes): every column of
 * the view may be sized, a label-only heading's too, since sizing changes no heading's look at rest.
 *
 * @category predicates
 */
export const resizable = (heading: { readonly ofTheView: boolean; readonly facts: O.Option<HeadingFacts> }): boolean =>
  heading.ofTheView

const offered: R.ReadonlyRecord<HeadingEntry, (facts: HeadingFacts) => boolean> = {
  Sort: sorts,
  Hide: hides,
  Format: (facts) => facts.formats,
  GroupBy: (facts) => facts.groups,
  MoveLeft: (facts) => movesWithItsMenu(facts) && facts.moveLeft,
  MoveRight: (facts) => movesWithItsMenu(facts) && facts.moveRight,
  Pin: (facts) => movesWithItsMenu(facts) && facts.pinnable,
  Unpin: (facts) => movesWithItsMenu(facts) && facts.unpinnable
}

/**
 * The entries a heading's menu holds, in the menu's order; none when the heading is its label alone.
 *
 * @category getters
 */
export const headingEntries = (facts: HeadingFacts): ReadonlyArray<HeadingEntry> =>
  A.filter(HeadingEntry.literals, (entry) => offered[entry](facts))
