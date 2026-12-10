/**
 * The view's numbers: the least flexible width, the room a type icon takes, and a column's least, most and step widths.
 *
 * @packageDocumentation
 */

/**
 * The least a column with no width gets when the others take the room: a sentence still shows a few words (today's
 * held lists, `ListTable.data.ts`).
 *
 * @category constants
 */
export const leastFlexible = 160

/**
 * The room a heading's type icon takes beside its label, in pixels: the icon (16) and the gap after it (6).
 *
 * @category constants
 */
export const typeIconRoom = 22

/**
 * The least width a person may give a column, in pixels.
 *
 * @category constants
 */
export const widthLeast = 48

/**
 * The most width a person may give a column, in pixels.
 *
 * @category constants
 */
export const widthMost = 800

/**
 * The step a resize handle's arrow keys size a column by, in pixels.
 *
 * **Details**
 *
 * Decided (F2 reaches a column's resize handle, and a key press is 8 px): 8 pixels a press.
 *
 * @category constants
 */
export const widthStep = 8
