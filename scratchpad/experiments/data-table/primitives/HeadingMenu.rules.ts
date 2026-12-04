/**
 * Which entries a heading's menu holds, read by the heading itself: today's Asc, Desc and Hide where today's heading
 * offers them, then Format and Group by where they apply to the column. A heading whose menu would hold nothing is its
 * label alone.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/**
 * One entry of a heading's menu, in the order the menu lists them: Sort (today's Asc and Desc), Hide, Format and
 * Group by.
 *
 * @category models
 */
export const HeadingEntry = LiteralKit(["Sort", "Hide", "Format", "GroupBy"]).pipe(
  $I.annotate("HeadingEntry", { description: "One entry of a heading's menu: Sort, Hide, Format or Group by." })
)

/**
 * Runtime type of {@link HeadingEntry}.
 *
 * @category models
 */
export type HeadingEntry = typeof HeadingEntry.Type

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
    groups: S.Boolean.annotateKey({ description: "The column's data type may group rows." })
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
  }
}

// A heading today's table shows as a plain label offers only Format and Group by where they apply, never Asc, Desc or
// Hide, as decisions/2026-12-04-a-plain-heading-gains-a-menu-for-format-and-group.md says.
const offered: { readonly [Entry in HeadingEntry]: (facts: HeadingFacts) => boolean } = {
  Sort: (facts) => !facts.plain && facts.sortable,
  Hide: (facts) => !facts.plain && facts.hideable,
  Format: (facts) => facts.formats,
  GroupBy: (facts) => facts.groups
}

/**
 * The entries a heading's menu holds, in the menu's order; none when the heading is its label alone.
 *
 * @category rules
 */
export const headingEntries = (facts: HeadingFacts): ReadonlyArray<HeadingEntry> =>
  A.filter(HeadingEntry.literals, (entry) => offered[entry](facts))
