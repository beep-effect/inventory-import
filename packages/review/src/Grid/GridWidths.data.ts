/**
 * The grid's fixed widths that the column widths and the bands both read: a `Fill` column's least, the expand
 * button's, the actions cell's own chrome. Moved from `GridWidths.rules.ts`.
 *
 * @packageDocumentation
 */

/**
 * A `Fill` column's least width when the caller gives none.
 *
 * @category constants
 */
export const fillLeast = 160
/**
 * The expand button before the row number, with its gap.
 *
 * @category constants
 */
export const expander = 24 + 4
/**
 * The actions cell's own padding (6 px before, 32 after), its rule, and a few pixels for a face not yet loaded.
 *
 * @category constants
 */
export const actionsChrome = 6 + 32 + 1 + 6
