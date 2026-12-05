/**
 * How the toolbar's Group button is drawn, read by the menu and by the stand-in the toolbar shows while the menu loads,
 * so the two never differ.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"

/**
 * Whether Group is drawn as its icon alone: while no column groups the rows.
 *
 * @category rules
 */
export const groupIconAlone = (groupBy: ReadonlyArray<string>): boolean => !A.isReadonlyArrayNonEmpty(groupBy)
