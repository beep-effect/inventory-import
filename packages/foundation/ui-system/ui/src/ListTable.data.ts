/**
 * The fixed numbers of a held list: its page sizes, the longest search, and the room its columns cannot use.
 *
 * @packageDocumentation
 */

/**
 * The page sizes a held list offers; the second is where it starts.
 *
 * @category constants
 */
export const pageSizes = [25, 50, 100, 200] as const

/**
 * Long enough for any words a person searches a list for.
 *
 * @category constants
 */
export const maxSearch = 200

/**
 * The page's gutters on a desk (sm:px-9) and the frame's border: what the table's columns cannot use of the page.
 *
 * @category constants
 */
export const chrome = 36 * 2 + 2

/**
 * The least a column without a width gets when the others take the room: a sentence still shows a few words.
 *
 * @category constants
 */
export const leastFlexible = 160
