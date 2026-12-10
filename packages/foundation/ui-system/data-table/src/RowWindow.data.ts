/**
 * The window's numbers: the length from which a body is windowed, the lines drawn beyond the view on each side, and the
 * lines a scroll step moves.
 *
 * @packageDocumentation
 */

/**
 * Decided (a list over 500 rows draws only the rows near the view): a body of more than 500 lines draws a window of
 * them; one of 500 or fewer draws every line, exactly as before, so a short list keeps every row in the document
 * (find-in-page, a screen reader's table commands).
 *
 * @category constants
 */
export const virtualFrom = 500

/**
 * The lines drawn beyond the view on each side, so a quick scroll or a key that moves a line or two finds them drawn.
 *
 * **Details**
 *
 * PROVISIONAL, a tuning value that was not asked: ten lines (370 pixels) are taken to cover a frame's scroll between
 * two draws.
 *
 * @category constants
 */
export const overscanLines = 10

/**
 * How many lines' height the view moves before the window is worked out again.
 *
 * @category constants
 */
export const scrollStepLines = 4
