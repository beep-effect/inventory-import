/**
 * How much of a CSV the reader takes at a time. A constant of its own, so the reader can hand it to the CSV chunk
 * without loading that chunk for it.
 *
 * @packageDocumentation
 */

/**
 * Characters of text read at a time: about 3,000 rows of a usual item list, a few milliseconds each.
 *
 * @category constants
 */
export const pieceChars = 256 * 1024
