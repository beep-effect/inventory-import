/**
 * Which entries a heading's menu holds, read by the heading itself: today's Asc, Desc and Hide where today's heading
 * offers them, then Format and Group by where they apply to the column, then Move left, Move right and Pin to start or
 * Unpin where the column can be moved or held. A heading whose menu would hold nothing is its label alone.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"
import type { DataTableColumnHeaderProps, HeadingFormats } from "./DataTableColumnHeader.component.tsx"

/**
 * One entry of a heading's menu, in the order the menu lists them: Sort (today's Asc and Desc), Hide, Format,
 * Group by, Move left, Move right, Pin (to start) and Unpin.
 *
 * @category models
 */
export const HeadingEntry = LiteralKit([
  "Sort",
  "Hide",
  "Format",
  "GroupBy",
  "MoveLeft",
  "MoveRight",
  "Pin",
  "Unpin"
]).pipe(
  $I.annotate("HeadingEntry", {
    description: "One entry of a heading's menu: Sort, Hide, Format, Group by, Move left, Move right, Pin or Unpin."
  })
)

/**
 * Runtime type of {@link HeadingEntry}.
 *
 * @category models
 */
export type HeadingEntry = typeof HeadingEntry.Type
export declare namespace HeadingEntry {
  export type Encoded = "Sort" | "Hide" | "Format" | "GroupBy" | "MoveLeft" | "MoveRight" | "Pin" | "Unpin"
}

/**
 * What a heading's menu is decided from: whether today's table shows the heading as a plain label, and what its column
 * can do.
 *
 * @category models
 */
export class HeadingFacts extends S.Opaque<HeadingFacts, { readonly brand: unique symbol }>()(
  S.Struct({
    plain: S.Boolean.annotateKey({
      description: "Today's table shows the heading as its label alone: it sorts and hides nothing from there."
    }),
    sortable: S.Boolean.annotateKey({ description: "The column can be sorted." }),
    hideable: S.Boolean.annotateKey({ description: "The column can be hidden." }),
    formats: S.Boolean.annotateKey({ description: "The column has at least one format choice." }),
    groups: S.Boolean.annotateKey({ description: "The column's data type may group rows." }),
    moveLeft: S.Boolean.annotateKey({
      description: "A shown column stands before it among the columns held where it is held, and either may move."
    }),
    moveRight: S.Boolean.annotateKey({
      description: "A shown column stands after it among the columns held where it is held, and either may move."
    }),
    pinnable: S.Boolean.annotateKey({ description: "A person may pin the column to the start, and it is not pinned." }),
    unpinnable: S.Boolean.annotateKey({ description: "A person pinned the column to the start." })
  }).pipe($I.annotate("HeadingFacts", { description: "What a heading's menu is decided from." }))
) {}

/**
 * Companion namespace for {@link HeadingFacts}.
 *
 * @category type-level
 */
export declare namespace HeadingFacts {
  /**
   * Encoded form of {@link HeadingFacts}.
   *
   * @category type-level
   */
  export interface Encoded {
    readonly plain: boolean
    readonly sortable: boolean
    readonly hideable: boolean
    readonly formats: boolean
    readonly groups: boolean
    readonly moveLeft: boolean
    readonly moveRight: boolean
    readonly pinnable: boolean
    readonly unpinnable: boolean
  }
}

// A heading today's table shows as a plain label offers only Format and Group by where they apply, never Asc, Desc or
// Hide.
const sorts = (facts: HeadingFacts): boolean => !facts.plain && facts.sortable
const hides = (facts: HeadingFacts): boolean => !facts.plain && facts.hideable

/**
 * Whether a heading's menu may also move and pin its column: only a heading that already has a menu (one of Sort, Hide,
 * Format or Group by applies), so a heading that is its label alone (Tags, Dimensions, Vendors) stays its label alone
 * and its column is moved from the View list.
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
 * Decided with {@link movesWithItsMenu} (headings with a menu move and pin, and every column resizes): every column of
 * the view may be sized, a label-only heading's too, since sizing changes no heading's look at rest.
 *
 * @category predicates
 */
export const resizable = (heading: { readonly ofTheView: boolean; readonly facts: O.Option<HeadingFacts> }): boolean =>
  heading.ofTheView

const offered: { readonly [Entry in HeadingEntry]: (facts: HeadingFacts) => boolean } = {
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
 * @category rules
 */
export const headingEntries = (facts: HeadingFacts): ReadonlyArray<HeadingEntry> =>
  A.filter(HeadingEntry.literals, (entry) => offered[entry](facts))

export const hasFormats = (formats: HeadingFormats | undefined): formats is HeadingFormats =>
  P.isNotUndefined(formats) && A.isReadonlyArrayNonEmpty(formats.options)

/**
 * What a heading offers, read from what it is given: the one place a heading's facts are made, for its menu
 * (`headingEntries`) and for whether it is sized (`resizable`).
 *
 * @category constructors
 */
export const headingFactsOf = (props: DataTableColumnHeaderProps): HeadingFacts =>
  HeadingFacts.make({
    plain: props.plain === true,
    sortable: props.canSort,
    hideable: props.canHide,
    formats: hasFormats(props.formats),
    groups: P.isNotUndefined(props.grouping),
    moveLeft: O.exists(O.fromUndefinedOr(props.moves), (moves) => O.isSome(moves.left)),
    moveRight: O.exists(O.fromUndefinedOr(props.moves), (moves) => O.isSome(moves.right)),
    pinnable: O.exists(O.fromUndefinedOr(props.moves), (moves) => O.isSome(moves.pin)),
    unpinnable: O.exists(O.fromUndefinedOr(props.moves), (moves) => O.isSome(moves.unpin))
  })
