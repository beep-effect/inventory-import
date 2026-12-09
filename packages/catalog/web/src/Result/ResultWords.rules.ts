/**
 * The Result step's count words that agree with a number: "it was" or "they were", "1 row" or "3 rows".
 *
 * @packageDocumentation
 */

/**
 * "it was" for one item, "they were" for any other count.
 *
 * @category formatting
 */
export const theyWere = (n: number) => (n === 1 ? "it was" : "they were")

/**
 * A row count with its noun: "1 row", "3 rows".
 *
 * @category formatting
 */
export const rowCount = (n: number) => `${n} ${n === 1 ? "row" : "rows"}`
