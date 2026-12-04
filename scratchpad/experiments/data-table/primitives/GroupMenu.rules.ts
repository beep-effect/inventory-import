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
// PROVISIONAL PC1 (asked of Benjamin: where Group belongs when the toolbar's row is full): until the rows are grouped,
// Group is its icon alone, named to a screen reader and on hover, so today's toolbar keeps its one line and nothing
// below it moves; grouped, it widens to its name and the count of its columns.
export const groupIconAlone = (groupBy: ReadonlyArray<string>): boolean => !A.isReadonlyArrayNonEmpty(groupBy)
